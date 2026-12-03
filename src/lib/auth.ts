import { cookies } from 'next/headers';
import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { prisma } from './prisma';
import { permissionsForRole, type Permission } from './permissions';
import { forbidden, unauthorized } from './errors';
import type { RoleKey } from './types';

const COOKIE_NAME = process.env.AUTH_COOKIE_NAME || 'gv_session';
const SESSION_TTL_HOURS = Number(process.env.SESSION_TTL_HOURS || 168);

function secretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET || 'global-vertical-dev-secret-change-me';
  return new TextEncoder().encode(secret);
}

export interface SessionPayload {
  sub: string;
  email: string;
  name: string;
  role: string;
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: RoleKey;
  roleName: string;
  jobTitle: string;
  permissions: Permission[];
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  try {
    return await bcrypt.compare(plain, hash);
  } catch {
    return false;
  }
}

export async function createSessionToken(user: {
  id: string;
  email: string;
  name: string;
  roleKey: string;
}): Promise<string> {
  return new SignJWT({ email: user.email, name: user.name, role: user.roleKey })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_HOURS}h`)
    .sign(secretKey());
}

export async function readSessionToken(token: string | undefined | null): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey());
    if (!payload.sub) return null;
    return {
      sub: String(payload.sub),
      email: String(payload.email ?? ''),
      name: String(payload.name ?? ''),
      role: String(payload.role ?? 'VIEWER')
    };
  } catch {
    return null;
  }
}

export async function setSessionCookie(token: string): Promise<void> {
  // HTTPS deployments: keep the default (secure in production).
  // Plain-HTTP intranet demos can set COOKIE_SECURE=false explicitly.
  const secure =
    process.env.COOKIE_SECURE !== undefined
      ? process.env.COOKIE_SECURE === 'true'
      : process.env.NODE_ENV === 'production';
  cookies().set({
    name: COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: SESSION_TTL_HOURS * 3600
  });
}

export function clearSessionCookie(): void {
  cookies().set({ name: COOKIE_NAME, value: '', path: '/', maxAge: 0 });
}

export function getSessionCookieName(): string {
  return COOKIE_NAME;
}

/**
 * Loads the current user from the signed cookie. Returns null for anonymous
 * visitors; a deleted/deactivated account is treated as logged out.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const token = cookies().get(COOKIE_NAME)?.value;
  const payload = await readSessionToken(token);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    include: { role: true }
  });
  if (!user || !user.isActive) return null;

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role.key as RoleKey,
    roleName: user.role.name,
    jobTitle: user.jobTitle,
    permissions: permissionsForRole(user.role.key, user.role.permissions)
  };
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw unauthorized();
  return user;
}

export async function requirePermission(permission: Permission | Permission[]): Promise<SessionUser> {
  const user = await requireUser();
  const list = Array.isArray(permission) ? permission : [permission];
  const allowed = list.some((p) => user.permissions.includes(p));
  if (!allowed) throw forbidden();
  return user;
}

export const SESSION_COOKIE = COOKIE_NAME;
