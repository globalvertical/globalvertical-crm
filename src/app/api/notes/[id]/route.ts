import { api, getIp, getUserAgent, parseBody } from '@/lib/http';
import { noteUpdateSchema } from '@/lib/validators';
import { deleteNote, updateNote } from '@/lib/services/notes';

export const dynamic = 'force-dynamic';

export const PATCH = api(
  async ({ req, params, user }) => {
    const input = await parseBody(req, noteUpdateSchema);
    return updateNote(params.id, input, user, { ip: getIp(req), userAgent: getUserAgent(req) });
  },
  { permission: 'note.write' }
);

export const DELETE = api(
  async ({ req, params, user }) => deleteNote(params.id, user, { ip: getIp(req), userAgent: getUserAgent(req) }),
  { permission: 'note.write' }
);
