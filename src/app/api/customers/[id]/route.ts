import { api, getIp, getUserAgent, parseBody } from '@/lib/http';
import { customerUpdateSchema } from '@/lib/validators';
import { deleteCustomer, getCustomerDetail, updateCustomer } from '@/lib/services/customers';

export const dynamic = 'force-dynamic';

export const GET = api(async ({ params }) => getCustomerDetail(params.id), { permission: 'customer.read' });

export const PATCH = api(
  async ({ req, params, user }) => {
    const input = await parseBody(req, customerUpdateSchema);
    return updateCustomer(params.id, input, user, { ip: getIp(req), userAgent: getUserAgent(req) });
  },
  { permission: 'customer.write' }
);

export const DELETE = api(
  async ({ req, params, user }) => deleteCustomer(params.id, user, { ip: getIp(req), userAgent: getUserAgent(req) }),
  { permission: 'customer.delete' }
);
