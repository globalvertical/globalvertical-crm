#!/usr/bin/env node
/**
 * Switches the Prisma datasource provider between sqlite (local dev) and
 * postgresql (docker / production). Prisma requires the provider to be a
 * literal, so this keeps a single schema file as the source of truth.
 *
 *   node scripts/db-provider.mjs postgres
 *   node scripts/db-provider.mjs sqlite
 */
import fs from 'node:fs';
import path from 'node:path';

const target = (process.argv[2] || '').toLowerCase();
const map = { sqlite: 'sqlite', postgres: 'postgresql', postgresql: 'postgresql' };
const provider = map[target];

if (!provider) {
  console.error('用法: node scripts/db-provider.mjs <sqlite|postgres>');
  process.exit(1);
}

const schemaPath = path.join(process.cwd(), 'prisma', 'schema.prisma');
const source = fs.readFileSync(schemaPath, 'utf8');
const next = source.replace(/provider\s*=\s*"(sqlite|postgresql)"/, `provider = "${provider}"`);

if (next === source) {
  console.log(`✓ provider 已是 ${provider}`);
} else {
  fs.writeFileSync(schemaPath, next, 'utf8');
  console.log(`✓ Prisma provider 已切换为 ${provider}`);
  console.log('  下一步: npx prisma generate && npx prisma db push');
}

if (provider === 'postgresql') {
  const lockPath = path.join(process.cwd(), 'prisma', 'migrations', 'migration_lock.toml');
  if (fs.existsSync(lockPath)) {
    fs.writeFileSync(lockPath, 'provider = "postgresql"\n', 'utf8');
  }
}
