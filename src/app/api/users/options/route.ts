import { prisma } from '@/lib/prisma';
import { api } from '@/lib/http';

export const dynamic = 'force-dynamic';

/** Lightweight staff directory for owner pickers (any signed-in user can read). */
export const GET = api(async () => {
  const users = await prisma.user.findMany({
    where: { isActive: true },
    select: { id: true, name: true, jobTitle: true, role: { select: { key: true, name: true } } },
    orderBy: { createdAt: 'asc' }
  });
  return {
    items: users.map((user) => ({ id: user.id, name: user.name, jobTitle: user.jobTitle, roleKey: user.role.key, roleName: user.role.name }))
  };
}, { permission: 'customer.read' });
