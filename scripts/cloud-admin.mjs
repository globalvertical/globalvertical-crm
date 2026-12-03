/**
 * Ensures the cloud administrator can sign in with the credentials requested
 * for this deployment, without wiping existing customer data.
 */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const email = (process.env.SEED_ADMIN_EMAIL || 'admin@globalvertical.local').toLowerCase();
const password = process.env.ADMIN_LOGIN_PASSWORD || 'GLOBALVERTICALraymond145';

const role = await prisma.role.upsert({
  where: { key: 'ADMIN' },
  update: {},
  create: { key: 'ADMIN', name: '管理员', description: '管理全部客户、订单、用户、备份与系统设置', isSystem: true }
});

const passwordHash = await bcrypt.hash(password, 10);
const user = await prisma.user.upsert({
  where: { email },
  update: { name: 'GlobalVertical', passwordHash, roleId: role.id, isActive: true },
  create: {
    email,
    name: 'GlobalVertical',
    passwordHash,
    roleId: role.id,
    jobTitle: 'Operations Director'
  }
});

console.log(`[cloud-admin] ready: ${user.name} (${user.email})`);
await prisma.$disconnect();
