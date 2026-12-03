import { prisma } from '../prisma';
import { recordAudit } from '../audit';
import { publishEvent } from '../events';
import { logisticsCode, orderCode } from '../sequence';
import { notFound } from '../errors';
import type { SessionUser } from '../auth';
import type { RequestMeta } from './customers';
import { syncOrderStatus } from './orders';
import { LOGISTICS_STATUS_LABELS, TRACKING_STATUS_LABELS, labelOf } from '../types';
import type { logisticsCreateSchema, logisticsUpdateSchema, trackingCreateSchema, trackingUpdateSchema } from '../validators';
import type { z } from 'zod';

type LogisticsCreate = z.infer<typeof logisticsCreateSchema>;
type LogisticsUpdate = z.infer<typeof logisticsUpdateSchema>;
type TrackingCreate = z.infer<typeof trackingCreateSchema>;
type TrackingUpdate = z.infer<typeof trackingUpdateSchema>;

const STATUS_TO_TRACKING: Record<string, string> = {
  INQUIRY: 'INFO',
  QUOTED: 'INFO',
  BOOKED: 'INFO',
  PICKED_UP: 'PICKED_UP',
  IN_TRANSIT: 'IN_TRANSIT',
  ARRIVED: 'ARRIVED',
  CUSTOMS: 'CUSTOMS_CLEARED',
  DELIVERED: 'DELIVERED',
  COMPLETED: 'DELIVERED',
  CANCELLED: 'EXCEPTION'
};

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00+08:00` : value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function createLogisticsOrder(
  customerId: string,
  input: LogisticsCreate,
  user: SessionUser,
  meta: RequestMeta = {}
) {
  const customer = await prisma.customer.findFirst({ where: { id: customerId, deletedAt: null } });
  if (!customer) throw notFound('客户不存在');

  let orderMasterId = input.orderMasterId ?? null;
  if (orderMasterId) {
    const master = await prisma.orderMaster.findFirst({ where: { id: orderMasterId, customerId, deletedAt: null } });
    if (!master) throw notFound('关联的统一订单不存在');
  } else {
    const no = await orderCode();
    const master = await prisma.orderMaster.create({
      data: {
        orderNo: no,
        customerId,
        title: `${customer.name} · 物流订单 ${input.origin || ''}${input.origin && input.destination ? ' → ' : ''}${
          input.destination || ''
        }`.trim(),
        status: 'DRAFT',
        currency: input.currency,
        orderDate: new Date(),
        ownerId: input.ownerId ?? user.id,
        createdById: user.id
      }
    });
    orderMasterId = master.id;
  }

  const loNo = await logisticsCode();
  const created = await prisma.$transaction(async (tx) => {
    const logisticsOrder = await tx.logisticsOrder.create({
      data: {
        loNo,
        customerId,
        orderMasterId,
        mode: input.mode,
        origin: input.origin,
        destination: input.destination,
        forwarder: input.forwarder,
        freightCost: input.freightCost ?? null,
        currency: input.currency,
        status: input.status,
        quoteNo: input.quoteNo,
        etd: parseDate(input.etd),
        eta: parseDate(input.eta),
        actualArrival: parseDate(input.actualArrival),
        containerNo: input.containerNo,
        blNo: input.blNo,
        trackingNo: input.trackingNo,
        trackingUrl: input.trackingUrl,
        ownerId: input.ownerId ?? user.id,
        remark: input.remark
      }
    });

    const purchase = await tx.purchaseOrder.findFirst({
      where: { orderMasterId, deletedAt: null },
      select: { id: true }
    });
    if (purchase && orderMasterId) {
      await tx.orderLink.upsert({
        where: {
          fromType_fromId_toType_toId: {
            fromType: 'PURCHASE',
            fromId: purchase.id,
            toType: 'LOGISTICS',
            toId: logisticsOrder.id
          }
        },
        update: {},
        create: {
          customerId,
          orderMasterId,
          fromType: 'PURCHASE',
          fromId: purchase.id,
          toType: 'LOGISTICS',
          toId: logisticsOrder.id,
          relationType: 'FULFILLMENT',
          createdById: user.id
        }
      });
    }

    await recordAudit(tx, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: 'CREATE',
      entityType: 'LOGISTICS_ORDER',
      entityId: logisticsOrder.id,
      customerId,
      orderMasterId,
      summary: `新建物流订单 ${logisticsOrder.loNo}（${input.origin || '起运地待定'} → ${input.destination || '目的地待定'}）`,
      after: logisticsOrder,
      ip: meta.ip,
      userAgent: meta.userAgent
    });
    return logisticsOrder;
  });

  if (orderMasterId) await syncOrderStatus(orderMasterId, user, meta);
  publishEvent({
    type: 'logistics.created',
    actor: user.name,
    customerId,
    entityType: 'LOGISTICS_ORDER',
    entityId: created.id,
    payload: { loNo: created.loNo, orderMasterId }
  });
  return created;
}

export async function updateLogisticsOrder(
  logisticsId: string,
  input: LogisticsUpdate,
  user: SessionUser,
  meta: RequestMeta = {}
) {
  const before = await prisma.logisticsOrder.findFirst({ where: { id: logisticsId, deletedAt: null } });
  if (!before) throw notFound('物流订单不存在');

  const data: Record<string, unknown> = {};
  for (const key of ['mode', 'origin', 'destination', 'forwarder', 'quoteNo', 'containerNo', 'blNo', 'trackingNo', 'trackingUrl', 'remark'] as const) {
    if (input[key] !== undefined) data[key] = input[key];
  }
  if (input.freightCost !== undefined) data.freightCost = input.freightCost ?? null;
  if (input.currency !== undefined) data.currency = input.currency;
  if (input.status !== undefined) data.status = input.status;
  if (input.ownerId !== undefined) data.ownerId = input.ownerId ?? null;
  if (input.etd !== undefined) data.etd = parseDate(input.etd);
  if (input.eta !== undefined) data.eta = parseDate(input.eta);
  if (input.actualArrival !== undefined) data.actualArrival = parseDate(input.actualArrival);
  data.version = { increment: 1 };

  const statusChanged = input.status !== undefined && input.status !== before.status;

  const updated = await prisma.$transaction(async (tx) => {
    const logisticsOrder = await tx.logisticsOrder.update({ where: { id: logisticsId }, data });

    // A status change always leaves a trace on the tracking timeline — the
    // purchasing view and the customer PDF read the same timeline.
    if (statusChanged && input.status) {
      await tx.trackingEvent.create({
        data: {
          logisticsOrderId: logisticsOrder.id,
          eventAt: new Date(),
          status: STATUS_TO_TRACKING[input.status] ?? 'INFO',
          location: logisticsOrder.destination,
          description: `物流状态更新为「${labelOf(LOGISTICS_STATUS_LABELS, input.status)}」`,
          source: 'SYSTEM',
          createdById: user.id,
          isMilestone: ['ARRIVED', 'DELIVERED', 'COMPLETED'].includes(input.status)
        }
      });
      await tx.logisticsOrder.update({
        where: { id: logisticsOrder.id },
        data: { lastTrackingAt: new Date() }
      });
    }

    await recordAudit(tx, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: statusChanged ? 'STATUS_CHANGE' : 'UPDATE',
      entityType: 'LOGISTICS_ORDER',
      entityId: logisticsOrder.id,
      customerId: logisticsOrder.customerId,
      orderMasterId: logisticsOrder.orderMasterId,
      summary: statusChanged
        ? `物流订单 ${logisticsOrder.loNo} 状态：${before.status} → ${logisticsOrder.status}`
        : `编辑物流订单 ${logisticsOrder.loNo}`,
      before,
      after: logisticsOrder,
      ip: meta.ip,
      userAgent: meta.userAgent
    });
    return logisticsOrder;
  });

  if (statusChanged) {
    publishEvent({
      type: 'tracking.created',
      actor: user.name,
      customerId: updated.customerId,
      entityType: 'LOGISTICS_ORDER',
      entityId: updated.id,
      payload: { status: updated.status }
    });
  }
  if (updated.orderMasterId) await syncOrderStatus(updated.orderMasterId, user, meta);
  publishEvent({
    type: 'logistics.updated',
    actor: user.name,
    customerId: updated.customerId,
    entityType: 'LOGISTICS_ORDER',
    entityId: updated.id,
    payload: { status: updated.status, loNo: updated.loNo, orderMasterId: updated.orderMasterId }
  });
  return updated;
}

export async function deleteLogisticsOrder(logisticsId: string, user: SessionUser, meta: RequestMeta = {}) {
  const before = await prisma.logisticsOrder.findFirst({ where: { id: logisticsId, deletedAt: null } });
  if (!before) throw notFound('物流订单不存在');
  const deleted = await prisma.$transaction(async (tx) => {
    const logisticsOrder = await tx.logisticsOrder.update({
      where: { id: logisticsId },
      data: { deletedAt: new Date() }
    });
    await recordAudit(tx, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: 'DELETE',
      entityType: 'LOGISTICS_ORDER',
      entityId: logisticsOrder.id,
      customerId: logisticsOrder.customerId,
      orderMasterId: logisticsOrder.orderMasterId,
      summary: `删除物流订单 ${logisticsOrder.loNo}`,
      before,
      after: logisticsOrder,
      ip: meta.ip,
      userAgent: meta.userAgent
    });
    return logisticsOrder;
  });
  publishEvent({
    type: 'logistics.deleted',
    actor: user.name,
    customerId: deleted.customerId,
    entityType: 'LOGISTICS_ORDER',
    entityId: deleted.id
  });
  return { id: deleted.id };
}

export async function getLogisticsOrder(logisticsId: string) {
  const order = await prisma.logisticsOrder.findFirst({
    where: { id: logisticsId, deletedAt: null },
    include: {
      customer: { select: { id: true, name: true, code: true } },
      owner: { select: { id: true, name: true } },
      order: { select: { id: true, orderNo: true, status: true } },
      shipments: { orderBy: { createdAt: 'desc' } },
      trackingEvents: { where: { deletedAt: null }, orderBy: { eventAt: 'desc' } },
      items: { where: { deletedAt: null }, include: { imageAttachment: true } },
      attachments: true
    }
  });
  if (!order) throw notFound('物流订单不存在');
  return order;
}

// ---------------------------------------------------------------- tracking

export async function createTrackingEvent(
  logisticsOrderId: string,
  input: TrackingCreate,
  user: SessionUser,
  meta: RequestMeta = {}
) {
  const order = await prisma.logisticsOrder.findFirst({ where: { id: logisticsOrderId, deletedAt: null } });
  if (!order) throw notFound('物流订单不存在');

  const created = await prisma.$transaction(async (tx) => {
    const event = await tx.trackingEvent.create({
      data: {
        logisticsOrderId,
        shipmentId: input.shipmentId ?? null,
        eventAt: parseDate(input.eventAt) ?? new Date(),
        status: input.status,
        location: input.location,
        description: input.description,
        source: input.source,
        isMilestone: input.isMilestone,
        createdById: user.id
      }
    });
    await tx.logisticsOrder.update({
      where: { id: logisticsOrderId },
      data: { lastTrackingAt: event.eventAt }
    });
    await recordAudit(tx, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: 'CREATE',
      entityType: 'TRACKING_EVENT',
      entityId: event.id,
      customerId: order.customerId,
      orderMasterId: order.orderMasterId,
      summary: `新增轨迹 ${order.loNo}：${event.description.slice(0, 50)}`,
      after: event,
      ip: meta.ip,
      userAgent: meta.userAgent
    });
    return event;
  });

  publishEvent({
    type: 'tracking.created',
    actor: user.name,
    customerId: order.customerId,
    entityType: 'TRACKING_EVENT',
    entityId: created.id,
    payload: {
      loNo: order.loNo,
      status: labelOf(TRACKING_STATUS_LABELS, created.status),
      location: created.location,
      description: created.description
    }
  });
  return created;
}

export async function updateTrackingEvent(eventId: string, input: TrackingUpdate, user: SessionUser, meta: RequestMeta = {}) {
  const before = await prisma.trackingEvent.findFirst({
    where: { id: eventId, deletedAt: null },
    include: { logisticsOrder: { select: { loNo: true, customerId: true, orderMasterId: true } } }
  });
  if (!before) throw notFound('轨迹节点不存在');

  const data: Record<string, unknown> = {};
  if (input.status !== undefined) data.status = input.status;
  if (input.location !== undefined) data.location = input.location;
  if (input.description !== undefined) data.description = input.description;
  if (input.isMilestone !== undefined) data.isMilestone = input.isMilestone;
  if (input.source !== undefined) data.source = input.source;
  if (input.eventAt !== undefined) data.eventAt = parseDate(input.eventAt) ?? before.eventAt;

  const updated = await prisma.$transaction(async (tx) => {
    const event = await tx.trackingEvent.update({ where: { id: eventId }, data });
    await recordAudit(tx, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: 'UPDATE',
      entityType: 'TRACKING_EVENT',
      entityId: event.id,
      customerId: before.logisticsOrder.customerId,
      orderMasterId: before.logisticsOrder.orderMasterId,
      summary: `编辑轨迹 ${before.logisticsOrder.loNo}：${event.description.slice(0, 50)}`,
      before,
      after: event,
      ip: meta.ip,
      userAgent: meta.userAgent
    });
    return event;
  });

  publishEvent({
    type: 'tracking.updated',
    actor: user.name,
    customerId: before.logisticsOrder.customerId,
    entityType: 'TRACKING_EVENT',
    entityId: updated.id,
    payload: { loNo: before.logisticsOrder.loNo }
  });
  return updated;
}

export async function deleteTrackingEvent(eventId: string, user: SessionUser, meta: RequestMeta = {}) {
  const before = await prisma.trackingEvent.findFirst({
    where: { id: eventId, deletedAt: null },
    include: { logisticsOrder: { select: { loNo: true, customerId: true, orderMasterId: true } } }
  });
  if (!before) throw notFound('轨迹节点不存在');

  const deleted = await prisma.$transaction(async (tx) => {
    const event = await tx.trackingEvent.update({ where: { id: eventId }, data: { deletedAt: new Date() } });
    await recordAudit(tx, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: 'DELETE',
      entityType: 'TRACKING_EVENT',
      entityId: event.id,
      customerId: before.logisticsOrder.customerId,
      orderMasterId: before.logisticsOrder.orderMasterId,
      summary: `删除轨迹 ${before.logisticsOrder.loNo}：${event.description.slice(0, 40)}`,
      before,
      after: event,
      ip: meta.ip,
      userAgent: meta.userAgent
    });
    return event;
  });

  publishEvent({
    type: 'tracking.deleted',
    actor: user.name,
    customerId: before.logisticsOrder.customerId,
    entityType: 'TRACKING_EVENT',
    entityId: deleted.id
  });
  return { id: deleted.id };
}
