import { prisma } from './prisma';
import { recordAudit } from './audit';
import { badRequest, notFound } from './errors';
import type { SessionUser } from './auth';

const MODEL_MAP: Record<string, string> = {
  CUSTOMER: 'customer',
  INQUIRY: 'inquiry',
  PURCHASE_ORDER: 'purchaseOrder',
  LOGISTICS_ORDER: 'logisticsOrder',
  ORDER: 'orderMaster',
  ORDER_ITEM: 'orderItem',
  TRACKING_EVENT: 'trackingEvent',
  NOTE: 'note',
  SHIPMENT: 'shipment'
};

const RESTORABLE: Record<string, string[]> = {
  CUSTOMER: [
    'name',
    'company',
    'contactName',
    'phone',
    'email',
    'wechat',
    'country',
    'address',
    'source',
    'tags',
    'level',
    'status',
    'remark',
    'ownerId',
    'lastFollowUpAt',
    'nextFollowUpAt',
    'lastContactAt'
  ],
  INQUIRY: [
    'inquiryAt',
    'source',
    'productRequirement',
    'quantity',
    'targetPrice',
    'quotedAmount',
    'quotedCurrency',
    'quoteStatus',
    'followUpStatus',
    'priority',
    'ownerId',
    'remark',
    'nextFollowUpAt',
    'orderId'
  ],
  PURCHASE_ORDER: [
    'supplier',
    'productSummary',
    'quantity',
    'amount',
    'currency',
    'status',
    'orderedAt',
    'expectedAt',
    'ownerId',
    'remark',
    'orderMasterId'
  ],
  LOGISTICS_ORDER: [
    'mode',
    'origin',
    'destination',
    'forwarder',
    'freightCost',
    'currency',
    'status',
    'quoteNo',
    'etd',
    'eta',
    'actualArrival',
    'containerNo',
    'blNo',
    'trackingNo',
    'trackingUrl',
    'ownerId',
    'remark',
    'orderMasterId'
  ],
  ORDER: ['title', 'status', 'totalAmount', 'currency', 'orderDate', 'promisedDate', 'ownerId', 'remark'],
  ORDER_ITEM: [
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
  ],
  TRACKING_EVENT: ['eventAt', 'status', 'location', 'description', 'source', 'isMilestone'],
  NOTE: ['content', 'scope', 'isDraft'],
  SHIPMENT: [
    'mode',
    'carrier',
    'containerNo',
    'sealNo',
    'blNo',
    'awbNo',
    'vessel',
    'voyage',
    'portOfLoading',
    'portOfDischarge',
    'etd',
    'eta',
    'status',
    'packageCount',
    'grossWeightKg',
    'volumeCbm'
  ]
};

// Only models that actually carry a `version` column (Customer does not).
const VERSIONED = new Set(['INQUIRY', 'PURCHASE_ORDER', 'LOGISTICS_ORDER', 'ORDER', 'ORDER_ITEM', 'NOTE']);

function coerceValue(field: string, value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (field.endsWith('At') || field.endsWith('Date')) {
    const d = new Date(String(value));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return value;
}

export interface RestoreResult {
  entityType: string;
  entityId: string;
  restoredFromVersion: number;
  customerId: string | null;
}

/**
 * Point-in-time restore. The snapshot's whitelisted fields are written back,
 * a *new* snapshot is created (RESTORE) and the action is audited — history is
 * append-only, nothing is ever deleted from the trail.
 */
export async function restoreVersion(
  snapshotId: string,
  user: SessionUser,
  meta: { ip?: string; userAgent?: string } = {}
): Promise<RestoreResult> {
  const snapshot = await prisma.versionSnapshot.findUnique({ where: { id: snapshotId } });
  if (!snapshot) throw notFound('版本快照不存在');
  const model = MODEL_MAP[snapshot.entityType];
  const allowed = RESTORABLE[snapshot.entityType];
  if (!model || !allowed) throw badRequest(`不支持恢复的类型：${snapshot.entityType}`);

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(snapshot.snapshotJson) as Record<string, unknown>;
  } catch {
    throw badRequest('版本快照内容损坏，无法恢复');
  }

  const delegate = (prisma as unknown as Record<string, any>)[model];
  const before = await delegate.findUnique({ where: { id: snapshot.entityId } });
  if (!before) throw notFound('原记录已不存在，无法恢复（可联系管理员从备份恢复）');

  const data: Record<string, unknown> = {};
  for (const field of allowed) {
    if (field in parsed) data[field] = coerceValue(field, parsed[field]);
  }
  data.deletedAt = null;
  if (VERSIONED.has(snapshot.entityType)) data.version = { increment: 1 };

  const customerId: string | null = snapshot.customerId ?? before.customerId ?? null;

  await prisma.$transaction(async (tx) => {
    const updated = await (tx as unknown as Record<string, any>)[model].update({
      where: { id: snapshot.entityId },
      data
    });
    await recordAudit(tx, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: 'RESTORE',
      entityType: snapshot.entityType,
      entityId: snapshot.entityId,
      customerId,
      summary: `恢复到版本 v${snapshot.version}（${snapshot.label || snapshot.action}）`,
      before,
      after: updated,
      ip: meta.ip,
      userAgent: meta.userAgent,
      label: `恢复至 v${snapshot.version}`
    });
  });

  return {
    entityType: snapshot.entityType,
    entityId: snapshot.entityId,
    restoredFromVersion: snapshot.version,
    customerId
  };
}

export async function listVersions(params: {
  customerId?: string;
  entityType?: string;
  entityId?: string;
  take?: number;
}) {
  const where: Record<string, unknown> = {};
  if (params.customerId) where.customerId = params.customerId;
  if (params.entityType) where.entityType = params.entityType;
  if (params.entityId) where.entityId = params.entityId;
  return prisma.versionSnapshot.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: Math.min(params.take ?? 50, 200),
    include: { createdBy: { select: { id: true, name: true } } }
  });
}

export function isRestorable(entityType: string): boolean {
  return Boolean(MODEL_MAP[entityType] && RESTORABLE[entityType]);
}
