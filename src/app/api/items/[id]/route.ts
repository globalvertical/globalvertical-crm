import { api, getIp, getUserAgent, parseBody } from '@/lib/http';
import { orderItemUpdateSchema } from '@/lib/validators';
import { deleteOrderItem, updateOrderItem } from '@/lib/services/orders';

export const dynamic = 'force-dynamic';

export const PATCH = api(
  async ({ req, params, user }) => {
    const input = await parseBody(req, orderItemUpdateSchema);
    return updateOrderItem(params.id, input, user, { ip: getIp(req), userAgent: getUserAgent(req) });
  },
  { permission: 'order.write' }
);

export const DELETE = api(
  async ({ req, params, user }) => deleteOrderItem(params.id, user, { ip: getIp(req), userAgent: getUserAgent(req) }),
  { permission: 'order.write' }
);
