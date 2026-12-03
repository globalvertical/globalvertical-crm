import { api, getIp, getUserAgent, parseBody } from '@/lib/http';
import { backupRestoreSchema } from '@/lib/validators';
import { restoreBackup } from '@/lib/backup';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 120;

/** Destructive: replaces the whole database with the selected backup. */
export const POST = api(
  async ({ req, user }) => {
    const input = await parseBody(req, backupRestoreSchema);
    return restoreBackup({
      filename: input.filename,
      userId: user.id,
      userName: user.name,
      userRole: user.roleName
    });
  },
  { permission: 'backup.manage' }
);
