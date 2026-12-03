/* eslint-disable no-console */
import fs from 'node:fs/promises';
import path from 'node:path';
import { prisma } from '../src/lib/prisma';
import { loadCustomerExport } from '../src/lib/export-data';
import { renderCustomerPdf } from '../src/lib/pdf';

async function main() {
  const customer = await prisma.customer.findFirst({ where: { code: 'CUS-0001' } });
  if (!customer) throw new Error('demo customer CUS-0001 not found');
  const data = await loadCustomerExport(customer.id);
  if (!data) throw new Error('export data missing');

  const outDir = path.join(process.cwd(), '..', 'artifacts');
  await fs.mkdir(outDir, { recursive: true });

  for (const locale of ['zh', 'en'] as const) {
    const started = Date.now();
    const buffer = await renderCustomerPdf(data, { locale, exportedBy: 'Raymond（管理员）', quality: 'high' });
    const file = path.join(outDir, `render-${locale}.pdf`);
    await fs.writeFile(file, buffer);
    console.log(locale, 'bytes', buffer.byteLength, 'ms', Date.now() - started, '->', file);
  }
  await prisma.$disconnect();
}

main().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect();
  process.exit(1);
});
