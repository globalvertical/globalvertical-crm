import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function GET() {
  const started = Date.now();
  const fontPath = path.join(process.cwd(), 'public/fonts/SimHei-subset.ttf');
  const exists = fs.existsSync(fontPath);
  const result: Record<string, unknown> = { exists, fontBytes: exists ? fs.statSync(fontPath).size : 0 };

  try {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    const done = new Promise<void>((resolve) => doc.on('end', () => resolve()));
    if (exists) doc.registerFont('cn', fontPath);
    doc.font(exists ? 'cn' : 'Helvetica').fontSize(20).text('测试 PDF 中文字体 Global Vertical');
    doc.end();
    await done;
    result.ms = Date.now() - started;
    result.bytes = Buffer.concat(chunks).byteLength;
  } catch (error) {
    result.error = error instanceof Error ? error.message : String(error);
    result.ms = Date.now() - started;
  }

  return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
}
