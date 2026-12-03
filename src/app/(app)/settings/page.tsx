import { getSessionUser } from '@/lib/auth';
import { SettingsView } from '@/components/settings/settings-view';

export const dynamic = 'force-dynamic';
export const metadata = { title: '系统设置' };

export default async function SettingsPage() {
  const user = await getSessionUser();
  return <SettingsView permissions={user?.permissions ?? []} currentUserId={user?.id ?? ''} />;
}
