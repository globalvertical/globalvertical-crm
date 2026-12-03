import { prisma } from './prisma';
import { dateKey } from './utils';

export interface AppSettings {
  companyName: string;
  companyContact: string;
  pdfFooter: string;
  dailyDigestTime: string;
  digestEnabled: boolean;
  overdueHighlightDays: number;
  wecomWebhook: string;
  dingtalkWebhook: string;
  emailWebhook: string;
  webhookEnabled: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  companyName: 'Global Vertical',
  companyContact: 'Global Vertical · 国际采购与物流',
  pdfFooter: 'Global Vertical · 客户订单信息记录 · 内部资料，请妥善保管',
  dailyDigestTime: '09:00',
  digestEnabled: true,
  overdueHighlightDays: 7,
  wecomWebhook: '',
  dingtalkWebhook: '',
  emailWebhook: '',
  webhookEnabled: false
};

export const SETTINGS_KEY = 'app.settings';

export async function getSettings(): Promise<AppSettings> {
  const row = await prisma.setting.findUnique({ where: { key: SETTINGS_KEY } });
  if (!row) return { ...DEFAULT_SETTINGS };
  try {
    const parsed = JSON.parse(row.value) as Partial<AppSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const current = await getSettings();
  const next: AppSettings = { ...current, ...patch };
  // Webhooks may also be supplied through env vars; explicit settings win.
  if (!next.wecomWebhook && process.env.WECOM_WEBHOOK_URL) next.wecomWebhook = process.env.WECOM_WEBHOOK_URL;
  if (!next.dingtalkWebhook && process.env.DINGTALK_WEBHOOK_URL) next.dingtalkWebhook = process.env.DINGTALK_WEBHOOK_URL;
  if (!next.emailWebhook && process.env.EMAIL_WEBHOOK_URL) next.emailWebhook = process.env.EMAIL_WEBHOOK_URL;

  await prisma.setting.upsert({
    where: { key: SETTINGS_KEY },
    update: { value: JSON.stringify(next) },
    create: { key: SETTINGS_KEY, value: JSON.stringify(next) }
  });
  return next;
}

/** Digest identity — one notification per day, never duplicated. */
export function digestDedupeKey(now: Date = new Date()): string {
  return `daily-digest-${dateKey(now)}`;
}
