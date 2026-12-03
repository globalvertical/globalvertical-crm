import { prisma } from '@/lib/prisma';
import { api, getIp, getUserAgent, parseBody } from '@/lib/http';
import { settingsUpdateSchema } from '@/lib/validators';
import { getSettings, updateSettings } from '@/lib/settings';
import { recordAudit } from '@/lib/audit';
import { storageDriver } from '@/lib/storage';
import { isPushConfigured } from '@/lib/push';

export const dynamic = 'force-dynamic';

export const GET = api(async () => {
  const [settings, rules, storage, backups] = await Promise.all([
    getSettings(),
    prisma.followUpRule.findMany({ orderBy: { day: 'asc' } }),
    Promise.resolve(storageDriver()),
    prisma.backupRecord.findFirst({ orderBy: { createdAt: 'desc' }, select: { createdAt: true, filename: true } })
  ]);

  return {
    settings,
    rules,
    runtime: {
      storageDriver: storage,
      pushConfigured: isPushConfigured(),
      cronSecretConfigured: Boolean(process.env.CRON_SECRET),
      dailyDigestCron: process.env.DAILY_DIGEST_CRON ?? '0 9 * * *',
      backupCron: process.env.BACKUP_CRON ?? '30 2 * * *',
      registrationOpen: process.env.REGISTRATION_OPEN !== 'false',
      appUrl: process.env.APP_URL ?? 'http://localhost:3000'
    },
    latestBackup: backups
  };
}, { permission: 'settings.read' });

export const PUT = api(
  async ({ req, user }) => {
    const input = await parseBody(req, settingsUpdateSchema);
    const before = await getSettings();
    const after = await updateSettings(input);

    await recordAudit(prisma, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: 'UPDATE',
      entityType: 'SETTING',
      entityId: 'app.settings',
      summary: '更新系统设置（提醒/Webhook/公司信息）',
      before,
      after,
      ip: getIp(req),
      userAgent: getUserAgent(req),
      snapshot: false
    });

    return after;
  },
  { permission: 'settings.write' }
);
