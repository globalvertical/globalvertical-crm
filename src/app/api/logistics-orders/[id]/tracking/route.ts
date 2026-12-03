import { prisma } from '@/lib/prisma';
import { api, getIp, getUserAgent, parseBody } from '@/lib/http';
import { trackingCreateSchema } from '@/lib/validators';
import { createTrackingEvent } from '@/lib/services/logistics';

export const dynamic = 'force-dynamic';

export const GET = api(async ({ params }) => {
  const items = await prisma.trackingEvent.findMany({
    where: { logisticsOrderId: params.id, deletedAt: null },
    include: { shipment: { select: { id: true, shipmentNo: true } } },
    orderBy: { eventAt: 'desc' }
  });
  return { items };
}, { permission: 'logistics.read' });

export const POST = api(
  async ({ req, params, user }) => {
    const input = await parseBody(req, trackingCreateSchema);
    return createTrackingEvent(params.id, input, user, { ip: getIp(req), userAgent: getUserAgent(req) });
  },
  { permission: 'tracking.write' }
);
