import { prisma } from '@/lib/prisma';
import { hashPassword } from '@/lib/auth';
import { api, getIp, getUserAgent, parseBody } from '@/lib/http';
import { userUpdateSchema } from '@/lib/validators';
import { badRequest, notFound } from '@/lib/errors';
import { recordAudit } from '@/lib/audit';
import { ROLE_DESCRIPTIONS, ROLE_LABELS, type RoleKey } from '@/lib/types';

export const dynamic = 'force-dynamic';

export const PATCH = api(
  async ({ req, params, user }) => {
    const input = await parseBody(req, userUpdateSchema);
    const before = await prisma.user.findUnique({ where: { id: params.id }, include: { role: true } });
    if (!before) throw notFound('用户不存在');

    if ((params.id === user.id || before.role.key === 'ADMIN') && input.isActive === false) {
      if (params.id === user.id) throw badRequest('不能停用当前登录的账号');
      const admins = await prisma.user.count({ where: { role: { key: 'ADMIN' }, isActive: true } });
      if (admins <= 1) throw badRequest('必须保留至少一个启用中的管理员');
    }

    const data: Record<string, unknown> = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.phone !== undefined) data.phone = input.phone;
    if (input.jobTitle !== undefined) data.jobTitle = input.jobTitle;
    if (input.isActive !== undefined) data.isActive = input.isActive;
    if (input.password) data.passwordHash = await hashPassword(input.password);
    if (input.role) {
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
      data.roleId = role.id;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const after = await tx.user.update({ where: { id: params.id }, data, include: { role: true } });
      await recordAudit(tx, {
        userId: user.id,
        actorName: user.name,
        actorRole: user.roleName,
        action: 'UPDATE',
        entityType: 'USER',
        entityId: after.id,
        summary: `编辑用户 ${after.name}（${after.role.name}${after.isActive ? '' : ' · 已停用'}）`,
        before: { id: before.id, name: before.name, email: before.email, role: before.role.key, isActive: before.isActive },
        after: { id: after.id, name: after.name, email: after.email, role: after.role.key, isActive: after.isActive },
        ip: getIp(req),
        userAgent: getUserAgent(req),
        snapshot: false
      });
      return after;
    });

    return { id: updated.id, name: updated.name, role: updated.role.key, isActive: updated.isActive };
  },
  { permission: 'user.manage' }
);

export const DELETE = api(
  async ({ req, params, user }) => {
    if (params.id === user.id) throw badRequest('不能删除当前登录的账号');
    const before = await prisma.user.findUnique({ where: { id: params.id }, include: { role: true } });
    if (!before) throw notFound('用户不存在');
    if (before.role.key === 'ADMIN') {
      const admins = await prisma.user.count({ where: { role: { key: 'ADMIN' }, isActive: true } });
      if (admins <= 1) throw badRequest('必须保留至少一个管理员');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const after = await tx.user.update({ where: { id: params.id }, data: { isActive: false } });
      await recordAudit(tx, {
        userId: user.id,
        actorName: user.name,
        actorRole: user.roleName,
        action: 'DELETE',
        entityType: 'USER',
        entityId: after.id,
        summary: `停用用户 ${after.name}（保留历史记录）`,
        before: { id: before.id, name: before.name, isActive: before.isActive },
        after: { id: after.id, name: after.name, isActive: after.isActive },
        ip: getIp(req),
        userAgent: getUserAgent(req),
        snapshot: false
      });
      return after;
    });

    return { id: updated.id, isActive: updated.isActive };
  },
  { permission: 'user.manage' }
);
