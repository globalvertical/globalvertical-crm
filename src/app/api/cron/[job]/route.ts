import { api } from '@/lib/http';
import { forbidden } from '@/lib/errors';
import { generateFollowUpTasks, refreshCustomerMetrics } from '@/lib/followup';
import { sendDailyDigest } from '@/lib/push';
import { createBackup } from '@/lib/backup';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 120;

/**
 * HTTP trigger for serverless / external schedulers (Vercel Cron, GitHub
 * Actions, k8s CronJob). Authenticated with CRON_SECRET, never a user session.
 *
 *   GET /api/cron/daily     generate tasks + refresh metrics + push digest
 *   GET /api/cron/followup  generate tasks + refresh metrics (no push)
 *   GET /api/cron/backup    full JSON backup
 */
async function run(req: Request, job: string) {
  const url = new URL(req.url);
  const secret =
    req.headers.get('x-cron-secret') ??
    req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ??
    url.searchParams.get('secret') ??
    '';
  if (!process.env.CRON_SECRET || secret !== process.env.CRON_SECRET) {
    throw forbidden('无效的 CRON_SECRET');
  }

  if (job === 'daily') {
    const tasks = await generateFollowUpTasks();
    await refreshCustomerMetrics();
    const digest = await sendDailyDigest();
    return { job, ok: true, tasks, digest: { message: digest.message, pushSent: digest.pushSent, created: digest.created } };
  }
  if (job === 'followup') {
    const tasks = await generateFollowUpTasks();
    await refreshCustomerMetrics();
    return { job, ok: true, tasks };
  }
  if (job === 'backup') {
    const record = await createBackup({ trigger: 'CRON', note: 'scheduled backup' });
    return { job, ok: true, backup: { id: record.id, filename: record.filename, sizeBytes: record.sizeBytes } };
  }
  throw forbidden('未知的定时任务');
}

export const GET = api(async ({ req, params }) => run(req, params.job), { public: true });
export const POST = api(async ({ req, params }) => run(req, params.job), { public: true });
