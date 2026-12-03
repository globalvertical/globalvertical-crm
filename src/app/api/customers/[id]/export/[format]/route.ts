import { prisma } from '@/lib/prisma';
import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { api, acquireLock, getIp, getUserAgent, releaseLock } from '@/lib/http';
import { badRequest, forbidden, notFound } from '@/lib/errors';
import { ApiError } from '@/lib/errors';
import { buildCustomerCsv, loadCustomerExport } from '@/lib/export-data';
import { renderCustomerPdf, type PdfLocale, type PdfQuality } from '@/lib/pdf';
import { readBlob, saveBlob } from '@/lib/storage';
import { formatDateTime, parseDateInput, safeFilename } from '@/lib/utils';
import { recordAudit } from '@/lib/audit';
import { dateKey } from '@/lib/utils';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const FORMATS = ['pdf', 'json', 'csv'] as const;
type Format = (typeof FORMATS)[number];
const PDF_BUDGET_BYTES = 2 * 1024 * 1024;

export const GET = api(
  async ({ req, params, user }) => {
    const format = params.format as Format;
    if (!FORMATS.includes(format)) throw badRequest('仅支持 pdf / json / csv 导出');
    if (format === 'pdf' && !user.permissions.includes('export.pdf')) throw forbidden('没有导出 PDF 的权限');
    if (format !== 'pdf' && !user.permissions.includes('export.data')) throw forbidden('没有导出数据的权限');

    const customer = await prisma.customer.findFirst({
      where: { id: params.id, deletedAt: null },
      select: { id: true, name: true, code: true, updatedAt: true }
    });
    if (!customer) throw notFound('客户不存在');

    const fromRaw = req.nextUrl.searchParams.get('from') ?? '';
    const toRaw = req.nextUrl.searchParams.get('to') ?? '';
    const from = fromRaw ? parseDateInput(fromRaw) : null;
    const to = toRaw ? parseDateInput(toRaw) : null;
    if (to) to.setHours(23, 59, 59, 999);
    if (from && to && from > to) throw badRequest('开始时间不能晚于结束时间');

    const data = await loadCustomerExport(customer.id, { from, to });
    if (!data) throw notFound('客户不存在');

    const stamp = dateKey(new Date());
    const baseName = safeFilename(`${customer.code}-${customer.name}-订单记录-${stamp}`);

    try {
      if (format === 'json') {
        const json = {
          exportedAt: data.generatedAt,
          exportedBy: user.name,
          range: data.range,
          customer: data.customer,
          totals: data.totals,
          inquiries: data.inquiries,
          purchaseOrders: data.purchaseOrders,
          logisticsOrders: data.logisticsOrders,
          items: data.items.map((item) => {
            const { image, ...rest } = item;
            return { ...rest, hasImage: Boolean(image) };
          }),
          tracking: data.tracking,
          notes: data.notes
        };
        const body = JSON.stringify(json, null, 2);
        await prisma.exportLog.create({
          data: {
            customerId: customer.id,
            format: 'JSON',
            fileName: `${baseName}.json`,
            rangeFrom: from,
            rangeTo: to,
            bytes: Buffer.byteLength(body),
            requestedById: user.id
          }
        });
        await recordAudit(prisma, {
          userId: user.id,
          actorName: user.name,
          actorRole: user.roleName,
          action: 'EXPORT',
          entityType: 'CUSTOMER',
          entityId: customer.id,
          customerId: customer.id,
          summary: `导出客户 JSON（${data.range.label}）`,
          ip: getIp(req),
          userAgent: getUserAgent(req),
          snapshot: false
        });
        return new Response(body, {
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Disposition': contentDisposition(`${baseName}.json`),
            'Cache-Control': 'no-store'
          }
        });
      }

      if (format === 'csv') {
        const csv = buildCustomerCsv(data);
        await prisma.exportLog.create({
          data: {
            customerId: customer.id,
            format: 'CSV',
            fileName: `${baseName}.csv`,
            rangeFrom: from,
            rangeTo: to,
            bytes: Buffer.byteLength(csv),
            requestedById: user.id
          }
        });
        await recordAudit(prisma, {
          userId: user.id,
          actorName: user.name,
          actorRole: user.roleName,
          action: 'EXPORT',
          entityType: 'CUSTOMER',
          entityId: customer.id,
          customerId: customer.id,
          summary: `导出客户 CSV（${data.range.label}）`,
          ip: getIp(req),
          userAgent: getUserAgent(req),
          snapshot: false
        });
        return new Response(csv, {
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': contentDisposition(`${baseName}.csv`),
            'Cache-Control': 'no-store'
          }
        });
      }

      // ------------------------------------------------------------- PDF
      const lockKey = `pdf:${customer.id}:${user.id}`;
      if (!acquireLock(lockKey, 90_000)) {
        throw new ApiError(429, '该客户的 PDF 正在生成中，请稍候再试', 'EXPORT_IN_PROGRESS');
      }
      try {
        const requestedLang = req.nextUrl.searchParams.get('lang');
        const cookieLang = cookies().get('gv_locale')?.value;
        const locale: PdfLocale = requestedLang === 'en' || requestedLang === 'zh' ? (requestedLang as PdfLocale) : cookieLang === 'en' ? 'en' : 'zh';

        // high-resolution first, then step down until the file fits the 2 MB budget
        const lite = process.env.PDF_LITE === '1';
        const cacheKey = `pdfcache/${crypto
          .createHash('sha1')
          .update(
            [
              customer.updatedAt.toISOString(),
              data.items.length,
              data.inquiries.length,
              data.purchaseOrders.length,
              data.logisticsOrders.length,
              data.tracking.length,
              data.notes.length,
              from ? from.toISOString() : '',
              to ? to.toISOString() : '',
              locale,
              lite ? 'lite' : 'full'
            ].join('|')
          )
          .digest('hex')}.pdf`;

        let cacheHit = false;
        let buffer: Buffer | null = null;
        let quality: PdfQuality = lite ? 'medium' : 'high';
        try {
          buffer = await readBlob(cacheKey);
          cacheHit = true;
        } catch {
          buffer = null;
        }

        if (!buffer) {
          quality = lite ? 'medium' : 'high';
          buffer = await renderCustomerPdf(data, { exportedBy: user.name, locale, quality });
          if (!lite && buffer.byteLength > PDF_BUDGET_BYTES) {
            quality = 'medium';
            buffer = await renderCustomerPdf(data, { exportedBy: user.name, locale, quality });
          }
          if (!lite && buffer.byteLength > PDF_BUDGET_BYTES) {
            quality = 'low';
            buffer = await renderCustomerPdf(data, { exportedBy: user.name, locale, quality });
          }
          await saveBlob(cacheKey, buffer, 'application/pdf').catch(() => undefined);
        }

        const fileName = locale === 'en' ? `${baseName}-en.pdf` : `${baseName}.pdf`;
        await prisma.exportLog.create({
          data: {
            customerId: customer.id,
            format: 'PDF',
            fileName,
            rangeFrom: from,
            rangeTo: to,
            bytes: buffer.byteLength,
            requestedById: user.id
          }
        });
        await recordAudit(prisma, {
          userId: user.id,
          actorName: user.name,
          actorRole: user.roleName,
          action: 'EXPORT',
          entityType: 'CUSTOMER',
          entityId: customer.id,
          customerId: customer.id,
          summary: `导出客户 PDF（${data.range.label}，${data.items.length} 项货物，${(buffer.byteLength / 1024).toFixed(0)} KB，${quality}）`,
          ip: getIp(req),
          userAgent: getUserAgent(req),
          snapshot: false
        });
        return new Response(new Uint8Array(buffer), {
          headers: {
            'Content-Type': 'application/pdf',
            'Content-Disposition': contentDisposition(fileName),
            'Content-Length': String(buffer.byteLength),
            'Cache-Control': 'no-store',
            'X-Export-Time': formatDateTime(data.generatedAt),
            'X-Pdf-Quality': quality,
            'X-Pdf-Bytes': String(buffer.byteLength),
            'X-Pdf-Cache': cacheHit ? 'hit' : 'miss'
          }
        });
      } catch (error) {
        await prisma.exportLog
          .create({
            data: {
              customerId: customer.id,
              format: 'PDF',
              fileName: `${baseName}.pdf`,
              rangeFrom: from,
              rangeTo: to,
              status: 'FAILED',
              error: (error as Error).message.slice(0, 500),
              requestedById: user.id
            }
          })
          .catch(() => undefined);
        throw error;
      } finally {
        releaseLock(lockKey);
      }
    } finally {
      /* locks are released above; nothing else to clean */
    }
  },
  { permission: 'customer.read' }
);

function contentDisposition(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7E]/g, '_');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}
