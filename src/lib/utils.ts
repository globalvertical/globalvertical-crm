import clsx, { type ClassValue } from 'clsx';

export const APP_TIMEZONE = 'Asia/Shanghai';

export function cn(...inputs: ClassValue[]): string {
  return clsx(inputs);
}

export function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function toJson(value: unknown): string {
  return JSON.stringify(value ?? null);
}

const partsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: APP_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false
});

export function tzParts(date: Date): Record<string, string> {
  const parts = partsFormatter.formatToParts(date);
  const out: Record<string, string> = {};
  for (const p of parts) if (p.type !== 'literal') out[p.type] = p.value;
  return out;
}

/** YYYY-MM-DD in Asia/Shanghai */
export function dateKey(date: Date | string | null | undefined): string {
  if (!date) return '';
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return '';
  const p = tzParts(d);
  return `${p.year}-${p.month}-${p.day}`;
}

export function formatDate(date: Date | string | null | undefined, fallback = '—'): string {
  const key = dateKey(date);
  return key || fallback;
}

export function formatDateTime(date: Date | string | null | undefined, fallback = '—'): string {
  if (!date) return fallback;
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return fallback;
  const p = tzParts(d);
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

export function formatTime(date: Date | string | null | undefined): string {
  if (!date) return '';
  const d = typeof date === 'string' ? new Date(date) : date;
  const p = tzParts(d);
  return `${p.hour}:${p.minute}`;
}

/** "3 天前" / "2 小时后" — coarse but friendly */
export function formatRelative(date: Date | string | null | undefined): string {
  if (!date) return '—';
  const d = typeof date === 'string' ? new Date(date) : date;
  const diffMs = d.getTime() - Date.now();
  const abs = Math.abs(diffMs);
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  let text: string;
  if (abs < minute) text = '刚刚';
  else if (abs < hour) text = `${Math.round(abs / minute)} 分钟`;
  else if (abs < day) text = `${Math.round(abs / hour)} 小时`;
  else if (abs < 30 * day) text = `${Math.round(abs / day)} 天`;
  else if (abs < 365 * day) text = `${Math.round(abs / (30 * day))} 个月`;
  else text = `${Math.round(abs / (365 * day))} 年`;
  if (text === '刚刚') return text;
  return diffMs < 0 ? `${text}前` : `${text}后`;
}

export function startOfDay(date: Date = new Date()): Date {
  const p = tzParts(date);
  return new Date(`${p.year}-${p.month}-${p.day}T00:00:00+08:00`);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

/** Whole days between two instants (b - a), floored at 0. */
export function diffDays(a: Date, b: Date): number {
  return Math.floor((b.getTime() - a.getTime()) / 86_400_000);
}

export function parseDateInput(value: string | null | undefined): Date | null {
  if (!value) return null;
  const raw = String(value).trim();
  if (!raw) return null;
  // date-only input -> noon Asia/Shanghai keeps the calendar day stable
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const d = new Date(`${raw}T12:00:00+08:00`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function money(amount: number | null | undefined, currency = 'USD'): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
  const symbol: Record<string, string> = { USD: '$', CNY: '¥', AUD: 'A$', EUR: '€', GBP: '£', HKD: 'HK$' };
  const value = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);
  return `${symbol[currency] ?? currency + ' '}${value}`;
}

export function num(value: number | null | undefined, digits = 2, fallback = '—'): string {
  if (value === null || value === undefined || Number.isNaN(value)) return fallback;
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }).format(value);
}

export function truncate(text: string, max = 80): string {
  if (!text) return '';
  return text.length <= max ? text : `${text.slice(0, max)}…`;
}

export function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function initials(name: string): string {
  const trimmed = (name || '').trim();
  if (!trimmed) return '?';
  // drop role suffixes such as "Raymond（管理员）" before picking initials
  const base = trimmed.replace(/[（(][^）)]*[）)]/g, '').trim() || trimmed;
  if (/[\u4e00-\u9fa5]/.test(base) && !/[A-Za-z]/.test(base)) return base.slice(-2);
  return base
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('');
}

export function safeFilename(name: string): string {
  return (name || 'file')
    .replace(/[\\/:*?"<>|\r\n]+/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 120);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function unique<T>(items: T[]): T[] {
  return [...new Set(items)];
}

/** Sort helper for date-descending lists */
export function byDateDesc<T extends { createdAt?: Date | string | null }>(a: T, b: T): number {
  return new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime();
}

export function isoOrNull(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

export function rangeLabel(from?: string | null, to?: string | null): string {
  if (!from && !to) return '全部时间';
  return `${from || '最早'} ~ ${to || '至今'}`;
}
