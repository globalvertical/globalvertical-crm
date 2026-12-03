import { prisma } from '@/lib/prisma';
import { api, getIp, getUserAgent } from '@/lib/http';
import { badRequest, notFound, tooLarge } from '@/lib/errors';
import { MAX_UPLOAD_BYTES, MAX_UPLOAD_MB, assertUploadAllowed, kindOf, saveUpload } from '@/lib/storage';
import { recordAudit } from '@/lib/audit';
import { publishEvent } from '@/lib/events';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function field(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Multipart upload for cargo photos / documents.
 * Type + size are validated server-side; the attachment row is the single
 * source of truth for both the UI and the PDF exporter.
 */
export const POST = api(
  async ({ req, user }) => {
    const form = await req.formData();
    const file = form.get('file');
    if (!(file instanceof File)) throw badRequest('请选择要上传的文件');
    if (file.size > MAX_UPLOAD_BYTES) throw tooLarge(`文件超过 ${MAX_UPLOAD_MB}MB 限制`);
    assertUploadAllowed(file.type || 'application/octet-stream', file.size);

    const customerId = field(form, 'customerId') || null;
    const orderMasterId = field(form, 'orderMasterId') || null;
    const logisticsOrderId = field(form, 'logisticsOrderId') || null;
    const orderItemId = field(form, 'orderItemId') || null;
    const noteId = field(form, 'noteId') || null;

    if (customerId) {
      const exists = await prisma.customer.findFirst({ where: { id: customerId, deletedAt: null }, select: { id: true } });
      if (!exists) throw notFound('客户不存在');
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const stored = await saveUpload({
      buffer,
      filename: file.name,
      mimeType: file.type,
      customerId: customerId ?? undefined
    });

    const attachment = await prisma.$transaction(async (tx) => {
      const created = await tx.attachment.create({
        data: {
          customerId,
          orderMasterId,
          logisticsOrderId,
          orderItemId,
          noteId,
          filename: stored.filename,
          storedName: stored.storedName,
          mimeType: stored.mimeType,
          size: stored.size,
          kind: kindOf(stored.mimeType),
          url: stored.url,
          storageDriver: stored.driver,
          uploadedById: user.id
        }
      });

      if (orderItemId && stored.mimeType.startsWith('image/')) {
        await tx.orderItem.update({
          where: { id: orderItemId },
          data: { imageUrl: stored.url, imageAttachmentId: created.id }
        });
      }

      await recordAudit(tx, {
        userId: user.id,
        actorName: user.name,
        actorRole: user.roleName,
        action: 'UPLOAD',
        entityType: 'ATTACHMENT',
        entityId: created.id,
        customerId,
        orderMasterId,
        summary: `上传文件 ${created.filename}（${(created.size / 1024).toFixed(0)} KB）`,
        after: created,
        ip: getIp(req),
        userAgent: getUserAgent(req)
      });

      return created;
    });

    publishEvent({
      type: 'attachment.created',
      actor: user.name,
      customerId,
      entityType: 'ATTACHMENT',
      entityId: attachment.id,
      payload: { url: attachment.url, filename: attachment.filename, orderItemId }
    });

    return attachment;
  },
  { permission: 'attachment.upload' }
);
