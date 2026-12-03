import { api, getIp, getUserAgent, parseBody } from '@/lib/http';
import { inquiryUpdateSchema } from '@/lib/validators';
import { deleteInquiry, updateInquiry } from '@/lib/services/purchasing';

export const dynamic = 'force-dynamic';

export const PATCH = api(
  async ({ req, params, user }) => {
    const input = await parseBody(req, inquiryUpdateSchema);
    return updateInquiry(params.id, input, user, { ip: getIp(req), userAgent: getUserAgent(req) });
  },
  { permission: 'inquiry.write' }
);

export const DELETE = api(
  async ({ req, params, user }) => deleteInquiry(params.id, user, { ip: getIp(req), userAgent: getUserAgent(req) }),
  { permission: 'inquiry.write' }
);
