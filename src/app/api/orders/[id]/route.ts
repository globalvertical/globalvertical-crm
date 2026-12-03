import { api, getIp, getUserAgent, parseBody } from '@/lib/http';
import { orderUpdateSchema } from '@/lib/validators';
import { getOrderDetail, updateOrder } from '@/lib/services/orders';

export const dynamic = 'force-dynamic';

export const GET = api(async ({ params }) => getOrderDetail(params.id), { permission: 'order.read' });

export const PATCH = api(
  async ({ req, params, user }) => {
    const input = await parseBody(req, orderUpdateSchema);
    return updateOrder(params.id, input, user, { ip: getIp(req), userAgent: getUserAgent(req) });
  },
  { permission: 'order.write' }
);
