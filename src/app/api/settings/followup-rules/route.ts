import { prisma } from '@/lib/prisma';
import { api, getIp, getUserAgent, parseBody } from '@/lib/http';
import { followUpRuleSchema } from '@/lib/validators';
import { recordAudit } from '@/lib/audit';
import { ensureDefaultRules } from '@/lib/followup';

export const dynamic = 'force-dynamic';

export const GET = api(async () => {
  await ensureDefaultRules();
  const items = await prisma.followUpRule.findMany({ orderBy: { day: 'asc' } });
  return { items };
}, { permission: 'settings.read' });

/**
 * Replaces the Ebbinghaus rhythm. Existing tasks keep their history; only the
 * future generation uses the new days.
 */
export const PUT = api(
  async ({ req, user }) => {
    const input = await parseBody(req, followUpRuleSchema);
    const before = await prisma.followUpRule.findMany({ orderBy: { day: 'asc' } });
    const keepDays = input.rules.map((rule) => rule.day);

    const after = await prisma.$transaction(async (tx) => {
      await tx.followUpRule.deleteMany({ where: { day: { notIn: keepDays } } });
      for (const [index, rule] of input.rules.entries()) {
        await tx.followUpRule.upsert({
          where: { day: rule.day },
          update: {
            label: rule.label,
            template: rule.template ?? '',
            isActive: rule.isActive ?? true,
            sortOrder: index
          },
          create: {
            day: rule.day,
            label: rule.label,
            template: rule.template ?? '',
            isActive: rule.isActive ?? true,
            sortOrder: index
          }
        });
      }
      await recordAudit(tx, {
        userId: user.id,
        actorName: user.name,
        actorRole: user.roleName,
        action: 'UPDATE',
        entityType: 'SETTING',
        entityId: 'followup.rules',
        summary: `更新跟进节奏：第 ${keepDays.join('、')} 天`,
        before,
        after: input.rules,
        ip: getIp(req),
        userAgent: getUserAgent(req),
        snapshot: false
      });
      return tx.followUpRule.findMany({ orderBy: { day: 'asc' } });
    });

    return { items: after };
  },
  { permission: 'settings.write' }
);
