import { prisma } from './prisma';
import { readUpload } from './storage';
import {
  INQUIRY_STATUS_LABELS,
  LOGISTICS_STATUS_LABELS,
  LOGISTICS_STATUS_TONE,
  ORDER_STATUS_LABELS,
  PURCHASE_STATUS_LABELS,
  PURCHASE_STATUS_TONE,
  SOURCE_LABELS,
  TRANSPORT_MODE_LABELS,
  TRACKING_STATUS_LABELS,
  labelOf
} from './types';
import { dateKey, formatDate, formatDateTime, money, num, rangeLabel, truncate } from './utils';

export interface ExportRange {
  from?: Date | null;
  to?: Date | null;
}

export interface ExportItem {
  id: string;
  name: string;
  sku: string;
  description: string;
  quantity: number;
  unit: string;
  weight: string;
  volume: string;
  packageCount: number | null;
  orderNo: string;
  orderStatus: string;
  purchaseStatus: string;
  logisticsStatus: string;
  trackingSummary: string;
  remark: string;
  timeline: string;
  ownerName: string;
  updatedAt: Date;
  image: Buffer | null;
  imageUrl: string;
}

export interface ExportTracking {
  logisticsNo: string;
  at: Date;
  status: string;
  location: string;
  description: string;
  source: string;
}

export interface CustomerExportData {
  generatedAt: Date;
  range: { from: string; to: string; label: string };
  brand: { companyName: string; contact: string; footer: string };
  customer: {
    id: string;
    code: string;
    name: string;
    company: string;
    contactName: string;
    phone: string;
    email: string;
    wechat: string;
    country: string;
    address: string;
    level: string;
    source: string;
    status: string;
    ownerName: string;
    createdAt: Date;
    lastFollowUpAt: Date | null;
    nextFollowUpAt: Date | null;
    overdueDays: number;
    isOverdue: boolean;
    remark: string;
  };
  totals: {
    inquiries: number;
    purchaseOrders: number;
    purchaseAmount: number;
    purchaseCurrency: string;
    logisticsOrders: number;
    freightAmount: number;
    freightCurrency: string;
    items: number;
    trackingEvents: number;
  };
  inquiries: Array<{
    no: string;
    at: Date;
    source: string;
    requirement: string;
    quantity: string;
    quote: string;
    status: string;
    owner: string;
    nextFollowUpAt: Date | null;
    remark: string;
  }>;
  purchaseOrders: Array<{
    no: string;
    orderedAt: Date;
    product: string;
    supplier: string;
    quantity: string;
    amount: string;
    status: string;
    orderNo: string;
    expectedAt: Date | null;
    owner: string;
    remark: string;
  }>;
  logisticsOrders: Array<{
    no: string;
    mode: string;
    origin: string;
    destination: string;
    forwarder: string;
    freight: string;
    status: string;
    etd: Date | null;
    eta: Date | null;
    containerNo: string;
    blNo: string;
    orderNo: string;
    owner: string;
    remark: string;
  }>;
  items: ExportItem[];
  tracking: ExportTracking[];
  notes: Array<{ at: Date; author: string; scope: string; content: string }>;
}

function within(date: Date | null | undefined, range: ExportRange): boolean {
  if (!date) return true;
  if (range.from && date.getTime() < range.from.getTime()) return false;
  if (range.to && date.getTime() > range.to.getTime()) return false;
  return true;
}

/** "李婷（采购）" → "李婷" — keeps PDF table columns readable. */
function personName(name?: string | null): string {
  if (!name) return '—';
  return name.replace(/[（(][^）)]*[）)]/g, '').trim() || name;
}

async function loadImage(storedName?: string | null): Promise<Buffer | null> {
  if (!storedName) return null;
  try {
    return await readUpload(storedName);
  } catch {
    return null;
  }
}

/**
 * Loads everything the customer PDF / JSON / CSV needs, already filtered by an
 * optional time range. Kept out of the route so tests can exercise it directly.
 */
export async function loadCustomerExport(customerId: string, range: ExportRange = {}): Promise<CustomerExportData | null> {
  const customer = await prisma.customer.findFirst({
    where: { id: customerId, deletedAt: null },
    include: { owner: { select: { name: true } } }
  });
  if (!customer) return null;

  const [inquiries, purchases, logistics, orders, notes, tracking] = await Promise.all([
    prisma.inquiry.findMany({
      where: { customerId, deletedAt: null },
      include: { owner: { select: { name: true } } },
      orderBy: { inquiryAt: 'desc' }
    }),
    prisma.purchaseOrder.findMany({
      where: { customerId, deletedAt: null },
      include: { owner: { select: { name: true } }, order: { select: { orderNo: true } } },
      orderBy: { orderedAt: 'desc' }
    }),
    prisma.logisticsOrder.findMany({
      where: { customerId, deletedAt: null },
      include: {
        owner: { select: { name: true } },
        order: { select: { orderNo: true } },
        shipments: true,
        trackingEvents: { where: { deletedAt: null }, orderBy: { eventAt: 'desc' } }
      },
      orderBy: { createdAt: 'desc' }
    }),
    prisma.orderMaster.findMany({
      where: { customerId, deletedAt: null },
      include: {
        purchaseOrder: { include: { owner: { select: { name: true } } } },
        logisticsOrders: {
          where: { deletedAt: null },
          include: {
            owner: { select: { name: true } },
            trackingEvents: { where: { deletedAt: null }, orderBy: { eventAt: 'desc' } }
          }
        },
        items: { where: { deletedAt: null }, include: { imageAttachment: true } }
      },
      orderBy: { orderDate: 'desc' }
    }),
    prisma.note.findMany({
      where: { customerId, isDraft: false, deletedAt: null },
      include: { author: { select: { name: true } } },
      orderBy: { createdAt: 'desc' }
    }),
    prisma.trackingEvent.findMany({
      where: { logisticsOrder: { customerId }, deletedAt: null },
      include: { logisticsOrder: { select: { loNo: true } } },
      orderBy: { eventAt: 'desc' }
    })
  ]);

  const filteredInquiries = inquiries.filter((row) => within(row.inquiryAt, range));
  const filteredPurchases = purchases.filter((row) => within(row.orderedAt, range));
  const filteredLogistics = logistics.filter((row) => within(row.etd ?? row.createdAt, range));
  const includedOrderIds = new Set<string>();
  for (const p of filteredPurchases) if (p.orderMasterId) includedOrderIds.add(p.orderMasterId);
  for (const l of filteredLogistics) if (l.orderMasterId) includedOrderIds.add(l.orderMasterId);

  const itemRows = orders.flatMap((order) =>
    order.items
      .filter(() => includedOrderIds.size === 0 || includedOrderIds.has(order.id))
      .map((item) => ({ order, item }))
  );

  const exportItems: ExportItem[] = [];
  for (const { order, item } of itemRows) {
    const purchase = order.purchaseOrder;
    const log = order.logisticsOrders[0];
    const trackingList = log?.trackingEvents ?? [];
    const latest = trackingList[0];
    const ownerName = personName(log?.owner?.name ?? purchase?.owner?.name ?? customer.owner?.name);
    const image = await loadImage(item.imageAttachment?.storedName);
    exportItems.push({
      id: item.id,
      name: item.name,
      sku: item.sku,
      description: item.description,
      quantity: item.quantity,
      unit: item.unit,
      weight: item.totalWeightKg
        ? `${num(item.totalWeightKg)} kg`
        : item.unitWeightKg
          ? `${num(item.unitWeightKg * item.quantity)} kg`
          : '—',
      volume: item.volumeCbm ? `${num(item.volumeCbm, 3)} m³` : '—',
      packageCount: item.packageCount,
      orderNo: order.orderNo,
      orderStatus: labelOf(ORDER_STATUS_LABELS, order.status),
      purchaseStatus: labelOf(PURCHASE_STATUS_LABELS, purchase?.status),
      logisticsStatus: labelOf(LOGISTICS_STATUS_LABELS, log?.status),
      trackingSummary: latest
        ? `${formatDate(latest.eventAt)} ${labelOf(TRACKING_STATUS_LABELS, latest.status)} ${latest.location || ''}`.trim()
        : '暂无轨迹',
      remark: item.remark || purchase?.remark || log?.remark || '',
      timeline: [
        purchase?.orderedAt ? `下单 ${formatDate(purchase.orderedAt)}` : '',
        log?.etd ? `ETD ${formatDate(log.etd)}` : '',
        log?.eta ? `ETA ${formatDate(log.eta)}` : ''
      ]
        .filter(Boolean)
        .join(' / '),
      ownerName,
      updatedAt: item.updatedAt,
      image,
      imageUrl: item.imageUrl
    });
  }

  const purchaseCurrency = filteredPurchases[0]?.currency ?? 'USD';
  const freightCurrency = filteredLogistics[0]?.currency ?? 'USD';
  const settingsRows = await prisma.setting.findMany({ where: { key: { in: ['app.settings'] } } });
  let brand = { companyName: 'Global Vertical', contact: '', footer: 'Global Vertical · 客户订单信息记录' };
  const raw = settingsRows[0]?.value;
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as { companyName?: string; companyContact?: string; pdfFooter?: string };
      brand = {
        companyName: parsed.companyName || brand.companyName,
        contact: parsed.companyContact || brand.contact,
        footer: parsed.pdfFooter || brand.footer
      };
    } catch {
      /* keep defaults */
    }
  }

  return {
    generatedAt: new Date(),
    range: {
      from: range.from ? dateKey(range.from) : '',
      to: range.to ? dateKey(range.to) : '',
      label: rangeLabel(range.from ? dateKey(range.from) : '', range.to ? dateKey(range.to) : '')
    },
    brand,
    customer: {
      id: customer.id,
      code: customer.code,
      name: customer.name,
      company: customer.company,
      contactName: customer.contactName,
      phone: customer.phone,
      email: customer.email,
      wechat: customer.wechat,
      country: customer.country,
      address: customer.address,
      level: customer.level,
      source: labelOf(SOURCE_LABELS, customer.source),
      status: customer.status === 'ARCHIVED' ? '已归档' : '合作中',
      ownerName: personName(customer.owner?.name),
      createdAt: customer.createdAt,
      lastFollowUpAt: customer.lastFollowUpAt,
      nextFollowUpAt: customer.nextFollowUpAt,
      overdueDays: customer.overdueDays,
      isOverdue: customer.isOverdue,
      remark: customer.remark
    },
    totals: {
      inquiries: filteredInquiries.length,
      purchaseOrders: filteredPurchases.length,
      purchaseAmount: filteredPurchases.reduce((sum, row) => sum + (row.amount ?? 0), 0),
      purchaseCurrency,
      logisticsOrders: filteredLogistics.length,
      freightAmount: filteredLogistics.reduce((sum, row) => sum + (row.freightCost ?? 0), 0),
      freightCurrency,
      items: exportItems.length,
      trackingEvents: tracking.filter((row) => within(row.eventAt, range)).length
    },
    inquiries: filteredInquiries.map((row) => ({
      no: row.inquiryNo,
      at: row.inquiryAt,
      source: labelOf(SOURCE_LABELS, row.source),
      requirement: row.productRequirement,
      quantity: row.quantity,
      quote: row.quotedAmount ? money(row.quotedAmount, row.quotedCurrency) : '未报价',
      status: labelOf(INQUIRY_STATUS_LABELS, row.followUpStatus),
      owner: personName(row.owner?.name),
      nextFollowUpAt: row.nextFollowUpAt,
      remark: row.remark
    })),
    purchaseOrders: filteredPurchases.map((row) => ({
      no: row.poNo,
      orderedAt: row.orderedAt,
      product: row.productSummary,
      supplier: row.supplier,
      quantity: row.quantity,
      amount: row.amount ? money(row.amount, row.currency) : '—',
      status: labelOf(PURCHASE_STATUS_LABELS, row.status),
      orderNo: row.order?.orderNo ?? '—',
      expectedAt: row.expectedAt,
      owner: personName(row.owner?.name),
      remark: row.remark
    })),
    logisticsOrders: filteredLogistics.map((row) => ({
      no: row.loNo,
      mode: labelOf(TRANSPORT_MODE_LABELS, row.mode),
      origin: row.origin,
      destination: row.destination,
      forwarder: row.forwarder,
      freight: row.freightCost ? money(row.freightCost, row.currency) : '待报价',
      status: labelOf(LOGISTICS_STATUS_LABELS, row.status),
      etd: row.etd,
      eta: row.eta,
      containerNo: row.containerNo,
      blNo: row.blNo,
      orderNo: row.order?.orderNo ?? '—',
      owner: personName(row.owner?.name),
      remark: row.remark
    })),
    items: exportItems,
    tracking: tracking
      .filter((row) => within(row.eventAt, range))
      .map((row) => ({
        logisticsNo: row.logisticsOrder.loNo,
        at: row.eventAt,
        status: labelOf(TRACKING_STATUS_LABELS, row.status),
        location: row.location,
        description: row.description,
        source: row.source
      })),
    notes: notes
      .filter((row) => within(row.createdAt, range))
      .map((row) => ({
        at: row.createdAt,
        author: row.author?.name ?? '—',
        scope: row.scope,
        content: row.content
      }))
  };
}

/** Single-customer CSV export: one row per business record, section-tagged. */
export function buildCustomerCsv(data: CustomerExportData): string {
  const escape = (value: unknown): string => {
    const text = value === null || value === undefined ? '' : String(value);
    return `"${text.replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`;
  };
  const lines: string[] = [];
  const push = (cells: unknown[]) => lines.push(cells.map(escape).join(','));

  push(['客户编号', data.customer.code]);
  push(['客户名称', data.customer.name]);
  push(['联系人', data.customer.contactName]);
  push(['电话', data.customer.phone]);
  push(['邮箱', data.customer.email]);
  push(['客户备注', data.customer.remark]);
  push(['导出时间', formatDateTime(data.generatedAt)]);
  push(['导出范围', data.range.label]);
  push([]);

  push(['板块', '单号', '时间', '内容', '数量/金额', '状态', '关联订单', '跟进人', '备注']);
  for (const row of data.inquiries) {
    push([
      '采购询盘',
      row.no,
      formatDate(row.at),
      row.requirement,
      `${row.quantity || '-'} / ${row.quote}`,
      row.status,
      '',
      row.owner,
      row.remark
    ]);
  }
  for (const row of data.purchaseOrders) {
    push([
      '采购订单',
      row.no,
      formatDate(row.orderedAt),
      `${row.product}（${row.supplier || '供应商待定'}）`,
      `${row.quantity || '-'} / ${row.amount}`,
      row.status,
      row.orderNo,
      row.owner,
      row.remark
    ]);
  }
  for (const row of data.logisticsOrders) {
    push([
      '物流订单',
      row.no,
      row.etd ? `ETD ${formatDate(row.etd)}` : '',
      `${row.mode} ${row.origin} → ${row.destination}（${row.forwarder || '货代待定'}）`,
      row.freight,
      row.status,
      row.orderNo,
      row.owner,
      row.remark
    ]);
  }
  for (const row of data.items) {
    push([
      '货物明细',
      row.sku || row.name,
      formatDate(row.updatedAt),
      `${row.name} ${truncate(row.description, 40)}`.trim(),
      `${row.quantity} ${row.unit} / ${row.weight} / ${row.volume}`,
      `${row.orderStatus}｜采购:${row.purchaseStatus}｜物流:${row.logisticsStatus}`,
      row.orderNo,
      row.ownerName,
      [row.remark, row.trackingSummary, row.timeline].filter(Boolean).join(' | ')
    ]);
  }
  for (const row of data.tracking) {
    push([
      '物流轨迹',
      row.logisticsNo,
      formatDateTime(row.at),
      `${row.status} ${row.location} ${row.description}`.trim(),
      '',
      row.status,
      '',
      '',
      row.source
    ]);
  }
  for (const row of data.notes) {
    push(['备注', '', formatDateTime(row.at), row.content, '', row.scope, '', row.author, '']);
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

export function statusToneMaps() {
  return { purchase: PURCHASE_STATUS_TONE, logistics: LOGISTICS_STATUS_TONE };
}
