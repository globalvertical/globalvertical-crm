import { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from './prisma';

export type DbClient = PrismaClient | Prisma.TransactionClient;

export interface AuditInput {
  userId?: string | null;
  actorName?: string;
  actorRole?: string;
  action: string;
  entityType: string;
  entityId: string;
  customerId?: string | null;
  orderMasterId?: string | null;
  summary?: string;
  before?: unknown;
  after?: unknown;
  ip?: string;
  userAgent?: string;
  /** Also write a VersionSnapshot row (default: true when before/after given) */
  snapshot?: boolean;
  label?: string;
}

/** ISO-stringify Dates so snapshots are portable JSON. */
export function serialize(value: unknown): string {
  return JSON.stringify(value ?? null, (_key, val) => (val instanceof Date ? val.toISOString() : val));
}

/** Shallow diff of the fields that actually changed. */
export function diffObjects(before: unknown, after: unknown): Record<string, { from: unknown; to: unknown }> {
  const out: Record<string, { from: unknown; to: unknown }> = {};
  if (!before || !after || typeof before !== 'object' || typeof after !== 'object') return out;
  const b = before as Record<string, unknown>;
  const a = after as Record<string, unknown>;
  const keys = new Set([...Object.keys(b), ...Object.keys(a)]);
  for (const key of keys) {
    if (key === 'updatedAt') continue;
    const bv = normalize(b[key]);
    const av = normalize(a[key]);
    if (bv !== av) out[key] = { from: b[key] ?? null, to: a[key] ?? null };
  }
  return out;
}

function normalize(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

/**
 * Writes the immutable audit trail entry and (optionally) a version snapshot.
 * Must be called inside the same transaction as the mutation it describes.
 */
export async function recordAudit(db: DbClient, input: AuditInput): Promise<void> {
  const summary = input.summary ?? `${input.action} ${input.entityType}`;
  await db.auditLog.create({
    data: {
      actorId: input.userId ?? null,
      actorName: input.actorName ?? 'system',
      actorRole: input.actorRole ?? 'SYSTEM',
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      customerId: input.customerId ?? null,
      summary,
      beforeJson: input.before === undefined ? null : serialize(input.before),
      afterJson: input.after === undefined ? null : serialize(input.after),
      ip: input.ip ?? '',
      userAgent: input.userAgent ?? ''
    }
  });

  const wantsSnapshot = input.snapshot ?? (input.before !== undefined || input.after !== undefined);
  if (!wantsSnapshot) return;
  if (!input.after && !input.before) return;

  const aggregate = await db.versionSnapshot.aggregate({
    where: { entityType: input.entityType, entityId: input.entityId },
    _max: { version: true }
  });
  const nextVersion = (aggregate._max.version ?? 0) + 1;

  await db.versionSnapshot.create({
    data: {
      entityType: input.entityType,
      entityId: input.entityId,
      customerId: input.customerId ?? null,
      orderMasterId: input.orderMasterId ?? null,
      version: nextVersion,
      action: input.action,
      label: input.label ?? summary,
      snapshotJson: serialize(input.after ?? input.before),
      diffJson: JSON.stringify(diffObjects(input.before, input.after)),
      createdById: input.userId ?? null
    }
  });
}

/**
 * Convenience wrapper that runs a mutation + audit + snapshot atomically.
 */
export async function withAudit<T>(
  tx: Prisma.TransactionClient,
  input: AuditInput,
  mutate: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  const result = await mutate(tx);
  await recordAudit(tx, input);
  return result;
}

export async function logAudit(input: AuditInput): Promise<void> {
  await prisma.$transaction((tx) => recordAudit(tx, input));
}
