import { describe, expect, it } from 'vitest';
import { diffObjects, serialize } from '@/lib/audit';

describe('版本快照与差异', () => {
  it('Date 被序列化为 ISO 字符串，便于长期保存', () => {
    const json = serialize({ id: 'x', createdAt: new Date('2026-11-27T02:00:00.000Z') });
    expect(json).toContain('2026-11-27T02:00:00.000Z');
    expect(typeof JSON.parse(json).createdAt).toBe('string');
  });

  it('只记录真正变化的字段', () => {
    const before = { id: 'p1', status: 'CONFIRMED', amount: 100, remark: '', nested: { a: 1 } };
    const after = { id: 'p1', status: 'PRODUCTION', amount: 100, remark: '已付定金', nested: { a: 1 } };
    const diff = diffObjects(before, after);
    expect(Object.keys(diff).sort()).toEqual(['remark', 'status']);
    expect(diff.status).toEqual({ from: 'CONFIRMED', to: 'PRODUCTION' });
  });

  it('忽略 updatedAt 噪声', () => {
    const diff = diffObjects({ updatedAt: '2026-01-01', amount: 1 }, { updatedAt: '2026-02-02', amount: 1 });
    expect(diff).toEqual({});
  });

  it('对象值按 JSON 比较，Date 按时间比较', () => {
    const diff = diffObjects(
      { tags: ['a', 'b'], next: new Date('2026-01-01T00:00:00Z') },
      { tags: ['a', 'b'], next: new Date('2026-01-02T00:00:00Z') }
    );
    expect(diff.tags).toBeUndefined();
    expect(diff.next).toBeDefined();
  });

  it('非对象输入返回空差异而不是抛错', () => {
    expect(diffObjects(null, { a: 1 })).toEqual({});
    expect(diffObjects('x', 2)).toEqual({});
  });

  it('null 与 undefined 视为等价快照值', () => {
    const diff = diffObjects({ remark: null }, { remark: undefined });
    expect(diff.remark).toBeUndefined();
  });
});
