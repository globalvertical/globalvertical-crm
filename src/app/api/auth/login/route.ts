import { prisma } from '@/lib/prisma';
import { createSessionToken, setSessionCookie, verifyPassword } from '@/lib/auth';
import { loginSchema } from '@/lib/validators';
import { api, getIp, getUserAgent, parseBody } from '@/lib/http';
import { unauthorized } from '@/lib/errors';
import { recordAudit } from '@/lib/audit';
import { permissionsForRole } from '@/lib/permissions';

export const dynamic = 'force-dynamic';

export const POST = api(
  async ({ req }) => {
    const input = await parseBody(req, loginSchema);
    const account = input.account.trim();
    const normalized = account.toLowerCase();

    // Accept either a login name ("GlobalVertical") or an e-mail address.
    const candidates = await prisma.user.findMany({
      where: { isActive: true },
      include: { role: true }
    });
    const user = candidates.find(
      (candidate) => candidate.email.toLowerCase() === normalized || candidate.name.toLowerCase() === normalized
    );
    if (!user) throw unauthorized('账号或密码不正确');

    const valid = await verifyPassword(input.password, user.passwordHash);
    if (!valid) throw unauthorized('账号或密码不正确');

    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await recordAudit(prisma, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.role.name,
      action: 'LOGIN',
      entityType: 'USER',
      entityId: user.id,
      summary: `${user.name} 登录系统`,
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
        roleName: user.role.name,
        permissions: permissionsForRole(user.role.key, user.role.permissions)
      }
    };
  },
  { public: true }
);
