import { prisma } from './prisma';
import { DEFAULT_FOLLOWUP_DAYS, HIGH_OVERDUE_DAYS } from './types';
import { addDays, dateKey, parseDateInput, startOfDay } from './utils';

export interface FollowUpRuleLike {
  day: number;
  label: string;
  template?: string;
  isActive?: boolean;
}

export const DEFAULT_RULES: FollowUpRuleLike[] = DEFAULT_FOLLOWUP_DAYS.map((day) => ({
  day,
  label: `第 ${day} 天跟进`,
  template: `第 ${day} 天回访：确认客户对报价/样品的反馈，记录下一步动作。`,
  isActive: true
}));

const DAY_MS = 86_400_000;

/** Base instant used by the Ebbinghaus schedule: last follow-up, else creation. */
export function scheduleBase(customer: {
  lastFollowUpAt?: Date | null;
  lastContactAt?: Date | null;
  createdAt: Date;
}): Date {
  return customer.lastFollowUpAt ?? customer.lastContactAt ?? customer.createdAt;
}

/** Due instants for a base date and a list of day offsets (10:00 local). */
export function computeDueDates(base: Date, days: number[]): Date[] {
  const baseDay = startOfDay(base);
  const uniqueDays = [...new Set(days)]
    .filter((d) => Number.isFinite(d) && d >= 0)
    .sort((a, b) => a - b);
  return uniqueDays.map((d) => new Date(baseDay.getTime() + d * DAY_MS + 10 * 3_600_000));
}

/** Earliest *future* follow-up instant for the customer card / list column. */
export function computeNextFollowUp(base: Date, days: number[], now: Date = new Date()): Date | null {
  const due = computeDueDates(base, days);
  const next = due.find((d) => d.getTime() > now.getTime());
  return next ?? null;
}

/** Whole days since the last follow-up (0 when followed up today/never). */
export function overdueDaysFor(base: Date | null | undefined, now: Date = new Date()): number {
  if (!base) return 0;
  const days = Math.floor((startOfDay(now).getTime() - startOfDay(base).getTime()) / DAY_MS);
  return Math.max(0, days);
}

export function isHighOverdue(overdueDays: number, threshold = HIGH_OVERDUE_DAYS): boolean {
  return overdueDays > threshold;
}

export async function getActiveRules(): Promise<FollowUpRuleLike[]> {
  const rows = await prisma.followUpRule.findMany({ where: { isActive: true }, orderBy: { day: 'asc' } });
  if (rows.length === 0) return DEFAULT_RULES;
  return rows.map((r) => ({ day: r.day, label: r.label, template: r.template, isActive: r.isActive }));
}

export async function ensureDefaultRules(): Promise<void> {
  const count = await prisma.followUpRule.count();
  if (count > 0) return;
  for (const [index, rule] of DEFAULT_RULES.entries()) {
    await prisma.followUpRule.create({
      data: {
        day: rule.day,
        label: rule.label,
        template: rule.template ?? '',
        isActive: true,
        sortOrder: index
      }
    });
  }
}

export interface GenerateResult {
  scanned: number;
  created: number;
  customerId?: string;
}

/**
 * Idempotent task generation. The unique key (customerId, ruleDay, dueDateKey)
 * means running this twice in a day — cron + manual click, two app instances —
 * never duplicates a follow-up task.
 */
export async function generateFollowUpTasks(options: {
  now?: Date;
  customerId?: string;
  actorId?: string | null;
} = {}): Promise<GenerateResult> {
  const now = options.now ?? new Date();
  const rules = await getActiveRules();
  const days = rules.map((r) => r.day);
  const endOfToday = new Date(startOfDay(now).getTime() + DAY_MS - 1);

  const customers = await prisma.customer.findMany({
    where: {
      deletedAt: null,
      status: 'ACTIVE',
      ...(options.customerId ? { id: options.customerId } : {})
    },
    select: {
      id: true,
      name: true,
      createdAt: true,
      lastFollowUpAt: true,
      lastContactAt: true,
      ownerId: true
    }
  });

  let created = 0;
  for (const customer of customers) {
    const base = scheduleBase(customer);
    for (const rule of rules) {
      const due = new Date(startOfDay(base).getTime() + rule.day * DAY_MS + 10 * 3_600_000);
      if (due.getTime() > endOfToday.getTime()) continue;
      const key = dateKey(due);
      try {
        await prisma.followUpTask.create({
          data: {
            customerId: customer.id,
            ruleDay: rule.day,
            dueDateKey: key,
            dueAt: due,
            title: `${customer.name} · ${rule.label}`,
            status: 'PENDING',
            channel: 'WEB'
          }
        });
        created += 1;
      } catch (error) {
        const code = (error as { code?: string }).code;
        if (code !== 'P2002') throw error;
      }
    }
  }

  await refreshCustomerMetrics(now);
  return { scanned: customers.length, created, customerId: options.customerId };
}

export interface ReminderStats {
  dueToday: number;
  overdue: number;
  highOverdue: number;
  pendingTasks: number;
  completedToday: number;
  upcoming: number;
  totalCustomers: number;
  digestMessage: string;
}

/**
 * Snapshot used by the dashboard card, reminder centre header and the daily
 * desktop/Web Push digest.
 */
export async function reminderStats(now: Date = new Date()): Promise<ReminderStats> {
  const todayStart = startOfDay(now);
  const todayEnd = new Date(todayStart.getTime() + DAY_MS - 1);

  const [customers, dueToday, overdueCustomers, pendingTasks, completedToday, highOverdue] = await Promise.all([
    prisma.customer.count({ where: { deletedAt: null, status: 'ACTIVE' } }),
    prisma.followUpTask.count({
      where: { status: 'PENDING', dueAt: { gte: todayStart, lte: todayEnd } }
    }),
    prisma.customer.count({ where: { deletedAt: null, status: 'ACTIVE', isOverdue: true } }),
    prisma.followUpTask.count({ where: { status: 'PENDING' } }),
    prisma.followUpTask.count({ where: { status: 'DONE', completedAt: { gte: todayStart } } }),
    prisma.customer.count({ where: { deletedAt: null, status: 'ACTIVE', overdueDays: { gt: HIGH_OVERDUE_DAYS } } })
  ]);

  const upcoming = await prisma.followUpTask.count({
    where: { status: 'PENDING', dueAt: { gt: todayEnd } }
  });

  return {
    dueToday,
    overdue: overdueCustomers,
    highOverdue,
    pendingTasks,
    completedToday,
    upcoming,
    totalCustomers: customers,
    digestMessage: `今日需跟进客户 ${dueToday} 个，逾期客户 ${overdueCustomers} 个`
  };
}

/** Recomputes overdue flags & next follow-up for every active customer. */
export async function refreshCustomerMetrics(now: Date = new Date()): Promise<number> {
  const rules = await getActiveRules();
  const days = rules.map((r) => r.day);
  const customers = await prisma.customer.findMany({
    where: { deletedAt: null, status: 'ACTIVE' },
    select: { id: true, createdAt: true, lastFollowUpAt: true, lastContactAt: true, isOverdue: true, overdueDays: true }
  });

  let updated = 0;
  for (const customer of customers) {
    const base = scheduleBase(customer);
    const daysSince = overdueDaysFor(base, now);
    const isOverdue = isHighOverdue(daysSince);
    const nextFollowUpAt = computeNextFollowUp(base, days.length ? days : [...DEFAULT_FOLLOWUP_DAYS], now);
    if (customer.isOverdue !== isOverdue || customer.overdueDays !== daysSince) updated += 1;
    await prisma.customer.update({
      where: { id: customer.id },
      data: {
        isOverdue,
        overdueDays: daysSince,
        nextFollowUpAt,
        lastFollowUpAt: customer.lastFollowUpAt ?? base
      }
    });
  }
  return updated;
}

export async function listReminderTasks(options: {
  filter?: 'today' | 'overdue' | 'upcoming' | 'done' | 'all';
  take?: number;
  now?: Date;
}) {
  const now = options.now ?? new Date();
  const todayStart = startOfDay(now);
  const todayEnd = new Date(todayStart.getTime() + DAY_MS - 1);
  const where: Record<string, unknown> = {};
  switch (options.filter ?? 'today') {
    case 'today':
      where.status = 'PENDING';
      where.dueAt = { gte: todayStart, lte: todayEnd };
      break;
    case 'overdue':
      where.status = 'PENDING';
      where.dueAt = { lt: todayStart };
      break;
    case 'upcoming':
      where.status = 'PENDING';
      where.dueAt = { gt: todayEnd };
      break;
    case 'done':
      where.status = 'DONE';
      break;
    default:
      break;
  }
  return prisma.followUpTask.findMany({
    where,
    orderBy: [{ dueAt: 'asc' }],
    take: Math.min(options.take ?? 100, 300),
    include: {
      customer: {
        select: {
          id: true,
          name: true,
          code: true,
          phone: true,
          isOverdue: true,
          overdueDays: true,
          owner: { select: { id: true, name: true } }
        }
      },
      completedBy: { select: { id: true, name: true } }
    }
  });
}

/** Completing a follow-up also stamps the customer: the Ebbinghaus chain restarts. */
export async function completeFollowUpTask(
  taskId: string,
  userId: string,
  options: { note?: string; followUpAt?: Date } = {}
) {
  const task = await prisma.followUpTask.findUnique({ where: { id: taskId } });
  if (!task) return null;
  const at = options.followUpAt ?? new Date();

  const updated = await prisma.followUpTask.update({
    where: { id: taskId },
    data: {
      status: 'DONE',
      completedAt: at,
      completedById: userId,
      note: options.note ?? task.note
    }
  });

  await prisma.customer.update({
    where: { id: task.customerId },
    data: { lastFollowUpAt: at, lastContactAt: at, overdueDays: 0, isOverdue: false }
  });

  await generateFollowUpTasks({ customerId: task.customerId }).catch(() => undefined);
  return updated;
}

export function snoozeUntil(days: number, now: Date = new Date()): Date {
  return new Date(startOfDay(now).getTime() + days * DAY_MS + 10 * 3_600_000);
}

export function digestEnabledNow(now: Date = new Date()): boolean {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Shanghai', hour: '2-digit', hour12: false }).format(now)
  );
  return hour === 9;
}

/** Used by the tests: parse a "YYYY-MM-DD" offset base deterministically. */
export function baseFromKey(key: string): Date {
  const d = parseDateInput(key);
  return d ?? new Date();
}
