import { api, getIp, getUserAgent, parseBody } from '@/lib/http';
import { noteDraftSchema } from '@/lib/validators';
import { saveDraft } from '@/lib/services/notes';

export const dynamic = 'force-dynamic';

/** Autosave endpoint — called by the notes composer every few seconds. */
export const POST = api(
  async ({ req, user }) => {
    const input = await parseBody(req, noteDraftSchema);
    return saveDraft(
      { customerId: input.customerId, scope: input.scope, orderMasterId: input.orderMasterId, content: input.content },
      user
    );
  },
  { permission: 'note.write' }
);
