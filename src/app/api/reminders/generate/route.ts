import { api } from '@/lib/http';
import { generateFollowUpTasks, refreshCustomerMetrics, reminderStats } from '@/lib/followup';
import { publishEvent } from '@/lib/events';

export const dynamic = 'force-dynamic';

/** Manual trigger — same idempotent generator the cron worker uses. */
export const POST = api(
  async ({ user }) => {
    const result = await generateFollowUpTasks({ actorId: user.id });
    await refreshCustomerMetrics();
    const stats = await reminderStats();
    publishEvent({
      type: 'task.updated',
      actor: user.name,
      entityType: 'FOLLOWUP_TASK',
      entityId: 'bulk',
      payload: { created: result.created, stats }
    });
    return { ...result, stats };
  },
  { permission: 'reminder.write' }
);

export const GET = api(async () => reminderStats(), { permission: 'reminder.read' });
