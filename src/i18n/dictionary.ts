/**
 * Copy deck for the runtime language switch.
 *
 * The Chinese UI strings are the keys. `zh-en.json` is the complete English
 * translation; `PATTERNS` cover sentences that interpolate numbers or names at
 * render time (counts, overdue badges, toasts, relative dates).
 */
import raw from './zh-en.json';
import extra from './extra-en.json';

export const ZH_EN: Record<string, string> = { ...(raw as Record<string, string>), ...(extra as Record<string, string>) };

const TERM_EN: Record<string, string> = {
  备注: 'note',
  物流轨迹: 'tracking',
  物流订单: 'logistics order',
  采购订单: 'purchase order',
  订单状态: 'order status',
  客户资料: 'customer profile',
  客户: 'customer',
  询盘: 'inquiry',
  轨迹: 'tracking event',
  货物: 'cargo'
};

type Rule = { pattern: RegExp; render: (...groups: string[]) => string };

const RULES: Rule[] = [
  {
    pattern: /^共\s*(\d+)\s*个客户\s*·\s*逾期客户自动置顶，点击进入采购 \/ 物流双板块。$/,
    render: (n) => `${n} customers · overdue first. Open a customer for the purchasing / logistics boards.`
  },
  {
    pattern: /^今日需跟进\s*(\d+)\s*个\s*·\s*逾期\s*(\d+)\s*个\s*·\s*待处理任务\s*(\d+)\s*条，点击进入提醒中心优先处理。$/,
    render: (a, b, c) => `${a} due today · ${b} overdue · ${c} pending tasks. Open the reminder centre to prioritise.`
  },
  {
    pattern: /^有\s*(\d+)\s*个客户超过\s*(\d+)\s*天未跟进（高逾期\s*(\d+)\s*个）$/,
    render: (n, days, high) => `${n} customers have gone ${days}+ days without follow-up (${high} high overdue)`
  },
  {
    pattern: /^扫描\s*(\d+)\s*个客户，新增\s*(\d+)\s*条任务（幂等，不会重复）$/,
    render: (scanned, created) => `Scanned ${scanned} customers · created ${created} tasks (idempotent)`
  },
  { pattern: /^逾期\s*(\d+)\s*天$/, render: (n) => `${n} days overdue` },
  { pattern: /^已逾期\s*(\d+)\s*天$/, render: (n) => `Overdue by ${n} days` },
  { pattern: /^(\d+)\s*天未跟进$/, render: (n) => `${n} days without follow-up` },
  { pattern: /^第\s*(\d+)\s*天$/, render: (n) => `Day ${n}` },
  { pattern: /^第\s*(\d+)\s*天跟进$/, render: (n) => `Day ${n} follow-up` },
  { pattern: /^(\d+)\s*个节点$/, render: (n) => `${n} events` },
  { pattern: /^(\d+)\s*条任务$/, render: (n) => `${n} tasks` },
  { pattern: /^(\d+)\s*条记录$/, render: (n) => `${n} records` },
  { pattern: /^(\d+)\s*个客户$/, render: (n) => `${n} customers` },
  { pattern: /^(\d+)\s*个$/, render: (n) => `${n}` },
  { pattern: /^(\d+)\s*条$/, render: (n) => `${n} records` },
  { pattern: /^(\d+)\s*项$/, render: (n) => `${n} items` },
  { pattern: /^(\d+)\s*单$/, render: (n) => `${n} orders` },
  { pattern: /^(\d+)\s*张$/, render: (n) => `${n} images` },
  { pattern: /^共\s*(\d+)\s*个客户$/, render: (n) => `${n} customers` },
  { pattern: /^共\s*(\d+)\s*条$/, render: (n) => `${n} records` },
  { pattern: /^共\s*(\d+)\s*个$/, render: (n) => `${n}` },
  { pattern: /^(\d+)\s*天后$/, render: (n) => `in ${n} days` },
  { pattern: /^(\d+)\s*天前$/, render: (n) => `${n} days ago` },
  { pattern: /^(\d+)\s*小时后$/, render: (n) => `in ${n} hours` },
  { pattern: /^(\d+)\s*小时前$/, render: (n) => `${n} hours ago` },
  { pattern: /^(\d+)\s*分钟后$/, render: (n) => `in ${n} minutes` },
  { pattern: /^(\d+)\s*分钟前$/, render: (n) => `${n} minutes ago` },
  { pattern: /^(\d+)\s*个月前$/, render: (n) => `${n} months ago` },
  { pattern: /^(\d+)\s*年后$/, render: (n) => `in ${n} years` },
  { pattern: /^(\d+)\s*年前$/, render: (n) => `${n} years ago` },
  { pattern: /^刚刚$/, render: () => 'just now' },
  {
    pattern: /^(.+?)\s*更新了(备注|物流轨迹|物流订单|采购订单|订单状态|客户资料|客户|询盘|轨迹|货物)$/,
    render: (who, what) => `${who} updated ${TERM_EN[what] ?? what}`
  },
  {
    pattern: /^已为你同步最新数据$/,
    render: () => 'Latest data loaded'
  },
  { pattern: /^延后\s*(\d+)\s*天$/, render: (n) => `Snooze ${n} days` },
  { pattern: /^已延后\s*(\d+)\s*天$/, render: (n) => `Snoozed for ${n} days` },
  { pattern: /^(\d+)\s*个客户逾期$/, render: (n) => `${n} overdue customers` },
  { pattern: /^客户\s*(\d+)\s*个$/, render: (n) => `${n} customers` },
  { pattern: /^(\d+)\s*天$/, render: (n) => `${n} days` },
  { pattern: /^(\d+)\s*小时$/, render: (n) => `${n} hours` },
  { pattern: /^(\d+)\s*分钟$/, render: (n) => `${n} minutes` },
  { pattern: /^(\d+)\s*个月$/, render: (n) => `${n} months` },
  { pattern: /^(\d+)\s*年$/, render: (n) => `${n} years` },
  { pattern: /^展开全部\s*(\d+)\s*条$/, render: (n) => `Show all ${n}` },
  { pattern: /^…另有\s*(\d+)\s*个字段变更$/, render: (n) => `…and ${n} more fields` },
  {
    pattern: /^最近更新\s*(.+?) · (\d+)\s*(天前|小时前|分钟前)$/,
    render: (who, n, unit) => `Last update ${who} · ${n} ${unit === '天前' ? 'days' : unit === '小时前' ? 'hours' : 'minutes'} ago`
  },
  {
    pattern: /^今天需跟进\s*(\d+)\s*个 · 待处理任务\s*(\d+)\s*条，点击进入提醒中心优先处理。$/,
    render: (a, b) => `${a} due today · ${b} pending tasks. Open the reminder centre to prioritise.`
  },
  {
    pattern: /^有\s*(\d+)\s*个客户超过\s*(\d+)\s*天未跟进（高逾期\s*(\d+)\s*个）$/,
    render: (n, days, high) => `${n} customers have gone ${days}+ days without follow-up (${high} high overdue)`
  },
  {
    pattern: /^(\d+)\s*个客户超过\s*(\d+)\s*天未跟进$/,
    render: (n, days) => `${n} customers over ${days} days without follow-up`
  },
  { pattern: /^逾期客户\s*(\d+)\s*个$/, render: (n) => `${n} overdue customers` },
  { pattern: /^今日需跟进\s*(\d+)\s*个$/, render: (n) => `${n} due today` },
  { pattern: /^经营概览 · (.+)$/, render: (date) => `Business overview · ${date}` },
  { pattern: /^金额 (.+)$/, render: (value) => `Amount ${value}` },
  { pattern: /^运费 (.+)$/, render: (value) => `Freight ${value}` },
  { pattern: /^金额合计 (.+)$/, render: (value) => `Total amount ${value}` },
  { pattern: /^运费合计 (.+)$/, render: (value) => `Total freight ${value}` },
  { pattern: /^([ABC]) 类$/, render: (tier) => `${tier} tier` }
];

export function translateDynamic(text: string): string | null {
  for (const rule of RULES) {
    const match = text.match(rule.pattern);
    if (match) return rule.render(...match.slice(1));
  }
  return null;
}

/** Translate one string; returns null when nothing matches (caller keeps original). */
export function translateString(text: string): string | null {
  if (!text) return null;
  const direct = ZH_EN[text];
  if (direct) return direct;
  const dynamic = translateDynamic(text);
  if (dynamic) return dynamic;
  return null;
}

/** English copy for the PDF exporter (server side). */
export function pdfTranslate(text: string): string {
  return ZH_EN[text] ?? translateDynamic(text) ?? text;
}

export const TITLE_EN: Record<string, string> = {
  仪表盘: 'Dashboard',
  客户: 'Customers',
  客户详情: 'Customer',
  订单中心: 'Orders',
  订单详情: 'Order',
  提醒中心: 'Reminders',
  跟进统计: 'Analytics',
  系统设置: 'Settings',
  登录: 'Sign in',
  注册: 'Create account'
};
