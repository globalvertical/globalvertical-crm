import { prisma } from '../prisma';
import { recordAudit } from '../audit';
import { publishEvent } from '../events';
import { inquiryCode, orderCode, purchaseCode } from '../sequence';
import { notFound } from '../errors';
import type { SessionUser } from '../auth';
import { generateFollowUpTasks, refreshCustomerMetrics } from '../followup';
import { syncOrderStatus } from './orders';
import type { inquiryCreateSchema, inquiryUpdateSchema, purchaseCreateSchema, purchaseUpdateSchema } from '../validators';
import type { z } from 'zod';
import type { RequestMeta } from './customers';

type InquiryCreate = z.infer<typeof inquiryCreateSchema>;
type InquiryUpdate = z.infer<typeof inquiryUpdateSchema>;
type PurchaseCreate = z.infer<typeof purchaseCreateSchema>;
type PurchaseUpdate = z.infer<typeof purchaseUpdateSchema>;

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00+08:00` : value);
  return Number.isNaN(date.getTime()) ? null : date;
}

async function assertCustomer(customerId: string) {
  const customer = await prisma.customer.findFirst({ where: { id: customerId, deletedAt: null } });
  if (!customer) throw notFound('客户不存在');
  return customer;
}

// ------------------------------------------------------------------ inquiries

export async function createInquiry(customerId: string, input: InquiryCreate, user: SessionUser, meta: RequestMeta = {}) {
  const customer = await assertCustomer(customerId);
  const no = await inquiryCode();

  const created = await prisma.$transaction(async (tx) => {
    const inquiry = await tx.inquiry.create({
      data: {
        inquiryNo: no,
        customerId,
        inquiryAt: parseDate(input.inquiryAt) ?? new Date(),
        source: input.source,
        productRequirement: input.productRequirement,
        quantity: input.quantity,
        targetPrice: input.targetPrice ?? null,
        quotedAmount: input.quotedAmount ?? null,
        quotedCurrency: input.quotedCurrency,
        quoteStatus: input.quoteStatus,
        followUpStatus: input.followUpStatus,
        priority: input.priority,
        ownerId: input.ownerId ?? user.id,
        createdById: user.id,
        remark: input.remark,
        nextFollowUpAt: parseDate(input.nextFollowUpAt)
      }
    });
    await tx.customer.update({
      where: { id: customerId },
      data: { lastContactAt: new Date() }
    });
    await recordAudit(tx, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: 'CREATE',
      entityType: 'INQUIRY',
      entityId: inquiry.id,
      customerId,
      summary: `新增询盘 ${inquiry.inquiryNo}：${inquiry.productRequirement.slice(0, 40)}`,
      after: inquiry,
      ip: meta.ip,
      userAgent: meta.userAgent
    });
    return inquiry;
  });

  publishEvent({
    type: 'inquiry.created',
    actor: user.name,
    customerId,
    entityType: 'INQUIRY',
    entityId: created.id,
    payload: { inquiryNo: created.inquiryNo, customer: customer.name }
  });
  await generateFollowUpTasks({ customerId }).catch(() => undefined);
  return created;
}

export async function updateInquiry(inquiryId: string, input: InquiryUpdate, user: SessionUser, meta: RequestMeta = {}) {
  const before = await prisma.inquiry.findFirst({ where: { id: inquiryId, deletedAt: null } });
  if (!before) throw notFound('询盘不存在');

  const data: Record<string, unknown> = {};
  if (input.productRequirement !== undefined) data.productRequirement = input.productRequirement;
  if (input.quantity !== undefined) data.quantity = input.quantity;
  if (input.source !== undefined) data.source = input.source;
  if (input.targetPrice !== undefined) data.targetPrice = input.targetPrice ?? null;
  if (input.quotedAmount !== undefined) data.quotedAmount = input.quotedAmount ?? null;
  if (input.quotedCurrency !== undefined) data.quotedCurrency = input.quotedCurrency;
  if (input.quoteStatus !== undefined) data.quoteStatus = input.quoteStatus;
  if (input.followUpStatus !== undefined) data.followUpStatus = input.followUpStatus;
  if (input.priority !== undefined) data.priority = input.priority;
  if (input.ownerId !== undefined) data.ownerId = input.ownerId ?? null;
  if (input.remark !== undefined) data.remark = input.remark;
  if (input.inquiryAt !== undefined) data.inquiryAt = parseDate(input.inquiryAt) ?? before.inquiryAt;
  if (input.nextFollowUpAt !== undefined) data.nextFollowUpAt = parseDate(input.nextFollowUpAt);
  data.version = { increment: 1 };

  const statusChanged = input.followUpStatus !== undefined && input.followUpStatus !== before.followUpStatus;

  const updated = await prisma.$transaction(async (tx) => {
    const inquiry = await tx.inquiry.update({ where: { id: inquiryId }, data });
    await recordAudit(tx, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: statusChanged ? 'STATUS_CHANGE' : 'UPDATE',
      entityType: 'INQUIRY',
      entityId: inquiry.id,
      customerId: inquiry.customerId,
      summary: statusChanged
        ? `询盘 ${inquiry.inquiryNo} 状态：${before.followUpStatus} → ${inquiry.followUpStatus}`
        : `编辑询盘 ${inquiry.inquiryNo}`,
      before,
      after: inquiry,
      ip: meta.ip,
      userAgent: meta.userAgent
    });
    return inquiry;
  });

  publishEvent({
    type: 'inquiry.updated',
    actor: user.name,
    customerId: updated.customerId,
    entityType: 'INQUIRY',
    entityId: updated.id,
    payload: { status: updated.followUpStatus }
  });
  return updated;
}

export async function deleteInquiry(inquiryId: string, user: SessionUser, meta: RequestMeta = {}) {
  const before = await prisma.inquiry.findFirst({ where: { id: inquiryId, deletedAt: null } });
  if (!before) throw notFound('询盘不存在');
  const deleted = await prisma.$transaction(async (tx) => {
    const inquiry = await tx.inquiry.update({ where: { id: inquiryId }, data: { deletedAt: new Date() } });
    await recordAudit(tx, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: 'DELETE',
      entityType: 'INQUIRY',
      entityId: inquiry.id,
      customerId: inquiry.customerId,
      summary: `删除询盘 ${inquiry.inquiryNo}`,
      before,
      after: inquiry,
      ip: meta.ip,
      userAgent: meta.userAgent
    });
    return inquiry;
  });
  publishEvent({
    type: 'inquiry.deleted',
    actor: user.name,
    customerId: deleted.customerId,
    entityType: 'INQUIRY',
    entityId: deleted.id
  });
  return { id: deleted.id };
}

// ------------------------------------------------------------ purchase orders

async function ensureOrderMaster(options: {
  customerId: string;
  orderMasterId?: string | null;
  title: string;
  amount?: number | null;
  currency?: string;
  orderDate: Date;
  ownerId?: string | null;
  userId: string;
}) {
  if (options.orderMasterId) {
    const existing = await prisma.orderMaster.findFirst({
      where: { id: options.orderMasterId, customerId: options.customerId, deletedAt: null }
    });
    if (!existing) throw notFound('关联的统一订单不存在');
    return existing;
  }
  const no = await orderCode();
  return prisma.orderMaster.create({
    data: {
      orderNo: no,
      customerId: options.customerId,
      title: options.title,
      status: 'CONFIRMED',
      totalAmount: options.amount ?? null,
      currency: options.currency ?? 'USD',
      orderDate: options.orderDate,
      ownerId: options.ownerId ?? options.userId,
      createdById: options.userId
    }
  });
}

export async function createPurchaseOrder(
  customerId: string,
  input: PurchaseCreate,
  user: SessionUser,
  meta: RequestMeta = {}
) {
  const customer = await assertCustomer(customerId);
  const orderedAt = parseDate(input.orderedAt) ?? new Date();

  const master = await ensureOrderMaster({
    customerId,
    orderMasterId: input.orderMasterId ?? null,
    title: input.orderTitle || `${customer.name} · ${input.productSummary.slice(0, 40)}`,
    amount: input.amount ?? null,
    currency: input.currency,
    orderDate: orderedAt,
    ownerId: input.ownerId ?? null,
    userId: user.id
  });

  const poNo = await purchaseCode();

  const created = await prisma.$transaction(async (tx) => {
    const purchase = await tx.purchaseOrder.create({
      data: {
        poNo,
        customerId,
        orderMasterId: master.id,
        supplier: input.supplier,
        productSummary: input.productSummary,
        quantity: input.quantity,
        amount: input.amount ?? null,
        currency: input.currency,
        status: input.status,
        orderedAt,
        expectedAt: parseDate(input.expectedAt),
        ownerId: input.ownerId ?? user.id,
        remark: input.remark
      }
    });
    await recordAudit(tx, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: 'CREATE',
      entityType: 'PURCHASE_ORDER',
      entityId: purchase.id,
      customerId,
      orderMasterId: master.id,
      summary: `新建采购订单 ${purchase.poNo}（${purchase.productSummary.slice(0, 30)}）`,
      after: purchase,
      ip: meta.ip,
      userAgent: meta.userAgent
    });
    return purchase;
  });

  await syncOrderStatus(master.id, user, meta);
  publishEvent({
    type: 'purchase.created',
    actor: user.name,
    customerId,
    entityType: 'PURCHASE_ORDER',
    entityId: created.id,
    payload: { poNo: created.poNo, orderMasterId: master.id }
  });
  await refreshCustomerMetrics().catch(() => undefined);
  return created;
}

export async function updatePurchaseOrder(
  purchaseId: string,
  input: PurchaseUpdate,
  user: SessionUser,
  meta: RequestMeta = {}
) {
  const before = await prisma.purchaseOrder.findFirst({ where: { id: purchaseId, deletedAt: null } });
  if (!before) throw notFound('采购订单不存在');

  const data: Record<string, unknown> = {};
  if (input.productSummary !== undefined) data.productSummary = input.productSummary;
  if (input.supplier !== undefined) data.supplier = input.supplier;
  if (input.quantity !== undefined) data.quantity = input.quantity;
  if (input.amount !== undefined) data.amount = input.amount ?? null;
  if (input.currency !== undefined) data.currency = input.currency;
  if (input.status !== undefined) data.status = input.status;
  if (input.ownerId !== undefined) data.ownerId = input.ownerId ?? null;
  if (input.remark !== undefined) data.remark = input.remark;
  if (input.orderedAt !== undefined) data.orderedAt = parseDate(input.orderedAt) ?? before.orderedAt;
  if (input.expectedAt !== undefined) data.expectedAt = parseDate(input.expectedAt);
  data.version = { increment: 1 };

  const statusChanged = input.status !== undefined && input.status !== before.status;

  const updated = await prisma.$transaction(async (tx) => {
    const purchase = await tx.purchaseOrder.update({ where: { id: purchaseId }, data });
    if (purchase.orderMasterId && (input.amount !== undefined || input.productSummary !== undefined)) {
      await tx.orderMaster.update({
        where: { id: purchase.orderMasterId },
        data: {
          totalAmount: purchase.amount ?? null,
          currency: purchase.currency,
          ...(input.productSummary ? { title: `${purchase.productSummary.slice(0, 40)}` } : {})
        }
      });
    }
    await recordAudit(tx, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: statusChanged ? 'STATUS_CHANGE' : 'UPDATE',
      entityType: 'PURCHASE_ORDER',
      entityId: purchase.id,
      customerId: purchase.customerId,
      orderMasterId: purchase.orderMasterId,
      summary: statusChanged
        ? `采购订单 ${purchase.poNo} 状态：${before.status} → ${purchase.status}`
        : `编辑采购订单 ${purchase.poNo}`,
      before,
      after: purchase,
      ip: meta.ip,
      userAgent: meta.userAgent
    });
    return purchase;
  });

  if (updated.orderMasterId) await syncOrderStatus(updated.orderMasterId, user, meta);
  publishEvent({
    type: 'purchase.updated',
    actor: user.name,
    customerId: updated.customerId,
    entityType: 'PURCHASE_ORDER',
    entityId: updated.id,
    payload: { status: updated.status, poNo: updated.poNo, orderMasterId: updated.orderMasterId }
  });
  return updated;
}

export async function deletePurchaseOrder(purchaseId: string, user: SessionUser, meta: RequestMeta = {}) {
  const before = await prisma.purchaseOrder.findFirst({ where: { id: purchaseId, deletedAt: null } });
  if (!before) throw notFound('采购订单不存在');
  const deleted = await prisma.$transaction(async (tx) => {
    const purchase = await tx.purchaseOrder.update({ where: { id: purchaseId }, data: { deletedAt: new Date() } });
    await recordAudit(tx, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: 'DELETE',
      entityType: 'PURCHASE_ORDER',
      entityId: purchase.id,
      customerId: purchase.customerId,
      orderMasterId: purchase.orderMasterId,
      summary: `删除采购订单 ${purchase.poNo}`,
      before,
      after: purchase,
      ip: meta.ip,
      userAgent: meta.userAgent
    });
    return purchase;
  });
  publishEvent({
    type: 'purchase.deleted',
    actor: user.name,
    customerId: deleted.customerId,
    entityType: 'PURCHASE_ORDER',
    entityId: deleted.id
  });
  return { id: deleted.id };
}
