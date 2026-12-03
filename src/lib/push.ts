import webpush from 'web-push';
import { prisma } from './prisma';
import { reminderStats } from './followup';
import { digestDedupeKey, getSettings } from './settings';
import { dateKey } from './utils';

let configured = false;

export function isPushConfigured(): boolean {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

export function configureWebPush(): boolean {
  if (configured) return true;
  if (!isPushConfigured()) return false;
  try {
    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT || 'mailto:ops@globalvertical.example',
      process.env.VAPID_PUBLIC_KEY as string,
      process.env.VAPID_PRIVATE_KEY as string
    );
    configured = true;
    return true;
  } catch (error) {
    console.warn('[push] VAPID 配置无效：', (error as Error).message);
    return false;
  }
}

export function publicVapidKey(): string {
  return process.env.VAPID_PUBLIC_KEY || '';
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
  data?: Record<string, unknown>;
}

export async function saveSubscription(
  userId: string,
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
  userAgent = ''
) {
  return prisma.webPushSubscription.upsert({
    where: { endpoint: subscription.endpoint },
    update: {
      userId,
      p256dh: subscription.keys.p256dh,
      auth: subscription.keys.auth,
      userAgent: userAgent.slice(0, 300)
    },
    create: {
      userId,
      endpoint: subscription.endpoint,
      p256dh: subscription.keys.p256dh,
      auth: subscription.keys.auth,
      userAgent: userAgent.slice(0, 300)
    }
  });
}

export async function removeSubscription(endpoint: string): Promise<number> {
  const result = await prisma.webPushSubscription.deleteMany({ where: { endpoint } });
  return result.count;
}

async function deliver(subscriptions: Array<{ id: string; endpoint: string; p256dh: string; auth: string }>, payload: PushPayload) {
  if (!configureWebPush()) return { sent: 0, failed: 0, skipped: subscriptions.length };
  let sent = 0;
  let failed = 0;
  const gone: string[] = [];
  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify(payload)
        );
        sent += 1;
      } catch (error) {
        failed += 1;
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) gone.push(sub.id);
      }
    })
  );
  if (gone.length) await prisma.webPushSubscription.deleteMany({ where: { id: { in: gone } } });
  return { sent, failed, skipped: 0 };
}

export async function sendToUser(userId: string, payload: PushPayload) {
  const subscriptions = await prisma.webPushSubscription.findMany({ where: { userId } });
  return deliver(subscriptions, payload);
}

export async function broadcast(payload: PushPayload) {
  const subscriptions = await prisma.webPushSubscription.findMany();
  return deliver(subscriptions, payload);
}

async function postWebhook(url: string, body: unknown): Promise<boolean> {
  if (!url) return false;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000)
    });
    return response.ok;
  } catch (error) {
    console.warn('[webhook] 发送失败：', (error as Error).message);
    return false;
  }
}

export async function sendWebhookNotifications(message: string): Promise<{ wecom: boolean; dingtalk: boolean; email: boolean }> {
  const settings = await getSettings();
  if (!settings.webhookEnabled) return { wecom: false, dingtalk: false, email: false };
  const [wecom, dingtalk, email] = await Promise.all([
    postWebhook(settings.wecomWebhook, { msgtype: 'text', text: { content: message } }),
    postWebhook(settings.dingtalkWebhook, { msgtype: 'text', text: { content: message } }),
    postWebhook(settings.emailWebhook, {
      subject: 'Global Vertical 今日跟进提醒',
      text: message,
      to: settings.companyContact
    })
  ]);
  return { wecom, dingtalk, email };
}

export interface DigestResult {
  message: string;
  created: number;
  pushSent: number;
  pushFailed: number;
  webhooks: { wecom: boolean; dingtalk: boolean; email: boolean };
  alreadySent: boolean;
  stats: Awaited<ReturnType<typeof reminderStats>>;
}

/**
 * Daily digest: counts today's due / overdue customers, stores an in-app
 * notification for every active user (deduped per day), pushes to subscribed
 * browsers and fans out to the configured webhook fallbacks.
 */
export async function sendDailyDigest(options: { force?: boolean; now?: Date } = {}): Promise<DigestResult> {
  const now = options.now ?? new Date();
  const stats = await reminderStats(now);
  const message = `今日需跟进客户 ${stats.dueToday} 个，逾期客户 ${stats.overdue} 个`;
  const key = digestDedupeKey(now);

  const existing = await prisma.notification.findFirst({ where: { dedupeKey: key } });
  if (existing && !options.force) {
    return {
      message,
      created: 0,
      pushSent: 0,
      pushFailed: 0,
      webhooks: { wecom: false, dingtalk: false, email: false },
      alreadySent: true,
      stats
    };
  }

  const users = await prisma.user.findMany({ where: { isActive: true }, select: { id: true } });
  let created = 0;
  for (const user of users) {
    const userKey = `${key}:${user.id}`;
    try {
      await prisma.notification.create({
        data: {
          userId: user.id,
          type: 'FOLLOWUP',
          title: '今日跟进提醒',
          body: `${message}（${dateKey(now)}）`,
          dedupeKey: userKey,
          payload: JSON.stringify({ dueToday: stats.dueToday, overdue: stats.overdue, url: '/reminders' })
        }
      });
      created += 1;
    } catch (error) {
      if ((error as { code?: string }).code !== 'P2002') throw error;
    }
  }

  const push = await broadcast({
    title: 'Global Vertical 跟进提醒',
    body: message,
    url: '/reminders',
    tag: key,
    icon: '/icons/icon-192.png'
  });

  const webhooks = await sendWebhookNotifications(`${message}（${dateKey(now)}）`);

  return { message, created, pushSent: push.sent, pushFailed: push.failed, webhooks, alreadySent: false, stats };
}
