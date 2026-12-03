import { api, getIp, getUserAgent } from '@/lib/http';
import { restoreVersion } from '@/lib/versions';
import { publishEvent } from '@/lib/events';

export const dynamic = 'force-dynamic';

export const POST = api(
  async ({ req, params, user }) => {
    const result = await restoreVersion(params.id, user, { ip: getIp(req), userAgent: getUserAgent(req) });
    publishEvent({
      type: 'version.restored',
      actor: user.name,
      customerId: result.customerId,
      entityType: result.entityType,
      entityId: result.entityId,
      payload: { version: result.restoredFromVersion }
    });
    return result;
  },
  { permission: 'version.restore' }
);
