import { api, getIp, getUserAgent, parseBody } from '@/lib/http';
import { trackingUpdateSchema } from '@/lib/validators';
import { deleteTrackingEvent, updateTrackingEvent } from '@/lib/services/logistics';

export const dynamic = 'force-dynamic';

export const PATCH = api(
  async ({ req, params, user }) => {
    const input = await parseBody(req, trackingUpdateSchema);
    return updateTrackingEvent(params.id, input, user, { ip: getIp(req), userAgent: getUserAgent(req) });
  },
  { permission: 'tracking.write' }
);

export const DELETE = api(
  async ({ req, params, user }) => deleteTrackingEvent(params.id, user, { ip: getIp(req), userAgent: getUserAgent(req) }),
  { permission: 'tracking.write' }
);
