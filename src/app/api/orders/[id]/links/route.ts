import { api, getIp, getUserAgent, parseBody } from '@/lib/http';
import { linkCreateSchema } from '@/lib/validators';
import { linkOrders, unlinkOrders } from '@/lib/services/orders';
import { badRequest } from '@/lib/errors';

export const dynamic = 'force-dynamic';

export const POST = api(
  async ({ req, user }) => {
    const input = await parseBody(req, linkCreateSchema);
    return linkOrders(input, user, { ip: getIp(req), userAgent: getUserAgent(req) });
  },
  { permission: 'order.link' }
);

export const DELETE = api(
  async ({ req, user }) => {
    const linkId = req.nextUrl.searchParams.get('linkId') ?? '';
    if (!linkId) throw badRequest('缺少 linkId');
    return unlinkOrders(linkId, user, { ip: getIp(req), userAgent: getUserAgent(req) });
  },
  { permission: 'order.link' }
);
