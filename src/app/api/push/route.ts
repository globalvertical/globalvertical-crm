import { prisma } from '@/lib/prisma';
import { api, getIp, getUserAgent, parseBody } from '@/lib/http';
import { pushSubscribeSchema, pushUnsubscribeSchema } from '@/lib/validators';
import { isPushConfigured, publicVapidKey, removeSubscription, saveSubscription, sendToUser } from '@/lib/push';
import { recordAudit } from '@/lib/audit';

export const dynamic = 'force-dynamic';

export const GET = api(
  async ({ user }) => {
    const subscriptions = await prisma.webPushSubscription.count({ where: { userId: user.id } });
    return { publicKey: publicVapidKey(), configured: isPushConfigured(), subscriptions };
  },
  { permission: 'push.subscribe' }
);

export const POST = api(
  async ({ req, user }) => {
    const input = await parseBody(req, pushSubscribeSchema);
    const sub = await saveSubscription(user.id, input, getUserAgent(req));
    await recordAudit(prisma, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: 'CREATE',
      entityType: 'PUSH_SUBSCRIPTION',
      entityId: sub.id,
      summary: '订阅浏览器桌面通知',
      ip: getIp(req),
      userAgent: getUserAgent(req),
      snapshot: false
    });
    return { id: sub.id };
  },
  { permission: 'push.subscribe' }
);

export const DELETE = api(
  async ({ req }) => {
    const input = await parseBody(req, pushUnsubscribeSchema);
    const count = await removeSubscription(input.endpoint);
    return { removed: count };
  },
  { permission: 'push.subscribe' }
);

/** Send a test push to the current user (used from Settings). */
export const PUT = api(
  async ({ user }) => {
    const result = await sendToUser(user.id, {
      title: 'Global Vertical 测试通知',
      body: '桌面通知已成功开启，跟进提醒会在这里出现。',
      url: '/reminders',
      tag: 'test'
    });
    return result;
  },
  { permission: 'push.subscribe' }
);
