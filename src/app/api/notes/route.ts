import { api, getIp, getUserAgent, parseBody } from '@/lib/http';
import { noteCreateSchema } from '@/lib/validators';
import { createNote, listNotes } from '@/lib/services/notes';

export const dynamic = 'force-dynamic';

export const GET = api(async ({ req, user }) => {
  const customerId = req.nextUrl.searchParams.get('customerId') ?? '';
  if (!customerId) return { items: [] };
  return { items: await listNotes(customerId, user.id) };
}, { permission: 'note.read' });

export const POST = api(
  async ({ req, user }) => {
    const input = await parseBody(req, noteCreateSchema);
    return createNote(input, user, { ip: getIp(req), userAgent: getUserAgent(req) });
  },
  { permission: 'note.write' }
);
