import { prisma } from '@/lib/prisma';
import { api, getIp, getUserAgent, parseBody } from '@/lib/http';
import { purchaseCreateSchema } from '@/lib/validators';
import { createPurchaseOrder } from '@/lib/services/purchasing';

export const dynamic = 'force-dynamic';

export const GET = api(async ({ params }) => {
  const items = await prisma.purchaseOrder.findMany({
    where: { customerId: params.id, deletedAt: null },
    include: {
      owner: { select: { id: true, name: true } },
      order: {
        select: {
          id: true,
          orderNo: true,
          status: true,
          logisticsOrders: {
            where: { deletedAt: null },
            select: {
              id: true,
              loNo: true,
              status: true,
              mode: true,
              origin: true,
              destination: true,
              forwarder: true,
              freightCost: true,
              currency: true,
              etd: true,
              eta: true,
              trackingEvents: {
                where: { deletedAt: null },
                orderBy: { eventAt: 'desc' },
                take: 3,
                select: { id: true, status: true, location: true, description: true, eventAt: true }
              }
            }
          }
        }
      },
      items: { where: { deletedAt: null }, include: { imageAttachment: true } }
    },
    orderBy: { orderedAt: 'desc' }
  });
  return { items };
}, { permission: 'purchase.read' });

export const POST = api(
  async ({ req, params, user }) => {
    const input = await parseBody(req, purchaseCreateSchema);
    return createPurchaseOrder(params.id, input, user, { ip: getIp(req), userAgent: getUserAgent(req) });
  },
  { permission: 'purchase.write' }
);
