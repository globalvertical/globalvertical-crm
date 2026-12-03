import { getSessionUser } from '@/lib/auth';
import { ReminderCenter } from '@/components/reminders/reminder-center';

export const dynamic = 'force-dynamic';
export const metadata = { title: '提醒中心' };

export default async function RemindersPage() {
  const user = await getSessionUser();
  const permissions = user?.permissions ?? [];
  return <ReminderCenter canWrite={permissions.includes('reminder.write')} permissions={permissions} />;
}
