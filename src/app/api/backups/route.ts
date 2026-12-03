import { api, getIp, getUserAgent, parseBody } from '@/lib/http';
import { backupCreateSchema } from '@/lib/validators';
import { createBackup, listBackups } from '@/lib/backup';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const GET = api(
  async () => {
    const items = await listBackups(60);
    return {
      items,
      storage: {
        driver: process.env.STORAGE_DRIVER ?? 'local',
        keep: Number(process.env.BACKUP_KEEP ?? 30),
        cron: process.env.BACKUP_CRON ?? '30 2 * * *'
      }
    };
  },
  { permission: 'backup.read' }
);

export const POST = api(
  async ({ req, user }) => {
    const input = await parseBody(req, backupCreateSchema);
    const record = await createBackup({
      userId: user.id,
      userName: user.name,
      userRole: user.roleName,
      note: input.note,
      trigger: input.trigger
    });
    return record;
  },
  { permission: 'backup.manage' }
);
