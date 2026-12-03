/* eslint-disable no-console */
/**
 * Background worker (node-cron).
 *
 * Runs alongside the Next.js server (`npm run worker`) and is responsible for:
 *   08:00  generate Ebbinghaus follow-up tasks + refresh overdue flags
 *   09:00  daily digest  → in-app notifications, Web Push, webhook fallbacks
 *   02:30  full JSON backup (timestamped, pruned to BACKUP_KEEP)
 *
 * Every job is idempotent: tasks are keyed by (customer, day, date) and the
 * digest is keyed by date, so restarting or double-running is safe.
 */
import cron from 'node-cron';
import { prisma } from '../lib/prisma';
import { generateFollowUpTasks, refreshCustomerMetrics } from '../lib/followup';
import { sendDailyDigest } from '../lib/push';
import { createBackup } from '../lib/backup';
import { getSettings } from '../lib/settings';

const TIMEZONE = process.env.TZ || 'Asia/Shanghai';

function log(message: string) {
  console.log(`[worker ${new Date().toISOString()}] ${message}`);
}

async function jobGenerateTasks() {
  try {
    const result = await generateFollowUpTasks();
    await refreshCustomerMetrics();
    log(`跟进任务生成完成：扫描 ${result.scanned} 个客户，新增 ${result.created} 条任务`);
  } catch (error) {
    console.error('[worker] 生成跟进任务失败：', error);
  }
}

async function jobDigest() {
  try {
    const result = await sendDailyDigest();
    log(
      `每日汇总：${result.message}｜站内通知 ${result.created}｜推送成功 ${result.pushSent} 失败 ${result.pushFailed}` +
        (result.alreadySent ? '（今日已发送，跳过）' : '')
    );
  } catch (error) {
    console.error('[worker] 发送每日汇总失败：', error);
  }
}

async function jobBackup() {
  try {
    const record = await createBackup({ trigger: 'CRON', note: '每日自动备份' });
    log(`备份完成：${record.filename}（${(record.sizeBytes / 1024).toFixed(0)} KB）`);
  } catch (error) {
    console.error('[worker] 自动备份失败：', error);
  }
}

async function main() {
  log('Global Vertical worker 启动');
  try {
    const settings = await getSettings();
    const [hour, minute] = (settings.dailyDigestTime || '09:00').split(':').map((value) => Number(value));
    if (settings.digestEnabled && Number.isFinite(hour) && Number.isFinite(minute)) {
      cron.schedule(`${minute} ${hour} * * *`, jobDigest, { timezone: TIMEZONE });
      log(`每日提醒汇总已排程：${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} (${TIMEZONE})`);
    } else {
      log('每日提醒汇总在设置中已关闭，仅保留 HTTP cron 触发');
    }
  } catch (error) {
    console.error('[worker] 读取提醒设置失败，使用默认 09:00：', error);
    cron.schedule('0 9 * * *', jobDigest, { timezone: TIMEZONE });
  }

  cron.schedule(process.env.FOLLOWUP_CRON || '0 8 * * *', jobGenerateTasks, { timezone: TIMEZONE });
  cron.schedule(process.env.BACKUP_CRON || '30 2 * * *', jobBackup, { timezone: TIMEZONE });
  log(`排程：任务生成 ${process.env.FOLLOWUP_CRON || '0 8 * * *'}｜备份 ${process.env.BACKUP_CRON || '30 2 * * *'}`);

  // Catch-up on boot so a laptop that was asleep all day still gets its tasks.
  await jobGenerateTasks();

  const shutdown = async (signal: string) => {
    log(`收到 ${signal}，正在关闭…`);
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch(async (error) => {
  console.error('[worker] 启动失败：', error);
  await prisma.$disconnect();
  process.exit(1);
});
