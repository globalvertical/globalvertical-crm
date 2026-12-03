import { prisma } from '@/lib/prisma';
import { hashPassword } from '@/lib/auth';
import { api, getIp, getUserAgent, parseBody } from '@/lib/http';
import { userCreateSchema } from '@/lib/validators';
import { conflict } from '@/lib/errors';
import { recordAudit } from '@/lib/audit';
import { PERMISSION_LABELS, permissionsForRole } from '@/lib/permissions';
import { ROLE_DESCRIPTIONS, ROLE_KEYS, ROLE_LABELS, type RoleKey } from '@/lib/types';

export const dynamic = 'force-dynamic';

export const GET = api(async () => {
  const [users, roles] = await Promise.all([
    prisma.user.findMany({
      include: { role: true, _count: { select: { notedItems: true, auditLogs: true } } },
      orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }]
    }),
    prisma.role.findMany({ orderBy: { id: 'asc' } })
  ]);

  return {
    users: users.map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      jobTitle: user.jobTitle,
      isActive: user.isActive,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      role: { key: user.role.key, name: user.role.name },
      stats: { notes: user._count.notedItems, actions: user._count.auditLogs }
    })),
    roles:
      roles.length > 0
        ? roles.map((role) => ({
            key: role.key,
            name: role.name,
            description: role.description,
            permissions: permissionsForRole(role.key, role.permissions)
          }))
        : ROLE_KEYS.map((key) => ({ key, name: ROLE_LABELS[key], description: ROLE_DESCRIPTIONS[key], permissions: permissionsForRole(key) })),
    permissionLabels: PERMISSION_LABELS
  };
}, { permission: 'user.manage' });

export const POST = api(
  async ({ req, user }) => {
    const input = await parseBody(req, userCreateSchema);
    const email = input.email.toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) throw conflict('该邮箱已存在');

    const role = await prisma.role.upsert({
      where: { key: input.role },
      update: {},
      create: {
        key: input.role,
        name: ROLE_LABELS[input.role as RoleKey] ?? input.role,
        description: ROLE_DESCRIPTIONS[input.role as RoleKey] ?? '',
        isSystem: true
      }
    });

    const created = await prisma.user.create({
      data: {
        name: input.name,
        email,
        passwordHash: await hashPassword(input.password),
        roleId: role.id,
        phone: input.phone ?? '',
        jobTitle: input.jobTitle ?? '',
        isActive: true
      },
      include: { role: true }
    });

    await recordAudit(prisma, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: 'CREATE',
      entityType: 'USER',
      entityId: created.id,
      summary: `新建用户 ${created.name}（${created.role.name}）`,
      after: { id: created.id, name: created.name, email: created.email, role: created.role.key },
      ip: getIp(req),
      userAgent: getUserAgent(req),
      snapshot: false
    });

    return { id: created.id, name: created.name, email: created.email, role: created.role.key };
  },
  { permission: 'user.manage' }
);
