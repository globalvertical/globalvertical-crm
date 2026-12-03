import { prisma } from '@/lib/prisma';
import { api } from '@/lib/http';

export const dynamic = 'force-dynamic';

export const GET = api(async ({ req }) => {
  const search = req.nextUrl.searchParams;
  const customerId = search.get('customerId') ?? undefined;
  const entityType = search.get('entityType') ?? undefined;
  const take = Math.min(Number(search.get('take') ?? 80), 200);

  const items = await prisma.auditLog.findMany({
    where: { ...(customerId ? { customerId } : {}), ...(entityType ? { entityType } : {}) },
    orderBy: { createdAt: 'desc' },
    take,
    select: {
      id: true,
      actorName: true,
      actorRole: true,
      action: true,
      entityType: true,
      entityId: true,
      customerId: true,
      summary: true,
      beforeJson: true,
      afterJson: true,
      createdAt: true
    }
  });
  return { items };
}, { permission: 'audit.read' });
