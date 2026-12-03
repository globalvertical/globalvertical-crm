import { prisma } from '@/lib/prisma';
import { api, getIp, getUserAgent, parseBody } from '@/lib/http';
import { orderItemCreateSchema } from '@/lib/validators';
import { createOrderItem } from '@/lib/services/orders';

export const dynamic = 'force-dynamic';

export const GET = api(async ({ params }) => {
  const items = await prisma.orderItem.findMany({
    where: { orderMasterId: params.id, deletedAt: null },
    include: { imageAttachment: true, attachments: true },
    orderBy: { createdAt: 'asc' }
  });
  return { items };
}, { permission: 'order.read' });

export const POST = api(
  async ({ req, params, user }) => {
    const input = await parseBody(req, orderItemCreateSchema);
    return createOrderItem(params.id, input, user, { ip: getIp(req), userAgent: getUserAgent(req) });
  },
  { permission: 'order.write' }
);
