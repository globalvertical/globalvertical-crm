import { prisma } from '@/lib/prisma';
import { api } from '@/lib/http';

export const dynamic = 'force-dynamic';

export const GET = api(async ({ user }) => {
  const [items, unread] = await Promise.all([
    prisma.notification.findMany({
      where: { OR: [{ userId: user.id }, { userId: null }] },
      orderBy: { createdAt: 'desc' },
      take: 30
    }),
    prisma.notification.count({ where: { userId: user.id, isRead: false } })
  ]);
  return { items, unread };
});

export const PATCH = api(async ({ req, user }) => {
  let id = '';
  try {
    const body = (await req.json()) as { id?: string };
    id = body.id ?? '';
  } catch {
    id = '';
  }
  if (id) {
    await prisma.notification.updateMany({ where: { id, userId: user.id }, data: { isRead: true } });
  } else {
    await prisma.notification.updateMany({ where: { userId: user.id, isRead: false }, data: { isRead: true } });
  }
  const unread = await prisma.notification.count({ where: { userId: user.id, isRead: false } });
  return { unread };
});
