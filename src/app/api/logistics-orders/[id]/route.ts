import { api, getIp, getUserAgent, parseBody } from '@/lib/http';
import { logisticsUpdateSchema } from '@/lib/validators';
import { deleteLogisticsOrder, getLogisticsOrder, updateLogisticsOrder } from '@/lib/services/logistics';

export const dynamic = 'force-dynamic';

export const GET = api(async ({ params }) => getLogisticsOrder(params.id), { permission: 'logistics.read' });

export const PATCH = api(
  async ({ req, params, user }) => {
    const input = await parseBody(req, logisticsUpdateSchema);
    return updateLogisticsOrder(params.id, input, user, { ip: getIp(req), userAgent: getUserAgent(req) });
  },
  { permission: 'logistics.write' }
);

export const DELETE = api(
  async ({ req, params, user }) =>
    deleteLogisticsOrder(params.id, user, { ip: getIp(req), userAgent: getUserAgent(req) }),
  { permission: 'logistics.write' }
);
