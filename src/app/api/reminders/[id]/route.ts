import { prisma } from '@/lib/prisma';
import { api, getIp, getUserAgent, parseBody } from '@/lib/http';
import { reminderUpdateSchema } from '@/lib/validators';
import { notFound } from '@/lib/errors';
import { completeFollowUpTask, snoozeUntil } from '@/lib/followup';
import { recordAudit } from '@/lib/audit';
import { publishEvent } from '@/lib/events';

export const dynamic = 'force-dynamic';

export const PATCH = api(
  async ({ req, params, user }) => {
    const input = await parseBody(req, reminderUpdateSchema);
    const before = await prisma.followUpTask.findUnique({ where: { id: params.id }, include: { customer: true } });
    if (!before) throw notFound('跟进任务不存在');

    if (input.status === 'DONE') {
      const updated = await completeFollowUpTask(params.id, user.id, { note: input.note });
      await recordAudit(prisma, {
        userId: user.id,
        actorName: user.name,
        actorRole: user.roleName,
        action: 'COMPLETE',
        entityType: 'FOLLOWUP_TASK',
        entityId: params.id,
        customerId: before.customerId,
        summary: `完成跟进任务：${before.customer.name} 第 ${before.ruleDay} 天`,
        before,
        after: updated ?? undefined,
        ip: getIp(req),
        userAgent: getUserAgent(req),
        snapshot: false
      });
      publishEvent({
        type: 'task.updated',
        actor: user.name,
        customerId: before.customerId,
        entityType: 'FOLLOWUP_TASK',
        entityId: params.id,
        payload: { status: 'DONE' }
      });
      return updated;
    }

    const data: Record<string, unknown> = {};
    if (input.status) data.status = input.status;
    if (input.note !== undefined) data.note = input.note;
    if (input.status === 'SNOOZED') {
      const until = snoozeUntil(input.snoozeDays ?? 1);
      data.snoozedUntil = until;
      data.dueAt = until;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const task = await tx.followUpTask.update({ where: { id: params.id }, data });
      await recordAudit(tx, {
        userId: user.id,
        actorName: user.name,
        actorRole: user.roleName,
        action: input.status ? 'STATUS_CHANGE' : 'UPDATE',
        entityType: 'FOLLOWUP_TASK',
        entityId: task.id,
        customerId: task.customerId,
        summary: `更新跟进任务：${before.customer.name} 第 ${task.ruleDay} 天 → ${task.status}`,
        before,
        after: task,
        ip: getIp(req),
        userAgent: getUserAgent(req),
        snapshot: false
      });
      return task;
    });

    publishEvent({
      type: 'task.updated',
      actor: user.name,
      customerId: before.customerId,
      entityType: 'FOLLOWUP_TASK',
      entityId: params.id,
      payload: { status: updated.status }
    });
    return updated;
  },
  { permission: 'reminder.write' }
);
