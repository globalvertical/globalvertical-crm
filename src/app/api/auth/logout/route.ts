import { clearSessionCookie } from '@/lib/auth';
import { api } from '@/lib/http';

export const dynamic = 'force-dynamic';

export const POST = api(
  async () => {
    clearSessionCookie();
    return { ok: true };
  },
  { optionalAuth: true }
);
