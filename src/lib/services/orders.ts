import { Prisma } from '@prisma/client';
import { prisma } from '../prisma';
import { recordAudit } from '../audit';
import { publishEvent } from '../events';
import { notFound } from '../errors';
import type { SessionUser } from '../auth';
import type { RequestMeta } from './customers';
import type { orderCreateSchema, orderItemCreateSchema, orderItemUpdateSchema, orderUpdateSchema } from '../validators';
import type { z } from 'zod';

type OrderCreate = z.infer<typeof orderCreateSchema>;
type OrderUpdate = z.infer<typeof orderUpdateSchema>;
type ItemCreate = z.infer<typeof orderItemCreateSchema>;
type ItemUpdate = z.infer<typeof orderItemUpdateSchema>;

const ORDER_RANK = [
  'DRAFT',
  'CONFIRMED',
  'IN_PRODUCTION',
  'READY_TO_SHIP',
  'IN_TRANSIT',
  'ARRIVED',
  'DELIVERED',
  'COMPLETED'
];

const PURCHASE_TO_ORDER: Record<string, string> = {
  DRAFT: 'DRAFT',
  CONFIRMED: 'CONFIRMED',
  PRODUCTION: 'IN_PRODUCTION',
  READY: 'READY_TO_SHIP',
  SHIPPED: 'IN_TRANSIT',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED'
};

const LOGISTICS_TO_ORDER: Record<string, string> = {
  INQUIRY: 'DRAFT',
  QUOTED: 'CONFIRMED',
  BOOKED: 'CONFIRMED',
  PICKED_UP: 'READY_TO_SHIP',
  IN_TRANSIT: 'IN_TRANSIT',
  ARRIVED: 'ARRIVED',
  CUSTOMS: 'ARRIVED',
  DELIVERED: 'DELIVERED',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED'
};

/**
 * The unified order status is DERIVED from its purchasing and logistics legs:
 * the further-along leg wins, so a purchase order marked READY immediately
 * shows "待发运" on the logistics side and vice-versa.
 */
export function deriveOrderStatus(
  purchaseStatus: string | null | undefined,
  logisticsStatuses: string[]
): string {
  const mapped = [
    ...(purchaseStatus ? [PURCHASE_TO_ORDER[purchaseStatus] ?? 'CONFIRMED'] : []),
    ...logisticsStatuses.map((status) => LOGISTICS_TO_ORDER[status] ?? 'CONFIRMED')
  ];
  if (mapped.length === 0) return 'DRAFT';
  if (mapped.every((status) => status === 'CANCELLED')) return 'CANCELLED';
  const active = mapped.filter((status) => status !== 'CANCELLED');
  const max = active.reduce((best, current) =>
    ORDER_RANK.indexOf(current) > ORDER_RANK.indexOf(best) ? current : best
  , active[0]);
  return max;
}

export async function syncOrderStatus(
  orderMasterId: string,
  user: SessionUser,
  meta: RequestMeta = {}
): Promise<{ changed: boolean; status: string }> {
  const order = await prisma.orderMaster.findUnique({
    where: { id: orderMasterId },
    include: {
      purchaseOrder: { select: { status: true } },
      logisticsOrders: { where: { deletedAt: null }, select: { status: true } }
    }
  });
  if (!order) return { changed: false, status: 'UNKNOWN' };

  const nextStatus = deriveOrderStatus(
    order.purchaseOrder?.status,
    order.logisticsOrders.map((row) => row.status)
  );
  if (nextStatus === order.status) return { changed: false, status: nextStatus };

  await prisma.$transaction(async (tx) => {
    const updated = await tx.orderMaster.update({
      where: { id: orderMasterId },
      data: { status: nextStatus, version: { increment: 1 } }
    });
    await recordAudit(tx, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: 'STATUS_CHANGE',
      entityType: 'ORDER',
      entityId: updated.id,
      customerId: updated.customerId,
      orderMasterId: updated.id,
      summary: `统一订单 ${updated.orderNo} 状态自动同步：${order.status} → ${nextStatus}`,
      before: order,
      after: updated,
      ip: meta.ip,
      userAgent: meta.userAgent
    });
  });

  publishEvent({
    type: 'order.updated',
    actor: user.name,
    customerId: order.customerId,
    entityType: 'ORDER',
    entityId: orderMasterId,
    payload: { status: nextStatus, orderNo: order.orderNo }
  });

  return { changed: true, status: nextStatus };
}

export async function listOrders(params: {
  q?: string;
  customerId?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}) {
  const take = Math.min(params.pageSize ?? 20, 100);
  const page = Math.max(params.page ?? 1, 1);
  const where: Prisma.OrderMasterWhereInput = { deletedAt: null };
  if (params.customerId) where.customerId = params.customerId;
  if (params.status) where.status = params.status;
  if (params.q) {
    where.OR = [
      { orderNo: { contains: params.q } },
      { title: { contains: params.q } },
      { customer: { name: { contains: params.q } } },
      { purchaseOrder: { poNo: { contains: params.q } } },
      { logisticsOrders: { some: { loNo: { contains: params.q } } } }
    ];
  }

  const [total, rows] = await Promise.all([
    prisma.orderMaster.count({ where }),
    prisma.orderMaster.findMany({
      where,
      include: {
        customer: { select: { id: true, name: true, code: true } },
        purchaseOrder: { select: { id: true, poNo: true, status: true, amount: true, currency: true } },
        logisticsOrders: { where: { deletedAt: null }, select: { id: true, loNo: true, status: true, mode: true } },
        _count: { select: { items: true } }
      },
      orderBy: { updatedAt: 'desc' },
      skip: (page - 1) * take,
      take
    })
  ]);

  return { items: rows, total, page, pageSize: take, totalPages: Math.max(1, Math.ceil(total / take)) };
}

export async function getOrderDetail(orderId: string) {
  const order = await prisma.orderMaster.findFirst({
    where: { id: orderId, deletedAt: null },
    include: {
      customer: { select: { id: true, name: true, code: true, phone: true, contactName: true } },
      owner: { select: { id: true, name: true } },
      purchaseOrder: { include: { owner: { select: { id: true, name: true } } } },
      logisticsOrders: {
        where: { deletedAt: null },
        include: {
          owner: { select: { id: true, name: true } },
          shipments: { orderBy: { createdAt: 'desc' } },
          trackingEvents: { where: { deletedAt: null }, orderBy: { eventAt: 'desc' } }
        }
      },
      items: {
        where: { deletedAt: null },
        include: { imageAttachment: true, attachments: true },
        orderBy: { createdAt: 'asc' }
      },
      links: true,
      notes: {
        where: { deletedAt: null },
        include: { author: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50
      },
      versions: {
        include: { createdBy: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 20
      }
    }
  });
  if (!order) throw notFound('订单不存在');
  return order;
}

export async function updateOrder(orderId: string, input: OrderUpdate, user: SessionUser, meta: RequestMeta = {}) {
  const before = await prisma.orderMaster.findFirst({ where: { id: orderId, deletedAt: null } });
  if (!before) throw notFound('订单不存在');

  const data: Record<string, unknown> = {};
  if (input.title !== undefined) data.title = input.title;
  if (input.status !== undefined) data.status = input.status;
  if (input.totalAmount !== undefined) data.totalAmount = input.totalAmount ?? null;
  if (input.currency !== undefined) data.currency = input.currency;
  if (input.ownerId !== undefined) data.ownerId = input.ownerId ?? null;
  if (input.remark !== undefined) data.remark = input.remark;
  if (input.orderDate !== undefined) data.orderDate = input.orderDate ? new Date(input.orderDate) : before.orderDate;
  if (input.promisedDate !== undefined) data.promisedDate = input.promisedDate ? new Date(input.promisedDate) : null;
  data.version = { increment: 1 };

  const updated = await prisma.$transaction(async (tx) => {
    const order = await tx.orderMaster.update({ where: { id: orderId }, data });
    await recordAudit(tx, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: input.status && input.status !== before.status ? 'STATUS_CHANGE' : 'UPDATE',
      entityType: 'ORDER',
      entityId: order.id,
      customerId: order.customerId,
      orderMasterId: order.id,
      summary: `编辑统一订单 ${order.orderNo}`,
      before,
      after: order,
      ip: meta.ip,
      userAgent: meta.userAgent
    });
    return order;
  });

  publishEvent({
    type: 'order.updated',
    actor: user.name,
    customerId: updated.customerId,
    entityType: 'ORDER',
    entityId: updated.id,
    payload: { status: updated.status, orderNo: updated.orderNo }
  });
  return updated;
}

// -------------------------------------------------------------------- links

export async function linkOrders(
  input: {
    customerId: string;
    fromType: 'PURCHASE' | 'LOGISTICS' | 'ORDER';
    fromId: string;
    toType: 'PURCHASE' | 'LOGISTICS' | 'ORDER';
    toId: string;
    relationType: string;
    note?: string;
  },
  user: SessionUser,
  meta: RequestMeta = {}
) {
  const purchaseId = input.fromType === 'PURCHASE' ? input.fromId : input.toType === 'PURCHASE' ? input.toId : null;
  const logisticsId = input.fromType === 'LOGISTICS' ? input.fromId : input.toType === 'LOGISTICS' ? input.toId : null;

  const [purchase, logistics] = await Promise.all([
    purchaseId ? prisma.purchaseOrder.findFirst({ where: { id: purchaseId, deletedAt: null } }) : null,
    logisticsId ? prisma.logisticsOrder.findFirst({ where: { id: logisticsId, deletedAt: null } }) : null
  ]);
  if (purchaseId && !purchase) throw notFound('采购订单不存在');
  if (logisticsId && !logistics) throw notFound('物流订单不存在');

  let orderMasterId = purchase?.orderMasterId ?? logistics?.orderMasterId ?? null;

  const link = await prisma.$transaction(async (tx) => {
    if (purchase && logistics && logistics.orderMasterId !== purchase.orderMasterId) {
      if (!purchase.orderMasterId) throw notFound('采购订单缺少统一订单，无法关联');
      await tx.logisticsOrder.update({
        where: { id: logistics.id },
        data: { orderMasterId: purchase.orderMasterId }
      });
      orderMasterId = purchase.orderMasterId;
    }

    const created = await tx.orderLink.upsert({
      where: {
        fromType_fromId_toType_toId: {
          fromType: input.fromType,
          fromId: input.fromId,
          toType: input.toType,
          toId: input.toId
        }
      },
      update: { relationType: input.relationType, note: input.note ?? '' },
      create: {
        customerId: input.customerId,
        orderMasterId,
        fromType: input.fromType,
        fromId: input.fromId,
        toType: input.toType,
        toId: input.toId,
        relationType: input.relationType,
        note: input.note ?? '',
        createdById: user.id
      }
    });

    if (orderMasterId && purchase) {
      await tx.orderLink.updateMany({
        where: { customerId: input.customerId, fromType: 'PURCHASE', fromId: purchase.id, orderMasterId: null },
        data: { orderMasterId }
      });
    }

    await recordAudit(tx, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: 'LINK',
      entityType: 'ORDER',
      entityId: orderMasterId ?? created.id,
      customerId: input.customerId,
      orderMasterId,
      summary: `关联 ${input.fromType} ${input.fromId.slice(0, 8)} ↔ ${input.toType} ${input.toId.slice(0, 8)}`,
      after: created,
      ip: meta.ip,
      userAgent: meta.userAgent
    });
    return created;
  });

  if (orderMasterId) await syncOrderStatus(orderMasterId, user, meta);
  publishEvent({
    type: 'order.linked',
    actor: user.name,
    customerId: input.customerId,
    entityType: 'ORDER',
    entityId: orderMasterId ?? link.id,
    payload: { linkId: link.id }
  });
  return link;
}

export async function unlinkOrders(linkId: string, user: SessionUser, meta: RequestMeta = {}) {
  const before = await prisma.orderLink.findUnique({ where: { id: linkId } });
  if (!before) throw notFound('关联关系不存在');
  await prisma.$transaction(async (tx) => {
    await tx.orderLink.delete({ where: { id: linkId } });
    await recordAudit(tx, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: 'UNLINK',
      entityType: 'ORDER',
      entityId: before.orderMasterId ?? linkId,
      customerId: before.customerId,
      orderMasterId: before.orderMasterId,
      summary: '解除采购/物流关联',
      before,
      ip: meta.ip,
      userAgent: meta.userAgent
    });
  });
  publishEvent({
    type: 'order.linked',
    actor: user.name,
    customerId: before.customerId,
    entityType: 'ORDER',
    entityId: before.orderMasterId ?? linkId,
    payload: { unlinked: linkId }
  });
  return { id: linkId };
}

// -------------------------------------------------------------------- items

export async function createOrderItem(orderId: string, input: ItemCreate, user: SessionUser, meta: RequestMeta = {}) {
  const order = await prisma.orderMaster.findFirst({
    where: { id: orderId, deletedAt: null },
    include: { purchaseOrder: { select: { id: true } }, logisticsOrders: { where: { deletedAt: null }, select: { id: true } } }
  });
  if (!order) throw notFound('订单不存在');

  const created = await prisma.$transaction(async (tx) => {
    const item = await tx.orderItem.create({
      data: {
        customerId: order.customerId,
        orderMasterId: order.id,
        purchaseOrderId: input.purchaseOrderId ?? order.purchaseOrder?.id ?? null,
        logisticsOrderId: input.logisticsOrderId ?? order.logisticsOrders[0]?.id ?? null,
        name: input.name,
        description: input.description,
        sku: input.sku,
        quantity: input.quantity,
        unit: input.unit,
        unitWeightKg: input.unitWeightKg ?? null,
        totalWeightKg: input.totalWeightKg ?? null,
        volumeCbm: input.volumeCbm ?? null,
        packageCount: input.packageCount ?? null,
        declaredValue: input.declaredValue ?? null,
        currency: input.currency,
        hsCode: input.hsCode,
        imageUrl: input.imageUrl,
        remark: input.remark
      }
    });
    await recordAudit(tx, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: 'CREATE',
      entityType: 'ORDER_ITEM',
      entityId: item.id,
      customerId: order.customerId,
      orderMasterId: order.id,
      summary: `新增货物 ${item.name}（${item.quantity}${item.unit}）`,
      after: item,
      ip: meta.ip,
      userAgent: meta.userAgent
    });
    return item;
  });

  publishEvent({
    type: 'item.created',
    actor: user.name,
    customerId: order.customerId,
    entityType: 'ORDER_ITEM',
    entityId: created.id,
    payload: { orderNo: order.orderNo, name: created.name }
  });
  return created;
}

export async function updateOrderItem(itemId: string, input: ItemUpdate, user: SessionUser, meta: RequestMeta = {}) {
  const before = await prisma.orderItem.findFirst({ where: { id: itemId, deletedAt: null } });
  if (!before) throw notFound('货物不存在');

  const data: Record<string, unknown> = {};
  for (const key of [
    'name',
    'description',
    'sku',
    'quantity',
    'unit',
    'unitWeightKg',
    'totalWeightKg',
    'volumeCbm',
    'packageCount',
    'declaredValue',
    'currency',
    'hsCode',
    'imageUrl',
    'remark'
  ] as const) {
    const value = input[key];
    if (value !== undefined) data[key] = value;
  }
  data.version = { increment: 1 };

  const updated = await prisma.$transaction(async (tx) => {
    const item = await tx.orderItem.update({ where: { id: itemId }, data });
    await recordAudit(tx, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: 'UPDATE',
      entityType: 'ORDER_ITEM',
      entityId: item.id,
      customerId: item.customerId,
      orderMasterId: item.orderMasterId,
      summary: `编辑货物 ${item.name}`,
      before,
      after: item,
      ip: meta.ip,
      userAgent: meta.userAgent
    });
    return item;
  });

  publishEvent({
    type: 'item.updated',
    actor: user.name,
    customerId: updated.customerId,
    entityType: 'ORDER_ITEM',
    entityId: updated.id,
    payload: { name: updated.name }
  });
  return updated;
}

export async function deleteOrderItem(itemId: string, user: SessionUser, meta: RequestMeta = {}) {
  const before = await prisma.orderItem.findFirst({ where: { id: itemId, deletedAt: null } });
  if (!before) throw notFound('货物不存在');
  const deleted = await prisma.$transaction(async (tx) => {
    const item = await tx.orderItem.update({ where: { id: itemId }, data: { deletedAt: new Date() } });
    await recordAudit(tx, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: 'DELETE',
      entityType: 'ORDER_ITEM',
      entityId: item.id,
      customerId: item.customerId,
      orderMasterId: item.orderMasterId,
      summary: `删除货物 ${item.name}`,
      before,
      after: item,
      ip: meta.ip,
      userAgent: meta.userAgent
    });
    return item;
  });
  publishEvent({
    type: 'item.deleted',
    actor: user.name,
    customerId: deleted.customerId,
    entityType: 'ORDER_ITEM',
    entityId: deleted.id
  });
  return { id: deleted.id };
}
