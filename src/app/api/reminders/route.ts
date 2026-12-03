import { prisma } from '@/lib/prisma';
import { api } from '@/lib/http';
import { listReminderTasks, reminderStats } from '@/lib/followup';

export const dynamic = 'force-dynamic';

export const GET = api(async ({ req }) => {
  const search = req.nextUrl.searchParams;
  const filter = (search.get('filter') ?? 'today') as 'today' | 'overdue' | 'upcoming' | 'done' | 'all';
  const [stats, tasks] = await Promise.all([
    reminderStats(),
    listReminderTasks({ filter, take: Number(search.get('take') ?? 100) })
  ]);

  const recentDone = await prisma.followUpTask.findMany({
    where: { status: 'DONE' },
    orderBy: { completedAt: 'desc' },
    take: 5,
    include: { customer: { select: { id: true, name: true } }, completedBy: { select: { name: true } } }
  });

  return { stats, tasks, recentDone };
}, { permission: 'reminder.read' });
