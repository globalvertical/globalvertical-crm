import { PrismaClient } from '@prisma/client';

/**
 * Prisma is instantiated once and cached on `globalThis` so that Next.js
 * hot-reload in development does not exhaust the database connection pool.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error']
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

export type Db = PrismaClient;
