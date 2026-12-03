import { prisma } from '@/lib/prisma';
import { api } from '@/lib/http';
import { readBackupFile } from '@/lib/backup';
import { notFound } from '@/lib/errors';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const GET = api(
  async ({ params }) => {
    const record = await prisma.backupRecord.findUnique({ where: { id: params.id } });
    if (!record) throw notFound('备份记录不存在');
    const buffer = await readBackupFile(record.filename);
    return new Response(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': String(buffer.byteLength),
        'Content-Disposition': `attachment; filename="${record.filename}"; filename*=UTF-8''${encodeURIComponent(record.filename)}`,
        'Cache-Control': 'no-store'
      }
    });
  },
  { permission: 'backup.read' }
);
