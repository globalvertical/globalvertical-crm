import { prisma } from './prisma';

type DelegateName = 'customer' | 'inquiry' | 'purchaseOrder' | 'logisticsOrder' | 'orderMaster' | 'shipment';

/** Sequential business codes with a uniqueness probe (collision-safe). */
export async function nextCode(delegate: DelegateName, prefix: string, options: { pad?: number; field?: string; year?: boolean } = {}) {
  const pad = options.pad ?? 4;
  const field = options.field ?? 'code';
  const year = options.year ? `${new Date().getFullYear()}-` : '';
  const model = (prisma as unknown as Record<string, any>)[delegate];
  const total = await model.count();
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const seq = total + 1 + attempt;
    const code = `${prefix}-${year}${String(seq).padStart(pad, '0')}`;
    const exists = await model.findFirst({ where: { [field]: code }, select: { id: true } });
    if (!exists) return code;
  }
  return `${prefix}-${year}${Date.now()}`;
}

export async function customerCode(): Promise<string> {
  return nextCode('customer', 'CUS');
}

export async function inquiryCode(): Promise<string> {
  return nextCode('inquiry', 'INQ', { field: 'inquiryNo' });
}

export async function purchaseCode(): Promise<string> {
  return nextCode('purchaseOrder', 'PO', { field: 'poNo', year: true });
}

export async function logisticsCode(): Promise<string> {
  return nextCode('logisticsOrder', 'LO', { field: 'loNo', year: true });
}

export async function orderCode(): Promise<string> {
  return nextCode('orderMaster', 'SO', { field: 'orderNo', year: true });
}

export async function shipmentCode(): Promise<string> {
  return nextCode('shipment', 'SHP', { field: 'shipmentNo', year: true });
}
