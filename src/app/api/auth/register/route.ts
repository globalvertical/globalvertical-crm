import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { createSessionToken, hashPassword, setSessionCookie } from '@/lib/auth';
import { registerSchema } from '@/lib/validators';
import { api, getIp, getUserAgent, parseBody } from '@/lib/http';
import { conflict, forbidden } from '@/lib/errors';
import { recordAudit } from '@/lib/audit';
import { permissionsForRole } from '@/lib/permissions';

export const dynamic = 'force-dynamic';

/**
 * Self-service registration. The very first account bootstraps the workspace as
 * ADMIN; afterwards new sign-ups get the read-only role until an admin upgrades
 * them in Settings → Users. The admin can disable self-registration by setting
 * REGISTRATION_OPEN=false.
 */
export const POST = api(
  async ({ req }) => {
    if (process.env.REGISTRATION_OPEN === 'false') {
      const total = await prisma.user.count();
      if (total > 0) throw forbidden('管理员已关闭自助注册，请联系管理员开通账号');
    }
    const input = await parseBody(req, registerSchema);
    const email = input.email.toLowerCase();

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) throw conflict('该邮箱已注册，请直接登录');

    const total = await prisma.user.count();
    const roleKey = total === 0 ? 'ADMIN' : input.inviteCode === process.env.ADMIN_INVITE_CODE && process.env.ADMIN_INVITE_CODE ? 'ADMIN' : 'VIEWER';
    const role = await prisma.role.upsert({
      where: { key: roleKey },
      update: {},
      create: {
        key: roleKey,
        name: roleKey === 'ADMIN' ? '管理员' : '只读访客',
        description: roleKey === 'ADMIN' ? '管理全部数据' : '只能查看',
        isSystem: true
      }
    });

    const user = await prisma.user.create({
      data: {
        name: input.name,
        email,
        passwordHash: await hashPassword(input.password),
        roleId: role.id,
        isActive: true
      },
      include: { role: true }
    });

    await recordAudit(prisma, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.role.name,
      action: 'CREATE',
      entityType: 'USER',
      entityId: user.id,
      summary: total === 0 ? '初始化管理员账号' : '新用户注册（只读访客）',
      after: { id: user.id, email: user.email, role: user.role.key },
      ip: getIp(req),
      userAgent: getUserAgent(req),
      snapshot: false
    });

    const token = await createSessionToken({
      id: user.id,
      email: user.email,
      name: user.name,
      roleKey: user.role.key
    });
    await setSessionCookie(token);

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role.key,
        permissions: permissionsForRole(user.role.key, user.role.permissions)
      },
      bootstrappedAdmin: total === 0
    };
  },
  { public: true }
);

export async function GET() {
  return NextResponse.json({ ok: false, error: { code: 'METHOD_NOT_ALLOWED', message: '请使用 POST' } }, { status: 405 });
}
