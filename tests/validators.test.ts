import { describe, expect, it } from 'vitest';
import {
  customerCreateSchema,
  inquiryCreateSchema,
  loginSchema,
  orderItemCreateSchema,
  registerSchema,
  trackingCreateSchema
} from '@/lib/validators';

describe('表单校验', () => {
  it('客户必填名称，其余字段有合理默认值', () => {
    const parsed = customerCreateSchema.parse({ name: '  澳美精品家居  ' });
    expect(parsed.name).toBe('澳美精品家居');
    expect(parsed.level).toBe('B');
    expect(parsed.source).toBe('REFERRAL');
    expect(parsed.status).toBe('ACTIVE');
    expect(parsed.tags).toEqual([]);
  });

  it('拒绝空客户名与非法邮箱', () => {
    expect(customerCreateSchema.safeParse({ name: '   ' }).success).toBe(false);
    expect(customerCreateSchema.safeParse({ name: 'A', email: 'not-an-email' }).success).toBe(false);
  });

  it('询盘必须填写产品需求，默认状态为新询盘', () => {
    expect(inquiryCreateSchema.safeParse({ productRequirement: '' }).success).toBe(false);
    const parsed = inquiryCreateSchema.parse({ productRequirement: '胡桃木餐桌 120 张' });
    expect(parsed.followUpStatus).toBe('NEW');
    expect(parsed.quoteStatus).toBe('PENDING');
    expect(parsed.quotedCurrency).toBe('USD');
  });

  it('金额字段接受字符串数字并转成 number / null', () => {
    const parsed = inquiryCreateSchema.parse({ productRequirement: 'x', quotedAmount: '45600.5', targetPrice: '' });
    expect(parsed.quotedAmount).toBe(45600.5);
    expect(parsed.targetPrice).toBeNull();
  });

  it('货物数量必须大于 0', () => {
    expect(orderItemCreateSchema.safeParse({ name: '餐桌', quantity: 0 }).success).toBe(false);
    const parsed = orderItemCreateSchema.parse({ name: '餐桌', quantity: '12' });
    expect(parsed.quantity).toBe(12);
    expect(parsed.unit).toBe('PCS');
  });

  it('轨迹描述必填', () => {
    expect(trackingCreateSchema.safeParse({ description: '' }).success).toBe(false);
    const parsed = trackingCreateSchema.parse({ description: '船舶离港' });
    expect(parsed.status).toBe('IN_TRANSIT');
    expect(parsed.source).toBe('MANUAL');
  });

  it('登录与注册的密码规则', () => {
    expect(loginSchema.safeParse({ account: '', password: 'GlobalVertical' }).success).toBe(false);
    expect(loginSchema.safeParse({ account: 'GlobalVertical', password: '' }).success).toBe(false);
    expect(loginSchema.safeParse({ account: 'GlobalVertical', password: 'GlobalVertical' }).success).toBe(true);
    expect(registerSchema.safeParse({ name: '李婷', email: 'a@b.co', password: 'short' }).success).toBe(false);
    expect(registerSchema.safeParse({ name: '李婷', email: 'a@b.co', password: 'longenough1' }).success).toBe(true);
  });
});
