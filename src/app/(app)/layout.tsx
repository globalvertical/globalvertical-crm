import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { reminderStats } from '@/lib/followup';
import { prisma } from '@/lib/prisma';
import { AppShell } from '@/components/app-shell';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect('/login');

  const [reminders, unread] = await Promise.all([
    reminderStats(),
    prisma.notification.count({ where: { userId: user.id, isRead: false } })
  ]);

  return (
    <AppShell
      user={{
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        roleName: user.roleName,
        jobTitle: user.jobTitle,
        permissions: user.permissions
      }}
      reminders={{ dueToday: reminders.dueToday, overdue: reminders.overdue, highOverdue: reminders.highOverdue }}
      unread={unread}
    >
      {children}
    </AppShell>
  );
}
