import { api, parseBody, parseQuery } from '@/lib/http';
import { customerCreateSchema, customerQuerySchema } from '@/lib/validators';
import { createCustomer, searchCustomers, suggestCustomers } from '@/lib/services/customers';
import { getIp, getUserAgent } from '@/lib/http';

export const dynamic = 'force-dynamic';

export const GET = api(
  async ({ req }) => {
    const query = parseQuery(req, customerQuerySchema);
    if (req.nextUrl.searchParams.get('mode') === 'suggest') {
      const items = await suggestCustomers(query.q, 8);
      return { items, total: items.length };
    }
    return searchCustomers(query);
  },
  { permission: 'customer.read' }
);

export const POST = api(
  async ({ req, user }) => {
    const input = await parseBody(req, customerCreateSchema);
    return createCustomer(input, user, { ip: getIp(req), userAgent: getUserAgent(req) });
  },
  { permission: 'customer.write' }
);
