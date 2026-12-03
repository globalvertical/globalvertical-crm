import { describe, expect, it } from 'vitest';
import { deriveOrderStatus } from '@/lib/services/orders';

describe('统一订单状态推导（采购/物流互通）', () => {
  it('采购生产中 + 物流已订舱 → 生产中', () => {
    expect(deriveOrderStatus('PRODUCTION', ['BOOKED'])).toBe('IN_PRODUCTION');
  });

  it('物流在途覆盖采购已确认 → 在途', () => {
    expect(deriveOrderStatus('CONFIRMED', ['IN_TRANSIT'])).toBe('IN_TRANSIT');
  });

  it('采购待发运 + 物流已提货 → 待发运', () => {
    expect(deriveOrderStatus('READY', ['PICKED_UP'])).toBe('READY_TO_SHIP');
  });

  it('物流到港 → 已到港', () => {
    expect(deriveOrderStatus('PRODUCTION', ['ARRIVED'])).toBe('ARRIVED');
  });

  it('清关被视为到港阶段', () => {
    expect(deriveOrderStatus('READY', ['CUSTOMS'])).toBe('ARRIVED');
  });

  it('采购完成 + 物流签收 → 已完成', () => {
    expect(deriveOrderStatus('COMPLETED', ['DELIVERED'])).toBe('COMPLETED');
  });

  it('双方都取消才是取消；一方取消仍按另一方推进', () => {
    expect(deriveOrderStatus('CANCELLED', ['CANCELLED'])).toBe('CANCELLED');
    expect(deriveOrderStatus('CANCELLED', ['IN_TRANSIT'])).toBe('IN_TRANSIT');
  });

  it('没有子单时退回草稿', () => {
    expect(deriveOrderStatus(null, [])).toBe('DRAFT');
  });

  it('未知状态按已确认处理，不会把订单打回草稿', () => {
    expect(deriveOrderStatus('SOMETHING_NEW', [])).toBe('CONFIRMED');
  });
});
