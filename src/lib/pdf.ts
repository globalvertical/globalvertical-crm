import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import type { CustomerExportData, ExportItem } from './export-data';
import { formatDate, formatDateTime } from './utils';
import { prepareImage } from './images';
import { NOTE_SCOPE_LABELS } from './types';
import { ZH_EN } from '../i18n/dictionary';

/**
 * Customer order-record PDF.
 *
 * Design constraints (product requirements):
 *  - full-bleed: no white margin on the left, right or bottom edge — the page
 *    frame is painted edge to edge, tables run the full 842pt width, and the
 *    footer band sits on the very bottom edge;
 *  - compressed: images are normalised to JPEG and the route re-renders with a
 *    smaller image budget if the file exceeds 2 MB;
 *  - high resolution images: cargo photos are also printed in an appendix at up
 *    to 1600 px / cover-cropped, so they stay sharp when zoomed;
 *  - bilingual: every label is rendered in Chinese or English from one locale
 *    switch (the same cookie used by the app).
 */

export type PdfLocale = 'zh' | 'en';
export type PdfQuality = 'high' | 'medium' | 'low';

const DICT: Record<string, string> = ZH_EN;

function L(text: string, locale: PdfLocale): string {
  if (locale !== 'en' || !text) return text;
  return DICT[text] ?? text;
}

/** Translate Chinese fragments inside composed strings (e.g. tracking summary). */
const INLINE_TERMS = [
  '信息更新',
  '暂无轨迹',
  '已签收',
  '已到港',
  '清关中',
  '运输中',
  '已提货',
  '已订舱',
  '已报运费',
  '物流询价',
  '生产中',
  '已确认',
  '待发运',
  '已发运',
  '已完成',
  '已取消',
  '下单'
];

function inline(text: string, locale: PdfLocale): string {
  if (locale !== 'en' || !text) return text;
  let output = text;
  for (const term of INLINE_TERMS) output = output.split(term).join(DICT[term] ?? term);
  return output;
}

const COLOR = {
  navy: '#122A44',
  navySoft: '#25436B',
  copper: '#A46B2A',
  sand: '#FBF7EF',
  zebra: '#F6F1E6',
  line: '#DED3BE',
  lineSoft: '#ECE4D4',
  muted: '#6B6257',
  white: '#FFFFFF',
  cream: '#E9DCC6',
  danger: '#9B2C2C'
};

const FONT = 'CJKBody';

interface Column {
  label: string;
  width: number;
  align?: 'left' | 'center' | 'right';
  image?: boolean;
}

type Cell = string | Buffer | null;

interface ImageMaps {
  thumb: Map<string, Buffer>;
  hd: Map<string, Buffer>;
}

function resolveFont(): string | null {
  const candidates = [
    process.env.PDF_FONT_PATH,
    path.join(process.cwd(), 'public/fonts/SimHei-subset.ttf'),
    path.join(process.cwd(), 'public/fonts/SimHei.ttf'),
    'C:/Windows/Fonts/simhei.ttf',
    '/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc'
  ].filter(Boolean) as string[];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      /* ignore */
    }
  }
  return null;
}

function resolveLogo(): string | null {
  const candidates = [process.env.PDF_LOGO_PATH, path.join(process.cwd(), 'public/brand/logo.png')].filter(Boolean) as string[];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      /* ignore */
    }
  }
  return null;
}

async function buildImages(data: CustomerExportData, quality: PdfQuality): Promise<ImageMaps> {
  const thumb = new Map<string, Buffer>();
  const hd = new Map<string, Buffer>();
  const lite = process.env.PDF_LITE === '1';
  const hdMax = quality === 'high' ? 1600 : quality === 'medium' ? 1000 : 0;
  for (const item of data.items) {
    if (!item.image) continue;
    const small = await prepareImage(item.image, { maxWidth: 380, quality: 76 });
    thumb.set(item.id, small.buffer);
    // Low-CPU cloud hosts skip the full-bleed HD appendix; table thumbnails remain.
    if (hdMax > 0 && !lite) {
      const large = await prepareImage(item.image, { maxWidth: hdMax, quality: 82 });
      hd.set(item.id, large.buffer);
    }
  }
  return { thumb, hd };
}

export interface PdfOptions {
  exportedBy?: string;
  locale?: PdfLocale;
  quality?: PdfQuality;
}

export async function renderCustomerPdf(data: CustomerExportData, options: PdfOptions = {}): Promise<Buffer> {
  const locale: PdfLocale = options.locale ?? 'zh';
  const quality: PdfQuality = options.quality ?? 'high';
  const fontPath = resolveFont();
  const logoPath = resolveLogo();
  const images = await buildImages(data, quality);

  const doc = new PDFDocument({
    size: 'A4',
    layout: 'landscape',
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
    bufferPages: true,
    info: {
      Title: `${data.customer.name} · ${locale === 'en' ? 'Customer Order Record' : '客户订单信息记录'}`,
      Author: data.brand.companyName,
      Subject: locale === 'en' ? 'Customer inquiries and order records' : '客户询盘与订单跟踪记录',
      CreationDate: new Date()
    }
  });

  if (fontPath) {
    doc.registerFont(FONT, fontPath);
    doc.font(FONT);
  } else {
    console.warn('[pdf] 未找到中文字体，请检查 PDF_FONT_PATH');
    doc.font('Helvetica');
  }

  const chunks: Buffer[] = [];
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  renderBody(doc, data, { fontPath, logoPath, exportedBy: options.exportedBy, locale, images });
  doc.end();
  return finished;
}

function renderBody(
  doc: PDFKit.PDFDocument,
  data: CustomerExportData,
  meta: {
    fontPath: string | null;
    logoPath: string | null;
    exportedBy?: string;
    locale: PdfLocale;
    images: ImageMaps;
  }
) {
  const { locale, images } = meta;
  const W = doc.page.width; // 841.89
  const H = doc.page.height; // 595.28
  const HEADER_H = 54;
  const FOOTER_H = 24;
  const TOP = HEADER_H + 16;
  const SIDE = 26;
  const bottomLimit = H - FOOTER_H - 8;

  const countLabel = (n: number, zhUnit: string, enUnit: string) =>
    locale === 'en' ? `${n} ${n === 1 ? enUnit : `${enUnit}s`}` : `${n} ${zhUnit}`;

  const setFont = (size: number) => doc.font(FONT).fontSize(size);

  const addPage = () => {
    doc.addPage();
    doc.rect(0, 0, W, H).fill(COLOR.sand);
    doc.y = TOP;
  };

  const ensureSpace = (height: number) => {
    if (doc.y + height > bottomLimit) addPage();
  };

  const wrap = (value: unknown, width: number, size: number): string[] => {
    setFont(size);
    const text = value === null || value === undefined ? '' : String(value);
    const lines: string[] = [];
    for (const paragraph of text.split(/\r?\n/)) {
      if (!paragraph) {
        lines.push('');
        continue;
      }
      let line = '';
      for (const ch of paragraph) {
        const candidate = line + ch;
        if (line && doc.widthOfString(candidate) > width) {
          lines.push(line);
          line = ch;
        } else {
          line = candidate;
        }
      }
      lines.push(line);
    }
    return lines.length ? lines : [''];
  };

  // ------------------------------------------------------------- primitives

  const placeholder = (x: number, y: number, width: number, height: number) => {
    doc.save();
    doc.rect(x, y, width, height).fill('#EFE6D6');
    doc.strokeColor('#D8C9AE').lineWidth(0.5);
    for (let offset = -height; offset < width; offset += 8) {
      doc.moveTo(x + offset, y + height).lineTo(x + offset + height, y).stroke();
    }
    doc
      .fillColor('#8B7A60')
      .font(FONT)
      .fontSize(Math.min(6.4, width / 8))
      .text(L('暂无图片', locale), x, y + height / 2 - 3, { width, align: 'center', lineBreak: false });
    doc.restore();
  };

  const coverImage = (buffer: Buffer | undefined, x: number, y: number, width: number, height: number) => {
    if (!buffer) {
      placeholder(x, y, width, height);
      return;
    }
    const cursor = { x: doc.x, y: doc.y };
    doc.save();
    doc.rect(x, y, width, height).clip();
    try {
      doc.image(buffer, x, y, { cover: [width, height], align: 'center', valign: 'center' });
    } catch {
      placeholder(x, y, width, height);
    }
    doc.restore();
    doc.x = cursor.x;
    doc.y = cursor.y;
  };

  let pendingSection: { title: string; hint: string } | null = null;

  const drawSectionHeading = (title: string, hint: string) => {
    const y = doc.y + 4;
    doc.save();
    doc.rect(SIDE, y + 1, 3, 12).fill(COLOR.copper);
    doc.restore();
    const titleText = L(title, locale);
    setFont(11.5);
    const titleWidth = doc.widthOfString(titleText);
    doc.fillColor(COLOR.navy).text(titleText, SIDE + 9, y, { lineBreak: false });
    if (hint) {
      setFont(7.5);
      doc
        .fillColor(COLOR.muted)
        .text(hint, SIDE + 9 + titleWidth + 12, y + 3, { lineBreak: false });
    }
    doc.y = y + 18;
    doc.save();
    doc.moveTo(0, doc.y).lineTo(W, doc.y).lineWidth(0.7).stroke(COLOR.line);
    doc.restore();
    doc.y += 6;
  };

  const sectionTitle = (title: string, hint = '', keepBelow = 0) => {
    ensureSpace(70 + keepBelow);
    pendingSection = { title, hint };
    drawSectionHeading(title, hint);
  };

  const drawTable = (columns: Column[], rows: Cell[][], opts: { fontSize?: number } = {}) => {
    if (rows.length === 0) {
      ensureSpace(18);
      setFont(8);
      doc.fillColor(COLOR.muted).text(L('暂无记录', locale), SIDE, doc.y + 2, { lineBreak: false });
      doc.y += 16;
      return;
    }

    const scale = W / columns.reduce((sum, column) => sum + column.width, 0);
    const cols = columns.map((column) => ({ ...column, width: column.width * scale }));
    const fontSize = opts.fontSize ?? 7.3;
    const lineHeight = fontSize * 1.42;
    const headerHeight = 17;
    const padY = 3.2;
    const padFor = (index: number) => (index === 0 ? 10 : index === cols.length - 1 ? 9 : 4.5);

    const measure = (cells: Cell[]): number => {
      let height = 0;
      cells.forEach((cell, index) => {
        const column = cols[index];
        if (!column) return;
        if (column.image) {
          height = Math.max(height, 44 + padY * 2);
          return;
        }
        const lines = wrap(cell ?? '', column.width - padFor(index) * 2, fontSize);
        height = Math.max(height, lines.length * lineHeight + padY * 2);
      });
      return Math.max(height, 15);
    };

    const drawHeader = () => {
      if (doc.y + headerHeight + 16 > bottomLimit) addPage();
      const y = doc.y;
      doc.save();
      doc.rect(0, y, W, headerHeight).fill('#F2E9D8');
      doc.moveTo(0, y + headerHeight).lineTo(W, y + headerHeight).lineWidth(1.1).stroke(COLOR.copper);
      doc.restore();
      let x = 0;
      setFont(fontSize);
      cols.forEach((column, index) => {
        const pad = padFor(index);
        doc
          .fillColor(COLOR.navy)
          .text(L(column.label, locale), x + pad, y + 5, {
            width: column.width - pad * 2,
            align: column.align ?? 'left',
            lineBreak: false
          });
        x += column.width;
      });
      doc.y = y + headerHeight;
    };

    const firstRowHeight = rows[0] ? measure(rows[0]) : 18;
    if (doc.y + headerHeight + firstRowHeight > bottomLimit) {
      addPage();
      // keep the section heading with the table on the new page
      if (pendingSection) drawSectionHeading(pendingSection.title, pendingSection.hint);
    }
    drawHeader();
    pendingSection = null;
    let zebra = false;

    for (const cells of rows) {
      const rowHeight = measure(cells);
      if (doc.y + rowHeight > bottomLimit) {
        addPage();
        drawHeader();
        zebra = false;
      }
      const y = doc.y;
      doc.save();
      doc.rect(0, y, W, rowHeight).fill(zebra ? COLOR.zebra : COLOR.white);
      doc.restore();
      zebra = !zebra;

      let x = 0;
      cells.forEach((cell, index) => {
        const column = cols[index];
        if (!column) return;
        const pad = padFor(index);
        if (column.image) {
          const buffer = cell instanceof Buffer ? cell : undefined;
          coverImage(buffer, x + 3, y + 3, column.width - 6, Math.min(rowHeight - 6, 44));
        } else {
          const lines = wrap(cell ?? '', column.width - pad * 2, fontSize);
          setFont(fontSize);
          doc.fillColor(COLOR.navy);
          lines.forEach((line, lineIndex) => {
            doc.text(line, x + pad, y + padY + lineIndex * lineHeight, {
              width: column.width - pad * 2,
              align: column.align ?? 'left',
              lineBreak: false
            });
          });
        }
        x += column.width;
      });

      doc
        .moveTo(0, y + rowHeight)
        .lineTo(W, y + rowHeight)
        .lineWidth(0.4)
        .stroke(COLOR.lineSoft);

      doc.save();
      doc.lineWidth(0.3).strokeColor(COLOR.lineSoft);
      let vx = 0;
      for (let columnIndex = 0; columnIndex < cols.length - 1; columnIndex += 1) {
        vx += cols[columnIndex].width;
        doc.moveTo(vx, y).lineTo(vx, y + rowHeight).stroke();
      }
      doc.restore();

      doc.y = y + rowHeight;
    }
    doc.y += 6;
  };

  const labelValue = (label: string, value: string, x: number, y: number, width: number) => {
    setFont(6.8);
    doc.fillColor(COLOR.muted).text(L(label, locale), x, y, { width, lineBreak: false });
    setFont(8);
    doc.fillColor(COLOR.navy).text(value || '—', x, y + 9, { width, lineBreak: false });
  };

  // ---------------------------------------------------------------- content

  // warm paper background on every page: no pure-white margins anywhere
  doc.rect(0, 0, W, H).fill(COLOR.sand);
  doc.y = TOP;

  // hero band (full bleed)
  const heroTop = TOP;
  const heroHeight = 54;
  doc.save();
  doc.rect(0, heroTop, W, heroHeight).fill('#F6EFE2');
  doc.rect(0, heroTop, 4, heroHeight).fill(COLOR.copper);
  doc.restore();

  setFont(18);
  doc.fillColor(COLOR.navy).text(data.customer.name, SIDE, heroTop + 8, { lineBreak: false });
  setFont(8);
  doc
    .fillColor(COLOR.muted)
    .text(
      `${data.customer.code} · ${data.customer.company || L('个人客户', locale)} · ${L('负责人', locale)} ${data.customer.ownerName} · ${
        L(data.customer.status, locale)
      }`,
      SIDE,
      heroTop + 33,
      { lineBreak: false }
    );
  setFont(7.4);
  doc
    .fillColor(COLOR.muted)
    .text(
      `${L('导出时间', locale)} ${formatDateTime(data.generatedAt)} · ${L('记录范围', locale)} ${L(data.range.label, locale)}`,
      SIDE,
      heroTop + 34,
      { width: W - SIDE * 2, align: 'right', lineBreak: false }
    );

  // contact strip (full bleed background)
  const contactTop = heroTop + heroHeight;
  doc.save();
  doc.rect(0, contactTop, W, 36).fill('#FFFFFF');
  doc.moveTo(0, contactTop).lineTo(W, contactTop).lineWidth(0.5).stroke(COLOR.lineSoft);
  doc.moveTo(0, contactTop + 36).lineTo(W, contactTop + 36).lineWidth(0.5).stroke(COLOR.lineSoft);
  doc.restore();
  const contactCols = 3;
  const contactWidth = (W - SIDE * 2) / contactCols;
  const contactPairs: Array<[string, string]> = [
    [L('联系人', locale), data.customer.contactName],
    [L('电话', locale), data.customer.phone],
    [L('邮箱', locale), data.customer.email],
    [L('微信', locale), data.customer.wechat],
    [L('国家/地区', locale), data.customer.country],
    [L('地址', locale), data.customer.address]
  ];
  contactPairs.forEach(([label, value], index) => {
    const col = index % contactCols;
    const row = Math.floor(index / contactCols);
    const x = SIDE + col * contactWidth;
    const y = contactTop + 5 + row * 14;
    setFont(6.4);
    const labelWidth = doc.widthOfString(label);
    doc.fillColor(COLOR.muted).text(label, x, y, { lineBreak: false });
    setFont(7.8);
    doc.fillColor(COLOR.navy).text(value || '—', x + Math.max(46, labelWidth + 6), y, {
      width: contactWidth - Math.max(46, labelWidth + 6) - 8,
      lineBreak: false
    });
  });

  // KPI band (full bleed, four cells)
  const kpiTop = contactTop + 36 + 8;
  const kpiHeight = 42;
  const kpiCards: Array<{ label: string; value: string; sub: string; tone?: string }> = [
    { label: L('采购询盘', locale), value: String(data.totals.inquiries), sub: L('条记录', locale) },
    {
      label: L('采购订单', locale),
      value: String(data.totals.purchaseOrders),
      sub: `${L('金额', locale)} ${data.totals.purchaseAmount.toLocaleString('en-US')} ${data.totals.purchaseCurrency}`
    },
    {
      label: L('物流订单', locale),
      value: String(data.totals.logisticsOrders),
      sub: `${L('运费', locale)} ${data.totals.freightAmount.toLocaleString('en-US')} ${data.totals.freightCurrency}`
    },
    {
      label: data.customer.isOverdue ? L('逾期待跟进', locale) : L('最近跟进', locale),
      value: data.customer.isOverdue ? `${data.customer.overdueDays} ${L('天', locale)}` : formatDate(data.customer.lastFollowUpAt),
      sub: data.customer.isOverdue ? L('高逾期需优先处理', locale) : L('跟进节奏正常', locale),
      tone: data.customer.isOverdue ? COLOR.danger : '#1F6F43'
    }
  ];
  const cardWidth = W / 4;
  kpiCards.forEach((card, index) => {
    const x = index * cardWidth;
    doc.save();
    doc.rect(x, kpiTop, cardWidth, kpiHeight).fill('#FFFFFF');
    doc.rect(x, kpiTop, cardWidth, 2).fill(COLOR.copper);
    doc.restore();
    doc.save();
    doc.moveTo(x, kpiTop).lineTo(x, kpiTop + kpiHeight).lineWidth(0.5).stroke(COLOR.lineSoft);
    doc.rect(x, kpiTop, cardWidth, kpiHeight).lineWidth(0.5).stroke(COLOR.line);
    doc.restore();
    setFont(6.6);
    doc.fillColor(COLOR.muted).text(card.label, x + 10, kpiTop + 5, { lineBreak: false });
    setFont(12.5);
    doc.fillColor(card.tone ?? COLOR.navy).text(card.value, x + 10, kpiTop + 14, { lineBreak: false });
    setFont(6.2);
    doc.fillColor(COLOR.muted).text(card.sub, x + 10, kpiTop + 30, { lineBreak: false, width: cardWidth - 20 });
  });
  doc.y = kpiTop + kpiHeight + 10;

  if (data.customer.remark) {
    const lines = wrap(`${L('客户备注', locale)}：${data.customer.remark}`, W - SIDE * 2, 8);
    ensureSpace(lines.length * 10 + 8);
    setFont(8);
    doc.fillColor(COLOR.muted).text(lines.join('\n'), SIDE, doc.y, { width: W - SIDE * 2, lineBreak: false });
    doc.y += lines.length * 10 + 6;
  }

  // ------------------------------------------------------------- inquiries
  sectionTitle('一、采购询盘汇总', countLabel(data.inquiries.length, '条', 'record'), 15);
  drawTable(
    [
      { label: '询盘编号', width: 72 },
      { label: '询盘时间', width: 56 },
      { label: '来源', width: 50 },
      { label: '产品需求', width: 196 },
      { label: '数量', width: 60 },
      { label: '报价', width: 68, align: 'right' },
      { label: '跟进状态', width: 58 },
      { label: '跟进人', width: 54 },
      { label: '下次跟进', width: 54 },
      { label: '备注', width: 174 }
    ],
    data.inquiries.map((row) => [
      row.no,
      formatDate(row.at),
      row.source,
      row.requirement,
      row.quantity,
      row.quote,
      L(row.status, locale),
      row.owner,
      formatDate(row.nextFollowUpAt),
      row.remark
    ])
  );

  // -------------------------------------------------------- purchase orders
  sectionTitle('二、采购订单汇总', countLabel(data.purchaseOrders.length, '单', 'order'), 15);
  drawTable(
    [
      { label: '采购单号', width: 80 },
      { label: '下单日期', width: 54 },
      { label: '产品概述', width: 158 },
      { label: '供应商', width: 80 },
      { label: '数量', width: 54 },
      { label: '金额', width: 68, align: 'right' },
      { label: '状态', width: 64 },
      { label: '统一订单号', width: 76 },
      { label: '预计到货', width: 52 },
      { label: '跟进人', width: 42 },
      { label: '备注', width: 114 }
    ],
    data.purchaseOrders.map((row) => [
      row.no,
      formatDate(row.orderedAt),
      row.product,
      row.supplier,
      row.quantity,
      row.amount,
      L(row.status, locale),
      row.orderNo,
      formatDate(row.expectedAt),
      row.owner,
      row.remark
    ])
  );

  // ------------------------------------------------------- logistics orders
  sectionTitle('三、物流订单汇总', countLabel(data.logisticsOrders.length, '单', 'order'), 15);
  drawTable(
    [
      { label: '物流单号', width: 70 },
      { label: '方式', width: 34 },
      { label: '起运地', width: 66 },
      { label: '目的地', width: 80 },
      { label: '货代', width: 68 },
      { label: '运费', width: 58, align: 'right' },
      { label: '状态', width: 54 },
      { label: 'ETD', width: 52 },
      { label: 'ETA', width: 52 },
      { label: '柜号 / 提单', width: 76 },
      { label: '统一订单号', width: 62 },
      { label: '跟进人', width: 34 },
      { label: '备注', width: 136 }
    ],
    data.logisticsOrders.map((row) => [
      row.no,
      row.mode,
      row.origin,
      row.destination,
      row.forwarder,
      row.freight,
      L(row.status, locale),
      formatDate(row.etd),
      formatDate(row.eta),
      [row.containerNo, row.blNo].filter(Boolean).join('\n') || '—',
      row.orderNo,
      row.owner,
      row.remark
    ])
  );

  // ------------------------------------------------------------------ goods
  sectionTitle('四、货物信息明细', `${countLabel(data.items.length, '项', 'item')} · ${L('含图片缩略图', locale)}`, 40);
  drawTable(
    [
      { label: '图片', width: 54, image: true },
      { label: '品名 / 规格', width: 96 },
      { label: '数量', width: 42 },
      { label: '重量 / 体积', width: 66 },
      { label: '对应订单号', width: 84 },
      { label: '订单情况', width: 64 },
      { label: '物流查询轨迹', width: 144 },
      { label: '备注', width: 68 },
      { label: '时间节点', width: 90 },
      { label: '跟进人', width: 50 },
      { label: '最后更新', width: 84 }
    ],
    data.items.map((item) => [
      images.thumb.get(item.id) ?? null,
      `${item.name}${item.sku ? `\nSKU ${item.sku}` : ''}${item.description ? `\n${item.description}` : ''}`,
      `${item.quantity} ${item.unit}`,
      `${item.weight}\n${item.volume}`,
      item.orderNo,
      `${L(item.orderStatus, locale)}\n${L('采购', locale)}: ${L(item.purchaseStatus, locale)}\n${L('物流', locale)}: ${L(item.logisticsStatus, locale)}`,
      inline(item.trackingSummary, locale),
      item.remark,
      inline(item.timeline, locale) || '—',
      item.ownerName,
      formatDateTime(item.updatedAt)
    ]),
    { fontSize: 7.1 }
  );

  // --------------------------------------------------------------- tracking
  sectionTitle('五、物流查询轨迹', countLabel(data.tracking.length, '条', 'record'), 0);
  drawTable(
    [
      { label: '物流单号', width: 78 },
      { label: '时间', width: 72 },
      { label: '节点状态', width: 60 },
      { label: '地点', width: 104 },
      { label: '轨迹描述', width: 480 },
      { label: '来源', width: 48 }
    ],
    data.tracking.map((row) => [
      row.logisticsNo,
      formatDateTime(row.at),
      L(row.status, locale),
      row.location,
      row.description,
      row.source
    ])
  );

  // ------------------------------------------------------------------ notes
  sectionTitle('六、跟进备注', countLabel(data.notes.length, '条', 'note'), 0);
  if (data.notes.length === 0) {
    setFont(8);
    doc.fillColor(COLOR.muted).text(L('暂无记录', locale), SIDE, doc.y + 2, { lineBreak: false });
    doc.y += 16;
  }
  for (const note of data.notes.slice(0, 40)) {
    const scope = L(NOTE_SCOPE_LABELS[note.scope] ?? note.scope, locale);
    const header = `${formatDateTime(note.at)} · ${note.author} · ${scope}`;
    const lines = wrap(note.content, W - SIDE * 2 - 12, 8);
    const blockHeight = lines.length * 10 + 20;
    ensureSpace(blockHeight);
    const y = doc.y;
    doc.save();
    doc.rect(SIDE, y, 2.5, blockHeight - 6).fill(COLOR.line);
    doc.restore();
    setFont(7);
    doc.fillColor(COLOR.copper).text(header, SIDE + 9, y, { lineBreak: false });
    setFont(8);
    doc.fillColor(COLOR.navy);
    lines.forEach((line, index) => {
      doc.text(line, SIDE + 9, y + 12 + index * 10, { width: W - SIDE * 2 - 12, lineBreak: false });
    });
    doc.y = y + blockHeight;
  }

  // --------------------------------------------------------- image appendix
  const withImages = data.items.filter((item) => item.image);
  if (images.hd.size > 0 && withImages.length > 0) {
    const gap = 0;
    const frameWidth = (W - gap) / 2;
    const frameHeight = 320;
    const blockHeight = frameHeight + 36;
    // keep the section title together with the first row of images
    ensureSpace(70 + blockHeight);
    sectionTitle('货物图片（高清，可放大查看）', countLabel(withImages.length, '张', 'image'));

    for (let index = 0; index < withImages.length; index += 2) {
      if (index > 0) ensureSpace(blockHeight);
      const rowY = doc.y;
      for (let column = 0; column < 2; column += 1) {
        const item = withImages[index + column];
        if (!item) continue;
        const x = column * (frameWidth + gap);
        coverImage(images.hd.get(item.id), x, rowY, frameWidth, frameHeight);
        doc.save();
        doc.rect(x, rowY, frameWidth, frameHeight).lineWidth(0.5).stroke(COLOR.lineSoft);
        doc.restore();
        const pad = 10;
        setFont(7.8);
        doc.fillColor(COLOR.navy).text(item.name, x + pad, rowY + frameHeight + 5, { width: frameWidth - 130, lineBreak: false });
        setFont(6.8);
        doc
          .fillColor(COLOR.muted)
          .text(`${item.orderNo} · ${item.quantity} ${item.unit}`, x + frameWidth - 130, rowY + frameHeight + 5.5, {
            width: 120,
            align: 'right',
            lineBreak: false
          });
        setFont(6.6);
        doc
          .fillColor(COLOR.muted)
          .text(
            `${item.weight} · ${item.volume}${item.remark ? ` · ${item.remark}` : ''}`,
            x + pad,
            rowY + frameHeight + 17,
            { width: frameWidth - pad * 2, lineBreak: false }
          );
      }
      doc.y = rowY + blockHeight;
    }
    doc.y += 4;
  }

  // ------------------------------------------------------------- signature
  ensureSpace(38);
  const signY = doc.y + 4;
  setFont(7.4);
  doc.fillColor(COLOR.muted).text(`${L('导出人', locale)}：${meta.exportedBy ?? data.customer.ownerName}`, SIDE, signY, { lineBreak: false });
  doc.text(`${L('导出时间', locale)}：${formatDateTime(data.generatedAt)}`, SIDE + 210, signY, { lineBreak: false });
  doc.text(L('本记录由 Global Vertical 客户跟单系统生成', locale), SIDE, signY + 12, { lineBreak: false });
  doc.y = signY + 26;

  // -------------------------------------------------------------- decorations
  const range = doc.bufferedPageRange();
  const totalPages = range.count;

  for (let index = 0; index < totalPages; index += 1) {
    doc.switchToPage(range.start + index);

    // header band, edge to edge
    doc.save();
    doc.rect(0, 0, W, HEADER_H).fill('#FFFFFF');
    doc.moveTo(0, HEADER_H - 0.6).lineTo(W, HEADER_H - 0.6).lineWidth(1.2).stroke(COLOR.copper);
    doc.restore();
    if (meta.logoPath) {
      try {
        doc.image(meta.logoPath, SIDE, 17, { fit: [58, 20], valign: 'center' });
      } catch {
        /* logo optional */
      }
    }
    setFont(9.5);
    doc.fillColor(COLOR.navy).text(data.brand.companyName, SIDE + 66, 20, { lineBreak: false });
    setFont(7.2);
    doc
      .fillColor(COLOR.muted)
      .text(`${L('客户订单信息记录', locale)} · ${data.customer.name} · ${data.customer.code}`, SIDE, 34, { lineBreak: false });
    setFont(7.2);
    doc
      .fillColor(COLOR.muted)
      .text(L(data.range.label, locale), SIDE, 21, { width: W - SIDE * 2, align: 'right', lineBreak: false });

    // footer band, sitting on the bottom edge (no bottom whitespace)
    const footerTop = H - FOOTER_H;
    doc.save();
    doc.rect(0, footerTop, W, FOOTER_H).fill('#F4EDE0');
    doc.moveTo(0, footerTop).lineTo(W, footerTop).lineWidth(1).stroke(COLOR.copper);
    doc.restore();
    setFont(6.6);
    doc
      .fillColor(COLOR.muted)
      .text(
        `${L('导出时间', locale)} ${formatDateTime(data.generatedAt)} · ${L('记录范围', locale)} ${L(data.range.label, locale)}`,
        SIDE,
        footerTop + 8,
        { lineBreak: false }
      );
    const pageText = locale === 'en' ? `Page ${index + 1} of ${totalPages}` : `第 ${index + 1} 页 / 共 ${totalPages} 页`;
    setFont(6.8);
    const pageWidth = doc.widthOfString(pageText);
    doc.fillColor(COLOR.navy).text(pageText, W - SIDE - pageWidth, footerTop + 8, { lineBreak: false });
    setFont(6.4);
    doc
      .fillColor(COLOR.muted)
      .text(
        locale === 'en' ? 'Global Vertical · Customer order record · Internal use only' : data.brand.footer,
        SIDE,
        footerTop + 8,
        { width: W - SIDE * 2, align: 'center', lineBreak: false }
      );
  }
}
