import { cookies } from 'next/headers';
import { api, parseBody } from '@/lib/http';
import { z } from 'zod';
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, normalizeLocale } from '@/i18n/config';

export const dynamic = 'force-dynamic';

const schema = z.object({ locale: z.enum(['zh', 'en']) });

/** Persists the UI language so server-rendered pages and PDF exports match. */
export const POST = api(
  async ({ req }) => {
    const input = await parseBody(req, schema);
    const locale = normalizeLocale(input.locale);
    cookies().set({
      name: LOCALE_COOKIE,
      value: locale,
      path: '/',
      maxAge: LOCALE_COOKIE_MAX_AGE,
      sameSite: 'lax',
      httpOnly: false
    });
    return { locale };
  },
  { public: true }
);
