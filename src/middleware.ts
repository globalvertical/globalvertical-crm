import { NextResponse, type NextRequest } from 'next/server';
import { jwtVerify } from 'jose';

const PROTECTED_PREFIXES = ['/dashboard', '/customers', '/orders', '/reminders', '/stats', '/settings'];

const COOKIE_NAME = process.env.AUTH_COOKIE_NAME || 'gv_session';

function secret(): Uint8Array {
  return new TextEncoder().encode(process.env.AUTH_SECRET || 'global-vertical-dev-secret-change-me');
}

/**
 * Edge guard: cheap JWT verification before rendering any protected page.
 * Server components re-check with the database, so a stale cookie can never
 * grant data access.
 */
export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

  const token = request.cookies.get(COOKIE_NAME)?.value;
  let authenticated = false;
  if (token) {
    try {
      const { payload } = await jwtVerify(token, secret());
      authenticated = Boolean(payload.sub);
    } catch {
      authenticated = false;
    }
  }

  if (isProtected && !authenticated) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }

  if ((pathname === '/login' || pathname === '/register') && authenticated) {
    const url = request.nextUrl.clone();
    url.pathname = '/dashboard';
    url.search = '';
    return NextResponse.redirect(url);
  }

  const response = NextResponse.next();
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('X-Frame-Options', 'SAMEORIGIN');
  return response;
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|icons|brand|fonts|manifest.webmanifest|sw.js|favicon.ico).*)']
};
