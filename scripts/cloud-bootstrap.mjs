/**
 * Cloud bootstrap: runs before `next start` on hosts with an ephemeral disk.
 *
 * - pushes the Prisma schema to the managed Postgres database (idempotent)
 * - seeds the demo dataset only when the database is still empty
 *
 * Kept dependency-free so it works on Render's Node runtime.
 */
import { execSync } from 'node:child_process';

function run(command) {
  console.log(`[bootstrap] ${command}`);
  execSync(command, { stdio: 'inherit', env: process.env });
}

try {
  run('npx prisma db push --skip-generate');
} catch (error) {
  console.error('[bootstrap] prisma db push failed:', error?.message ?? error);
  process.exit(1);
}

try {
  run('npx tsx prisma/seed.ts');
} catch (error) {
  console.warn('[bootstrap] seed skipped:', error?.message ?? error);
}

try {
  run('node scripts/cloud-admin.mjs');
} catch (error) {
  console.error('[bootstrap] admin bootstrap failed:', error?.message ?? error);
}
