/**
 * Domain vocabulary. The database stores plain strings (SQLite/PostgreSQL
 * portable); every value below is validated by zod at the API boundary and
 * rendered through the label maps in the UI and the PDF exporter.
 */

export const ROLE_KEYS = ['ADMIN', 'PURCHASING', 'LOGISTICS', 'VIEWER'] as const;
export type RoleKey = (typeof ROLE_KEYS)[number];

export const ROLE_LABELS: Record<RoleKey, string> = {
  ADMIN: '管理员',
  PURCHASING: '采购',
  LOGISTICS: '物流',
  VIEWER: '只读访客'
};

export const ROLE_DESCRIPTIONS: Record<RoleKey, string> = {
  ADMIN: '管理全部客户、订单、用户、备份与系统设置',
  PURCHASING: '维护采购板块（询盘、采购订单）并联动物流订单',
  LOGISTICS: '维护物流板块（物流询价、运输、货物、轨迹）',
  VIEWER: '只能搜索与查看，不能做任何修改'
};

export const CUSTOMER_STATUS = ['ACTIVE', 'ARCHIVED'] as const;
export const CUSTOMER_STATUS_LABELS: Record<string, string> = {
  ACTIVE: '合作中',
  ARCHIVED: '已归档'
};

export const CUSTOMER_SOURCES = ['REFERRAL', 'WEBSITE', 'FAIR', 'SOCIAL', 'OUTBOUND', 'OTHER'] as const;
export const SOURCE_LABELS: Record<string, string> = {
  REFERRAL: '老客户转介绍',
  WEBSITE: '官网询盘',
  FAIR: '展会',
  SOCIAL: '社媒/微信',
  OUTBOUND: '主动开发',
  OTHER: '其他',
  EMAIL: '邮件',
  WECHAT: '微信',
  WHATSAPP: 'WhatsApp',
  PHONE: '电话',
  ALIBABA: '阿里国际站'
};

export const CUSTOMER_LEVELS = ['A', 'B', 'C'] as const;
export const LEVEL_LABELS: Record<string, string> = { A: 'A 类重点', B: 'B 类常规', C: 'C 类观察' };

/** 询盘跟进状态 */
export const INQUIRY_STATUSES = ['NEW', 'CONTACTED', 'QUOTED', 'NEGOTIATING', 'WON', 'LOST', 'DROPPED'] as const;
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];
export const INQUIRY_STATUS_LABELS: Record<string, string> = {
  NEW: '新询盘',
  CONTACTED: '已联系',
  QUOTED: '已报价',
  NEGOTIATING: '谈判中',
  WON: '已成交',
  LOST: '已丢单',
  DROPPED: '已搁置'
};

/** 报价状态 */
export const QUOTE_STATUSES = ['PENDING', 'QUOTED', 'ACCEPTED', 'REJECTED', 'EXPIRED'] as const;
export const QUOTE_STATUS_LABELS: Record<string, string> = {
  PENDING: '待报价',
  QUOTED: '已报价',
  ACCEPTED: '已接受',
  REJECTED: '已拒绝',
  EXPIRED: '已过期'
};

/** 采购订单状态 */
export const PURCHASE_STATUSES = ['DRAFT', 'CONFIRMED', 'PRODUCTION', 'READY', 'SHIPPED', 'COMPLETED', 'CANCELLED'] as const;
export type PurchaseStatus = (typeof PURCHASE_STATUSES)[number];
export const PURCHASE_STATUS_LABELS: Record<string, string> = {
  DRAFT: '草稿',
  CONFIRMED: '已确认',
  PRODUCTION: '生产中',
  READY: '待发运',
  SHIPPED: '已发运',
  COMPLETED: '已完成',
  CANCELLED: '已取消'
};

/** 物流订单状态 */
export const LOGISTICS_STATUSES = [
  'INQUIRY',
  'QUOTED',
  'BOOKED',
  'PICKED_UP',
  'IN_TRANSIT',
  'ARRIVED',
  'CUSTOMS',
  'DELIVERED',
  'COMPLETED',
  'CANCELLED'
] as const;
export type LogisticsStatus = (typeof LOGISTICS_STATUSES)[number];
export const LOGISTICS_STATUS_LABELS: Record<string, string> = {
  INQUIRY: '物流询价',
  QUOTED: '已报运费',
  BOOKED: '已订舱',
  PICKED_UP: '已提货',
  IN_TRANSIT: '运输中',
  ARRIVED: '已到港',
  CUSTOMS: '清关中',
  DELIVERED: '已派送',
  COMPLETED: '已完成',
  CANCELLED: '已取消'
};

/** 统一订单主表状态 */
export const ORDER_STATUSES = [
  'DRAFT',
  'CONFIRMED',
  'IN_PRODUCTION',
  'READY_TO_SHIP',
  'IN_TRANSIT',
  'ARRIVED',
  'DELIVERED',
  'COMPLETED',
  'CANCELLED'
] as const;
export const ORDER_STATUS_LABELS: Record<string, string> = {
  DRAFT: '草稿',
  CONFIRMED: '已确认',
  IN_PRODUCTION: '生产中',
  READY_TO_SHIP: '待发运',
  IN_TRANSIT: '在途',
  ARRIVED: '已到港',
  DELIVERED: '已签收',
  COMPLETED: '已完成',
  CANCELLED: '已取消'
};

/** 运输方式 */
export const TRANSPORT_MODES = ['SEA', 'AIR', 'EXPRESS', 'RAIL', 'ROAD'] as const;
export const TRANSPORT_MODE_LABELS: Record<string, string> = {
  SEA: '海运',
  AIR: '空运',
  EXPRESS: '快递',
  RAIL: '铁路',
  ROAD: '陆运'
};

/** 轨迹节点类型 */
export const TRACKING_STATUSES = [
  'INFO',
  'PICKED_UP',
  'DEPARTED',
  'IN_TRANSIT',
  'ARRIVED',
  'CUSTOMS_CLEARED',
  'DELIVERED',
  'EXCEPTION'
] as const;
export const TRACKING_STATUS_LABELS: Record<string, string> = {
  INFO: '信息更新',
  PICKED_UP: '已提货',
  DEPARTED: '已离港',
  IN_TRANSIT: '在途',
  ARRIVED: '已到港',
  CUSTOMS_CLEARED: '已清关',
  DELIVERED: '已签收',
  EXCEPTION: '异常'
};

/** 跟进任务状态 */
export const TASK_STATUSES = ['PENDING', 'DONE', 'SNOOZED', 'CANCELLED'] as const;
export const TASK_STATUS_LABELS: Record<string, string> = {
  PENDING: '待跟进',
  DONE: '已完成',
  SNOOZED: '已延后',
  CANCELLED: '已取消'
};

export const NOTE_SCOPES = ['CUSTOMER', 'PURCHASE', 'LOGISTICS', 'ORDER'] as const;
export const NOTE_SCOPE_LABELS: Record<string, string> = {
  CUSTOMER: '客户总览',
  PURCHASE: '采购备注',
  LOGISTICS: '物流备注',
  ORDER: '订单备注'
};

export const ENTITY_TYPES = [
  'CUSTOMER',
  'INQUIRY',
  'PURCHASE_ORDER',
  'LOGISTICS_ORDER',
  'ORDER',
  'ORDER_ITEM',
  'TRACKING_EVENT',
  'NOTE',
  'ATTACHMENT',
  'SHIPMENT'
] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];

export const ENTITY_LABELS: Record<string, string> = {
  CUSTOMER: '客户',
  INQUIRY: '询盘',
  PURCHASE_ORDER: '采购订单',
  LOGISTICS_ORDER: '物流订单',
  ORDER: '统一订单',
  ORDER_ITEM: '货物',
  TRACKING_EVENT: '轨迹节点',
  NOTE: '备注',
  ATTACHMENT: '附件',
  SHIPMENT: '运输批次'
};

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  CREATE: '新增',
  UPDATE: '编辑',
  DELETE: '删除',
  RESTORE: '恢复',
  STATUS_CHANGE: '状态变更',
  UPLOAD: '上传',
  EXPORT: '导出',
  LOGIN: '登录',
  BACKUP: '备份',
  IMPORT: '导入',
  LINK: '关联',
  UNLINK: '解除关联',
  COMPLETE: '完成'
};

export const TASK_CHANNELS = ['WEB', 'EMAIL', 'WECOM', 'DINGTALK', 'PHONE'] as const;
export const TASK_CHANNEL_LABELS: Record<string, string> = {
  WEB: '站内',
  EMAIL: '邮件',
  WECOM: '企业微信',
  DINGTALK: '钉钉',
  PHONE: '电话'
};

/** 艾宾浩斯式默认跟进节奏（天） */
export const DEFAULT_FOLLOWUP_DAYS = [1, 2, 4, 7] as const;
/** 超过该天数未跟进 = 高逾期 */
export const HIGH_OVERDUE_DAYS = 7;

/** 统一状态色板（Tailwind class fragments） */
export type Tone = 'gray' | 'blue' | 'amber' | 'green' | 'red' | 'copper' | 'violet';

export const INQUIRY_STATUS_TONE: Record<string, Tone> = {
  NEW: 'blue',
  CONTACTED: 'violet',
  QUOTED: 'amber',
  NEGOTIATING: 'copper',
  WON: 'green',
  LOST: 'red',
  DROPPED: 'gray'
};

export const PURCHASE_STATUS_TONE: Record<string, Tone> = {
  DRAFT: 'gray',
  CONFIRMED: 'blue',
  PRODUCTION: 'amber',
  READY: 'violet',
  SHIPPED: 'copper',
  COMPLETED: 'green',
  CANCELLED: 'red'
};

export const LOGISTICS_STATUS_TONE: Record<string, Tone> = {
  INQUIRY: 'gray',
  QUOTED: 'blue',
  BOOKED: 'violet',
  PICKED_UP: 'copper',
  IN_TRANSIT: 'amber',
  ARRIVED: 'violet',
  CUSTOMS: 'amber',
  DELIVERED: 'green',
  COMPLETED: 'green',
  CANCELLED: 'red'
};

export const ORDER_STATUS_TONE: Record<string, Tone> = {
  DRAFT: 'gray',
  CONFIRMED: 'blue',
  IN_PRODUCTION: 'amber',
  READY_TO_SHIP: 'violet',
  IN_TRANSIT: 'amber',
  ARRIVED: 'violet',
  DELIVERED: 'green',
  COMPLETED: 'green',
  CANCELLED: 'red'
};

export const TRACKING_STATUS_TONE: Record<string, Tone> = {
  INFO: 'gray',
  PICKED_UP: 'blue',
  DEPARTED: 'copper',
  IN_TRANSIT: 'amber',
  ARRIVED: 'violet',
  CUSTOMS_CLEARED: 'violet',
  DELIVERED: 'green',
  EXCEPTION: 'red'
};

export function labelOf(map: Record<string, string>, key: string | null | undefined, fallback = '—'): string {
  if (!key) return fallback;
  return map[key] ?? key;
}
