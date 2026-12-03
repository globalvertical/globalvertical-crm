import fs from 'node:fs/promises';
import path from 'node:path';
import { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { backupRoot } from './storage';
import { recordAudit } from './audit';
import { ApiError, badRequest, notFound } from './errors';

/** Ordered child → parent so foreign keys never block a restore. */
const TABLES: Array<{ model: string; delegate: string }> = [
  { model: 'AuditLog', delegate: 'auditLog' },
  { model: 'VersionSnapshot', delegate: 'versionSnapshot' },
  { model: 'Notification', delegate: 'notification' },
  { model: 'ExportLog', delegate: 'exportLog' },
  { model: 'BackupRecord', delegate: 'backupRecord' },
  { model: 'WebPushSubscription', delegate: 'webPushSubscription' },
  { model: 'Attachment', delegate: 'attachment' },
  { model: 'Note', delegate: 'note' },
  { model: 'TrackingEvent', delegate: 'trackingEvent' },
  { model: 'Shipment', delegate: 'shipment' },
  { model: 'OrderItem', delegate: 'orderItem' },
  { model: 'OrderLink', delegate: 'orderLink' },
  { model: 'LogisticsOrder', delegate: 'logisticsOrder' },
  { model: 'PurchaseOrder', delegate: 'purchaseOrder' },
  { model: 'Inquiry', delegate: 'inquiry' },
  { model: 'OrderMaster', delegate: 'orderMaster' },
  { model: 'FollowUpTask', delegate: 'followUpTask' },
  { model: 'Customer', delegate: 'customer' },
  { model: 'User', delegate: 'user' },
  { model: 'Role', delegate: 'role' },
  { model: 'FollowUpRule', delegate: 'followUpRule' },
  { model: 'Setting', delegate: 'setting' }
];

// Insert order is the reverse of the delete order above.
const INSERT_ORDER = [...TABLES].reverse();

export interface BackupPayload {
  version: number;
  createdAt: string;
  app: string;
  tables: Record<string, unknown[]>;
}

export function backupFileName(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(
    now.getMinutes()
  )}${pad(now.getSeconds())}`;
  return `backup-${stamp}.json`;
}

function dateFieldsFor(model: string): string[] {
  const found = Prisma.dmmf.datamodel.models.find((m) => m.name === model);
  return found ? found.fields.filter((f) => f.type === 'DateTime').map((f) => f.name) : [];
}

function hydrateRow(model: string, row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...row };
  for (const field of dateFieldsFor(model)) {
    const value = out[field];
    if (typeof value === 'string' && value) out[field] = new Date(value);
  }
  return out;
}

async function ensureDir(): Promise<string> {
  const dir = backupRoot();
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

/** Dumps every table to a timestamped JSON file and records it. */
export async function createBackup(options: {
  userId?: string | null;
  userName?: string;
  userRole?: string;
  note?: string;
  trigger?: 'MANUAL' | 'CRON';
} = {}) {
  const dir = await ensureDir();
  const payload: BackupPayload = {
    version: 1,
    createdAt: new Date().toISOString(),
    app: 'global-vertical-crm',
    tables: {}
  };
  const counts: Record<string, number> = {};

  for (const table of TABLES) {
    const delegate = (prisma as unknown as Record<string, any>)[table.delegate];
    const rows = await delegate.findMany();
    payload.tables[table.delegate] = rows;
    counts[table.delegate] = rows.length;
  }

  const filename = backupFileName();
  const target = path.join(dir, filename);
  const json = JSON.stringify(payload);
  await fs.writeFile(target, json, 'utf8');

  const record = await prisma.backupRecord.create({
    data: {
      filename,
      sizeBytes: Buffer.byteLength(json),
      tableCounts: JSON.stringify(counts),
      status: 'READY',
      trigger: options.trigger ?? 'MANUAL',
      note: options.note ?? '',
      createdById: options.userId ?? null
    }
  });

  await recordAudit(prisma, {
    userId: options.userId ?? null,
    actorName: options.userName ?? 'system',
    actorRole: options.userRole ?? 'SYSTEM',
    action: 'BACKUP',
    entityType: 'BACKUP',
    entityId: record.id,
    summary: `生成全库备份 ${filename}（${counts.customer ?? 0} 客户 / ${counts.orderMaster ?? 0} 订单）`,
    after: { filename, counts },
    snapshot: false
  });

  await pruneOldBackups(Number(process.env.BACKUP_KEEP || 30));
  return record;
}

export async function listBackups(limit = 50) {
  return prisma.backupRecord.findMany({
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: { createdBy: { select: { name: true } } }
  });
}

export async function readBackupFile(filename: string): Promise<Buffer> {
  if (!/^backup-[0-9]{8}-[0-9]{6}\.json$/.test(filename)) throw badRequest('非法的备份文件名');
  const target = path.join(backupRoot(), filename);
  try {
    return await fs.readFile(target);
  } catch {
    throw notFound('备份文件不存在或已清理');
  }
}

export async function deleteBackupFile(filename: string): Promise<void> {
  if (!/^backup-[0-9]{8}-[0-9]{6}\.json$/.test(filename)) throw badRequest('非法的备份文件名');
  await fs.rm(path.join(backupRoot(), filename), { force: true });
}

/**
 * Restores the database from a backup file inside one transaction.
 * Guarded by the literal "RESTORE" confirmation at the API layer.
 */
export async function restoreBackup(options: {
  filename: string;
  userId: string;
  userName: string;
  userRole: string;
}) {
  const buffer = await readBackupFile(options.filename);
  let payload: BackupPayload;
  try {
    payload = JSON.parse(buffer.toString('utf8')) as BackupPayload;
  } catch {
    throw badRequest('备份文件不是合法 JSON');
  }
  if (!payload.tables || typeof payload.tables !== 'object') throw badRequest('备份文件结构不正确');

  const counts: Record<string, number> = {};

  await prisma.$transaction(
    async (tx) => {
      for (const table of TABLES) {
        await (tx as unknown as Record<string, any>)[table.delegate].deleteMany({});
      }
      for (const table of INSERT_ORDER) {
        const rows = (payload.tables[table.delegate] ?? []) as Array<Record<string, unknown>>;
        counts[table.delegate] = rows.length;
        for (const row of rows) {
          await (tx as unknown as Record<string, any>)[table.delegate].create({
            data: hydrateRow(table.model, row)
          });
        }
      }

      const currentUser = await tx.user.findUnique({ where: { id: options.userId } });
      if (!currentUser) {
        throw new ApiError(
          400,
          '备份中不包含当前登录用户，恢复后会导致无法登录。请使用包含该账号的备份，或先在设置中新建管理员账号。'
        );
      }

      await recordAudit(tx, {
        userId: options.userId,
        actorName: options.userName,
        actorRole: options.userRole,
        action: 'IMPORT',
        entityType: 'BACKUP',
        entityId: options.filename,
        summary: `从备份 ${options.filename} 恢复全库（${counts.customer ?? 0} 客户）`,
        after: { filename: options.filename, counts },
        snapshot: false
      });
    },
    { timeout: 120_000, maxWait: 15_000 }
  );

  await prisma.backupRecord.updateMany({
    where: { filename: options.filename },
    data: { status: 'RESTORED', note: `已由 ${options.userName} 于 ${new Date().toISOString()} 恢复` }
  });

  return { filename: options.filename, counts };
}

/** Keeps the newest N backup files + records. */
export async function pruneOldBackups(keep: number): Promise<number> {
  if (!Number.isFinite(keep) || keep < 3) keep = 3;
  const all = await prisma.backupRecord.findMany({ orderBy: { createdAt: 'desc' }, skip: keep });
  let removed = 0;
  for (const record of all) {
    await deleteBackupFile(record.filename).catch(() => undefined);
    await prisma.backupRecord.delete({ where: { id: record.id } }).catch(() => undefined);
    removed += 1;
  }
  return removed;
}

export async function backupStats() {
  const [count, latest] = await Promise.all([
    prisma.backupRecord.count(),
    prisma.backupRecord.findFirst({ orderBy: { createdAt: 'desc' } })
  ]);
  return { count, latest };
}
