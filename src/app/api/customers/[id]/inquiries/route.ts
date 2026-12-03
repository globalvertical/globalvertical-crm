import { prisma } from '@/lib/prisma';
import { api, getIp, getUserAgent, parseBody } from '@/lib/http';
import { inquiryCreateSchema } from '@/lib/validators';
import { createInquiry } from '@/lib/services/purchasing';

export const dynamic = 'force-dynamic';

export const GET = api(async ({ params }) => {
  const items = await prisma.inquiry.findMany({
    where: { customerId: params.id, deletedAt: null },
    include: {
      owner: { select: { id: true, name: true } },
      order: { select: { id: true, orderNo: true, status: true } }
    },
    orderBy: { inquiryAt: 'desc' }
  });
  return { items };
}, { permission: 'inquiry.read' });

export const POST = api(
  async ({ req, params, user }) => {
    const input = await parseBody(req, inquiryCreateSchema);
    return createInquiry(params.id, input, user, { ip: getIp(req), userAgent: getUserAgent(req) });
  },
  { permission: 'inquiry.write' }
);
