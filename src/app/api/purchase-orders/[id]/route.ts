import { prisma } from '@/lib/prisma';
import { api, getIp, getUserAgent, parseBody } from '@/lib/http';
import { purchaseUpdateSchema } from '@/lib/validators';
import { deletePurchaseOrder, updatePurchaseOrder } from '@/lib/services/purchasing';
import { notFound } from '@/lib/errors';

export const dynamic = 'force-dynamic';

export const GET = api(async ({ params }) => {
  const order = await prisma.purchaseOrder.findFirst({
    where: { id: params.id, deletedAt: null },
    include: {
      customer: { select: { id: true, name: true, code: true } },
      owner: { select: { id: true, name: true } },
      items: { where: { deletedAt: null }, include: { imageAttachment: true } },
      order: {
        include: {
          logisticsOrders: {
            where: { deletedAt: null },
            include: { trackingEvents: { where: { deletedAt: null }, orderBy: { eventAt: 'desc' } } }
          }
        }
      }
    }
  });
  if (!order) throw notFound('采购订单不存在');
  return order;
}, { permission: 'purchase.read' });

export const PATCH = api(
  async ({ req, params, user }) => {
    const input = await parseBody(req, purchaseUpdateSchema);
    return updatePurchaseOrder(params.id, input, user, { ip: getIp(req), userAgent: getUserAgent(req) });
  },
  { permission: 'purchase.write' }
);

export const DELETE = api(
  async ({ req, params, user }) => deletePurchaseOrder(params.id, user, { ip: getIp(req), userAgent: getUserAgent(req) }),
  { permission: 'purchase.write' }
);
