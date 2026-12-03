import { api } from '@/lib/http';
import { readUpload } from '@/lib/storage';
import { prisma } from '@/lib/prisma';
import { notFound } from '@/lib/errors';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Authenticated file streaming (local or S3 driver). Path traversal is rejected
 * inside readUpload; the DB row supplies the authoritative content type.
 */
export const GET = api(
  async ({ params }) => {
    const segments = (params as unknown as { path?: string[] }).path ?? [];
    const storedName = Array.isArray(segments) ? segments.join('/') : String(segments);
    if (!storedName) throw notFound('文件不存在');

    const attachment = await prisma.attachment.findFirst({
      where: { storedName },
      select: { mimeType: true, filename: true }
    });

    const buffer = await readUpload(storedName);
    return new Response(new Uint8Array(buffer), {
      headers: {
        'Content-Type': attachment?.mimeType || 'application/octet-stream',
        'Content-Length': String(buffer.byteLength),
        'Cache-Control': 'private, max-age=86400',
        'Content-Disposition': `inline; filename="${encodeURIComponent(attachment?.filename || 'file')}"`
      }
    });
  },
  { permission: 'customer.read' }
);
