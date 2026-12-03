import { describe, expect, it } from 'vitest';
import {
  computeDueDates,
  computeNextFollowUp,
  isHighOverdue,
  overdueDaysFor,
  scheduleBase,
  snoozeUntil
} from '@/lib/followup';
import { dateKey } from '@/lib/utils';

const DAY = 86_400_000;
const base = new Date('2026-11-01T12:00:00+08:00');

describe('艾宾浩斯跟进节奏', () => {
  it('按第 1/2/4/7 天生成到期时间，并保持顺序与去重', () => {
    const due = computeDueDates(base, [7, 1, 2, 4, 1]);
    expect(due).toHaveLength(4);
    expect(due.map((date) => dateKey(date))).toEqual(['2026-11-02', '2026-11-03', '2026-11-05', '2026-11-08']);
  });

  it('忽略负数与非数字天数', () => {
    const due = computeDueDates(base, [-1, 1, Number.NaN]);
    expect(due).toHaveLength(1);
    expect(dateKey(due[0])).toBe('2026-11-02');
  });

  it('下一次跟进只取未来的节点', () => {
    const now = new Date(base.getTime() + 2 * DAY);
    const next = computeNextFollowUp(base, [1, 2, 4, 7], now);
    expect(next).not.toBeNull();
    expect(dateKey(next as Date)).toBe('2026-11-05');
  });

  it('全部节点都已过期时没有下次跟进', () => {
    const late = new Date(base.getTime() + 30 * DAY);
    expect(computeNextFollowUp(base, [1, 2, 4, 7], late)).toBeNull();
  });

  it('逾期天数按自然日计算，未来日期为 0', () => {
    expect(overdueDaysFor(new Date(Date.now() - 7 * DAY))).toBeGreaterThanOrEqual(6);
    expect(overdueDaysFor(new Date(Date.now() - 12 * DAY))).toBeGreaterThanOrEqual(11);
    expect(overdueDaysFor(new Date(Date.now() + 3 * DAY))).toBe(0);
    expect(overdueDaysFor(null)).toBe(0);
  });

  it('超过 7 天即高逾期', () => {
    expect(isHighOverdue(7)).toBe(false);
    expect(isHighOverdue(8)).toBe(true);
    expect(isHighOverdue(30)).toBe(true);
  });

  it('以最后跟进时间作为节奏起点，缺失时回落到创建时间', () => {
    const last = new Date('2026-11-10T09:00:00+08:00');
    const created = new Date('2026-10-01T09:00:00+08:00');
    expect(scheduleBase({ lastFollowUpAt: last, createdAt: created })).toEqual(last);
    expect(scheduleBase({ lastFollowUpAt: null, lastContactAt: null, createdAt: created })).toEqual(created);
  });

  it('延后任务落在未来日期的 10:00', () => {
    const until = snoozeUntil(3, base);
    expect(until.getTime()).toBeGreaterThan(base.getTime());
    expect(dateKey(until)).toBe('2026-11-04');
  });
});
