import { NextRequest, NextResponse } from 'next/server';
import { ZodError, z, type ZodSchema } from 'zod';
import { Prisma } from '@prisma/client';
import { ApiError, forbidden, unauthorized } from './errors';
import { requirePermission, requireUser, type SessionUser } from './auth';
import type { Permission } from './permissions';

export interface RouteContext {
  req: NextRequest;
  params: Record<string, string>;
  user: SessionUser;
}

export interface PublicRouteContext {
  req: NextRequest;
  params: Record<string, string>;
}

type NextRouteContext = { params?: Record<string, string> } | undefined;

interface ApiOptions {
  permission?: Permission | Permission[];
  /** No session required (login / register / cron / health / files). */
  public?: boolean;
  /** Allow an anonymous caller but still pass a user when present. */
  optionalAuth?: boolean;
}

function jsonError(status: number, code: string, message: string, details?: unknown) {
  return NextResponse.json({ ok: false, error: { code, message, details } }, { status });
}

export function getIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0]!.trim();
  return req.headers.get('x-real-ip') ?? '';
}

export function getUserAgent(req: NextRequest): string {
  return (req.headers.get('user-agent') ?? '').slice(0, 400);
}

/**
 * Wraps a route handler with authentication, permission checks, zod error
 * mapping and uniform JSON envelopes. Handlers return a plain object (wrapped
 * in `{ ok: true, data }`) or a full `Response` for streams / files.
 */
export function api(handler: (ctx: RouteContext) => Promise<unknown>, options: ApiOptions = {}) {
  return async (req: NextRequest, nextCtx?: NextRouteContext): Promise<Response> => {
    try {
      let user: SessionUser;
      if (options.public) {
        user = ({ id: 'anonymous', email: '', name: '访客', role: 'VIEWER', roleName: '访客', jobTitle: '', permissions: [] } as unknown) as SessionUser;
      } else if (options.optionalAuth) {
        try {
          user = await requireUser();
        } catch {
          user = ({ id: 'anonymous', email: '', name: '访客', role: 'VIEWER', roleName: '访客', jobTitle: '', permissions: [] } as unknown) as SessionUser;
        }
      } else if (options.permission) {
        user = await requirePermission(options.permission);
      } else {
        user = await requireUser();
      }

      const result = await handler({
        req,
        params: nextCtx?.params ?? {},
        user
      });

      if (result instanceof Response) return result;
      return NextResponse.json({ ok: true, data: result ?? null });
    } catch (error) {
      if (error instanceof ApiError) {
        return jsonError(error.status, error.code, error.message, error.details);
      }
      if (error instanceof ZodError) {
        return jsonError(422, 'VALIDATION_ERROR', '提交的数据不合法', error.issues);
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          return jsonError(409, 'DUPLICATE', '编号或唯一字段已存在，请重试');
        }
        if (error.code === 'P2025') {
          return jsonError(404, 'NOT_FOUND', '记录不存在或已被删除');
        }
      }
      console.error('[api] unhandled error:', error);
      const message = process.env.NODE_ENV === 'production' ? '服务器内部错误' : String((error as Error)?.message ?? error);
      return jsonError(500, 'INTERNAL_ERROR', message);
    }
  };
}

/** Public endpoint wrapper (no session). */
export function publicApi(handler: (ctx: PublicRouteContext) => Promise<unknown>) {
  return api(({ req, params }) => handler({ req, params }), { public: true });
}

export async function parseBody<S extends ZodSchema>(req: NextRequest, schema: S): Promise<z.output<S>> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new ApiError(400, 'BAD_REQUEST', '请求体必须是合法 JSON');
  }
  return schema.parse(raw) as z.output<S>;
}

export function parseQuery<S extends ZodSchema>(req: NextRequest, schema: S): z.output<S> {
  const entries: Record<string, string> = {};
  req.nextUrl.searchParams.forEach((value, key) => {
    entries[key] = value;
  });
  return schema.parse(entries) as z.output<S>;
}

export async function assertPermission(user: SessionUser, permission: Permission): Promise<void> {
  if (!user.permissions.includes(permission)) throw forbidden();
}

export function requireSessionUser(user: SessionUser): SessionUser {
  if (!user || !user.id || user.id === 'anonymous') throw unauthorized();
  return user;
}

/** Simple in-memory lock to stop double-click duplicate work (PDF, backup). */
const locks = new Map<string, number>();

export function acquireLock(key: string, ttlMs = 60_000): boolean {
  const now = Date.now();
  const current = locks.get(key);
  if (current && current > now) return false;
  locks.set(key, now + ttlMs);
  return true;
}

export function releaseLock(key: string): void {
  locks.delete(key);
}

export function noStore(response: Response): Response {
  response.headers.set('Cache-Control', 'no-store, max-age=0');
  return response;
}
