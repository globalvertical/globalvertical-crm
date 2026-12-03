import { prisma } from '@/lib/prisma';
import { api, getIp, getUserAgent, parseBody } from '@/lib/http';
import { logisticsCreateSchema } from '@/lib/validators';
import { createLogisticsOrder } from '@/lib/services/logistics';

export const dynamic = 'force-dynamic';

export const GET = api(async ({ params }) => {
  const items = await prisma.logisticsOrder.findMany({
    where: { customerId: params.id, deletedAt: null },
    include: {
      owner: { select: { id: true, name: true } },
      order: {
        select: {
          id: true,
          orderNo: true,
          status: true,
          purchaseOrder: { select: { id: true, poNo: true, status: true, amount: true, currency: true, supplier: true } }
        }
      },
      shipments: true,
      trackingEvents: { where: { deletedAt: null }, orderBy: { eventAt: 'desc' } },
      items: { where: { deletedAt: null }, include: { imageAttachment: true } }
    },
    orderBy: { createdAt: 'desc' }
  });
  return { items };
}, { permission: 'logistics.read' });

export const POST = api(
  async ({ req, params, user }) => {
    const input = await parseBody(req, logisticsCreateSchema);
    return createLogisticsOrder(params.id, input, user, { ip: getIp(req), userAgent: getUserAgent(req) });
  },
  { permission: 'logistics.write' }
);
