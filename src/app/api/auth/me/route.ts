import { prisma } from '@/lib/prisma';
import { api } from '@/lib/http';
import { publicVapidKey } from '@/lib/push';
import { getSettings } from '@/lib/settings';
import { reminderStats } from '@/lib/followup';

export const dynamic = 'force-dynamic';

/** Session bootstrap for the app shell: user, permissions, unread count, digest. */
export const GET = api(
  async ({ user }) => {
    const [unread, settings, stats, dbUser] = await Promise.all([
      prisma.notification.count({ where: { userId: user.id, isRead: false } }),
      getSettings(),
      reminderStats(),
      prisma.user.findUnique({
        where: { id: user.id },
        select: { lastLoginAt: true, createdAt: true, phone: true, jobTitle: true, role: { select: { key: true, name: true } } }
      })
    ]);

    return {
      user: {
        ...user,
        lastLoginAt: dbUser?.lastLoginAt ?? null,
        createdAt: dbUser?.createdAt ?? null,
        phone: dbUser?.phone ?? '',
        jobTitle: dbUser?.jobTitle ?? ''
      },
      unreadNotifications: unread,
      reminders: stats,
      settings: {
        companyName: settings.companyName,
        companyContact: settings.companyContact,
        digestEnabled: settings.digestEnabled,
        dailyDigestTime: settings.dailyDigestTime,
        overdueHighlightDays: settings.overdueHighlightDays
      },
      push: { publicKey: publicVapidKey(), configured: Boolean(publicVapidKey()) }
    };
  }
);
