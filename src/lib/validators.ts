import { z } from 'zod';
import {
  CUSTOMER_LEVELS,
  CUSTOMER_SOURCES,
  CUSTOMER_STATUS,
  INQUIRY_STATUSES,
  LOGISTICS_STATUSES,
  NOTE_SCOPES,
  ORDER_STATUSES,
  PURCHASE_STATUSES,
  QUOTE_STATUSES,
  TASK_STATUSES,
  TRANSPORT_MODES,
  TRACKING_STATUSES
} from './types';

const trimmed = z.string().trim();
const optionalText = trimmed.max(2000).optional().default('');
const dateish = z
  .union([z.string(), z.null()])
  .optional()
  .transform((v) => (v === '' ? null : v ?? null));

const nullableNumber = z.preprocess(
  (v) => (v === '' || v === null || v === undefined ? null : v),
  z.coerce.number().finite().nonnegative().nullable()
);

const optionalId = z
  .union([z.string(), z.null()])
  .optional()
  .transform((v) => (v === '' ? null : v ?? null));

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(20)
});

// ---------------------------------------------------------------- auth

export const loginSchema = z.object({
  account: z.string().trim().min(1, '请输入账号'),
  password: z.string().min(1, '请输入密码')
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, '姓名至少 2 个字符').max(50),
  email: z.string().trim().email('请输入合法邮箱'),
  password: z.string().min(8, '密码至少 8 位'),
  inviteCode: z.string().optional().default('')
});

// ------------------------------------------------------------- customers

export const customerCreateSchema = z.object({
  name: z.string().trim().min(1, '客户名称必填').max(120),
  company: optionalText,
  contactName: optionalText,
  phone: optionalText,
  email: z.union([z.string().trim().email('邮箱格式不正确'), z.literal('')]).optional().default(''),
  wechat: optionalText,
  country: optionalText,
  address: optionalText,
  source: z.enum(CUSTOMER_SOURCES).optional().default('REFERRAL'),
  tags: z.array(z.string().trim().max(30)).max(20).optional().default([]),
  level: z.enum(CUSTOMER_LEVELS).optional().default('B'),
  status: z.enum(CUSTOMER_STATUS).optional().default('ACTIVE'),
  remark: optionalText,
  ownerId: optionalId,
  firstInquiryAt: dateish
});

export const customerUpdateSchema = customerCreateSchema.partial().extend({
  tags: z.array(z.string().trim().max(30)).max(20).optional()
});

export const customerQuerySchema = z.object({
  q: z.string().trim().optional().default(''),
  status: z.enum(CUSTOMER_STATUS).optional(),
  overdue: z.enum(['1', '0']).optional(),
  ownerId: z.string().optional(),
  level: z.enum(CUSTOMER_LEVELS).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(20),
  sort: z.enum(['lastFollowUpAt', 'name', 'createdAt', 'nextFollowUpAt']).optional().default('lastFollowUpAt')
});

// --------------------------------------------------------------- inquiries

export const inquiryCreateSchema = z.object({
  inquiryAt: dateish,
  source: z.string().trim().max(30).optional().default('EMAIL'),
  productRequirement: z.string().trim().min(1, '产品需求必填').max(2000),
  quantity: trimmed.max(120).optional().default(''),
  targetPrice: nullableNumber.optional(),
  quotedAmount: nullableNumber.optional(),
  quotedCurrency: z.string().trim().max(8).optional().default('USD'),
  quoteStatus: z.enum(QUOTE_STATUSES).optional().default('PENDING'),
  followUpStatus: z.enum(INQUIRY_STATUSES).optional().default('NEW'),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional().default('MEDIUM'),
  ownerId: optionalId,
  remark: optionalText,
  nextFollowUpAt: dateish
});

export const inquiryUpdateSchema = inquiryCreateSchema.partial();

// ------------------------------------------------------- purchase orders

export const purchaseCreateSchema = z.object({
  productSummary: z.string().trim().min(1, '产品概述必填').max(1000),
  supplier: trimmed.max(160).optional().default(''),
  quantity: trimmed.max(120).optional().default(''),
  amount: nullableNumber.optional(),
  currency: z.string().trim().max(8).optional().default('USD'),
  status: z.enum(PURCHASE_STATUSES).optional().default('CONFIRMED'),
  orderedAt: dateish,
  expectedAt: dateish,
  ownerId: optionalId,
  remark: optionalText,
  /** attach to an existing unified order, otherwise one is created */
  orderMasterId: optionalId,
  orderTitle: trimmed.max(200).optional().default('')
});

export const purchaseUpdateSchema = purchaseCreateSchema.partial();

// ------------------------------------------------------- logistics orders

export const logisticsCreateSchema = z.object({
  mode: z.enum(TRANSPORT_MODES).optional().default('SEA'),
  origin: trimmed.max(160).optional().default(''),
  destination: trimmed.max(160).optional().default(''),
  forwarder: trimmed.max(160).optional().default(''),
  freightCost: nullableNumber.optional(),
  currency: z.string().trim().max(8).optional().default('USD'),
  status: z.enum(LOGISTICS_STATUSES).optional().default('INQUIRY'),
  quoteNo: trimmed.max(60).optional().default(''),
  etd: dateish,
  eta: dateish,
  actualArrival: dateish,
  containerNo: trimmed.max(60).optional().default(''),
  blNo: trimmed.max(60).optional().default(''),
  trackingNo: trimmed.max(80).optional().default(''),
  trackingUrl: trimmed.max(500).optional().default(''),
  ownerId: optionalId,
  remark: optionalText,
  orderMasterId: optionalId
});

export const logisticsUpdateSchema = logisticsCreateSchema.partial();

// -------------------------------------------------------------- orders

export const orderCreateSchema = z.object({
  title: trimmed.max(200).optional().default(''),
  status: z.enum(ORDER_STATUSES).optional().default('CONFIRMED'),
  totalAmount: nullableNumber.optional(),
  currency: z.string().trim().max(8).optional().default('USD'),
  orderDate: dateish,
  promisedDate: dateish,
  ownerId: optionalId,
  remark: optionalText
});

export const orderUpdateSchema = orderCreateSchema.partial();

export const orderItemCreateSchema = z.object({
  name: z.string().trim().min(1, '品名必填').max(200),
  description: optionalText,
  sku: trimmed.max(60).optional().default(''),
  quantity: z.coerce.number().positive('数量必须大于 0').optional().default(1),
  unit: trimmed.max(20).optional().default('PCS'),
  unitWeightKg: nullableNumber.optional(),
  totalWeightKg: nullableNumber.optional(),
  volumeCbm: nullableNumber.optional(),
  packageCount: z.preprocess((v) => (v === '' || v === null || v === undefined ? null : v), z.coerce.number().int().nonnegative().nullable()).optional(),
  declaredValue: nullableNumber.optional(),
  currency: z.string().trim().max(8).optional().default('USD'),
  hsCode: trimmed.max(30).optional().default(''),
  imageUrl: trimmed.max(600).optional().default(''),
  remark: optionalText,
  orderMasterId: optionalId,
  purchaseOrderId: optionalId,
  logisticsOrderId: optionalId
});

export const orderItemUpdateSchema = orderItemCreateSchema.partial();

// ------------------------------------------------------------- tracking

export const trackingCreateSchema = z.object({
  eventAt: dateish,
  status: z.enum(TRACKING_STATUSES).optional().default('IN_TRANSIT'),
  location: trimmed.max(160).optional().default(''),
  description: z.string().trim().min(1, '轨迹描述必填').max(1000),
  source: z.enum(['MANUAL', 'CARRIER', 'WEBHOOK', 'SYSTEM']).optional().default('MANUAL'),
  isMilestone: z.boolean().optional().default(false),
  shipmentId: optionalId
});

export const trackingUpdateSchema = trackingCreateSchema.partial();

// ---------------------------------------------------------------- notes

export const noteCreateSchema = z.object({
  customerId: z.string().trim().min(1),
  content: z.string().trim().min(1, '备注内容不能为空').max(5000),
  scope: z.enum(NOTE_SCOPES).optional().default('CUSTOMER'),
  orderMasterId: optionalId,
  isDraft: z.boolean().optional().default(false)
});

export const noteUpdateSchema = z.object({
  content: z.string().trim().min(1).max(5000).optional(),
  isDraft: z.boolean().optional()
});

export const noteDraftSchema = z.object({
  customerId: z.string().trim().min(1),
  scope: z.enum(NOTE_SCOPES).optional().default('CUSTOMER'),
  orderMasterId: optionalId,
  content: z.string().max(5000).optional().default('')
});

// ---------------------------------------------------------------- links

export const linkCreateSchema = z.object({
  customerId: z.string().trim().min(1),
  fromType: z.enum(['PURCHASE', 'LOGISTICS', 'ORDER']),
  fromId: z.string().trim().min(1),
  toType: z.enum(['PURCHASE', 'LOGISTICS', 'ORDER']),
  toId: z.string().trim().min(1),
  relationType: z.enum(['FULFILLMENT', 'PARTIAL', 'SPLIT', 'REFERENCE']).optional().default('FULFILLMENT'),
  note: optionalText
});

// ---------------------------------------------------------------- users

export const userCreateSchema = z.object({
  name: z.string().trim().min(2).max(50),
  email: z.string().trim().email(),
  password: z.string().min(8, '密码至少 8 位'),
  role: z.enum(['ADMIN', 'PURCHASING', 'LOGISTICS', 'VIEWER']),
  phone: optionalText,
  jobTitle: optionalText
});

export const userUpdateSchema = z.object({
  name: z.string().trim().min(2).max(50).optional(),
  password: z.string().min(8).optional(),
  role: z.enum(['ADMIN', 'PURCHASING', 'LOGISTICS', 'VIEWER']).optional(),
  isActive: z.boolean().optional(),
  phone: trimmed.max(40).optional(),
  jobTitle: trimmed.max(80).optional()
});

// ------------------------------------------------------------- settings

export const settingsUpdateSchema = z.object({
  companyName: z.string().trim().max(120).optional(),
  companyContact: z.string().trim().max(200).optional(),
  pdfFooter: z.string().trim().max(300).optional(),
  dailyDigestTime: z.string().regex(/^\d{2}:\d{2}$/, '时间格式 HH:mm').optional(),
  digestEnabled: z.boolean().optional(),
  overdueHighlightDays: z.coerce.number().int().min(1).max(60).optional(),
  wecomWebhook: z.string().trim().max(500).optional(),
  dingtalkWebhook: z.string().trim().max(500).optional(),
  emailWebhook: z.string().trim().max(500).optional(),
  webhookEnabled: z.boolean().optional()
});

export const followUpRuleSchema = z.object({
  rules: z
    .array(
      z.object({
        day: z.coerce.number().int().min(0).max(120),
        label: z.string().trim().min(1).max(60),
        template: z.string().trim().max(300).optional().default(''),
        isActive: z.boolean().optional().default(true)
      })
    )
    .min(1, '至少保留一条提醒规则')
    .max(12)
});

// ------------------------------------------------------------- reminders

export const reminderUpdateSchema = z.object({
  status: z.enum(TASK_STATUSES).optional(),
  note: trimmed.max(500).optional(),
  snoozeDays: z.coerce.number().int().min(1).max(60).optional()
});

// ---------------------------------------------------------------- push

export const pushSubscribeSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) })
});

export const pushUnsubscribeSchema = z.object({ endpoint: z.string().url() });

// --------------------------------------------------------------- backup

export const backupCreateSchema = z.object({
  note: z.string().trim().max(200).optional().default(''),
  trigger: z.enum(['MANUAL', 'CRON']).optional().default('MANUAL')
});

export const backupRestoreSchema = z.object({
  filename: z.string().trim().min(1),
  confirm: z.literal('RESTORE', { errorMap: () => ({ message: '请输入 RESTORE 以确认恢复操作' }) })
});

// -------------------------------------------------------------- exports

export const exportQuerySchema = z.object({
  from: z.string().optional().default(''),
  to: z.string().optional().default(''),
  scope: z.enum(['all', 'purchase', 'logistics']).optional().default('all')
});

export type CustomerCreateInput = z.infer<typeof customerCreateSchema>;
export type InquiryCreateInput = z.infer<typeof inquiryCreateSchema>;
export type PurchaseCreateInput = z.infer<typeof purchaseCreateSchema>;
export type LogisticsCreateInput = z.infer<typeof logisticsCreateSchema>;
export type OrderItemCreateInput = z.infer<typeof orderItemCreateSchema>;
export type TrackingCreateInput = z.infer<typeof trackingCreateSchema>;
