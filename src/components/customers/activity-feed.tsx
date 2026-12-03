'use client';

import { useMemo, useState } from 'react';
import { Badge, EmptyState, SectionCard } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/icon';
import { AUDIT_ACTION_LABELS, ENTITY_LABELS } from '@/lib/types';
import { cn, formatDateTime, formatRelative } from '@/lib/utils';
import type { VersionDTO } from '@/types/api';
import { useI18n } from '@/components/i18n-provider';

const FIELD_LABELS: Record<string, [string, string]> = {
  name: ['名称', 'Name'],
  company: ['公司', 'Company'],
  contactName: ['联系人', 'Contact'],
  phone: ['电话', 'Phone'],
  email: ['邮箱', 'Email'],
  wechat: ['微信', 'WeChat'],
  country: ['国家/地区', 'Country'],
  address: ['地址', 'Address'],
  source: ['来源', 'Source'],
  tags: ['标签', 'Tags'],
  level: ['客户等级', 'Level'],
  status: ['状态', 'Status'],
  remark: ['备注', 'Remark'],
  ownerId: ['负责人', 'Owner'],
  lastFollowUpAt: ['最后跟进', 'Last follow-up'],
  nextFollowUpAt: ['下次跟进', 'Next follow-up'],
  productRequirement: ['产品需求', 'Requirement'],
  quantity: ['数量', 'Quantity'],
  targetPrice: ['目标价', 'Target price'],
  quotedAmount: ['报价金额', 'Quoted amount'],
  quotedCurrency: ['报价币种', 'Quote currency'],
  quoteStatus: ['报价状态', 'Quote status'],
  followUpStatus: ['跟进状态', 'Follow-up status'],
  priority: ['优先级', 'Priority'],
  amount: ['金额', 'Amount'],
  currency: ['币种', 'Currency'],
  supplier: ['供应商', 'Supplier'],
  productSummary: ['产品概述', 'Product'],
  orderedAt: ['下单日期', 'Order date'],
  expectedAt: ['预计到货', 'Expected date'],
  orderMasterId: ['统一订单', 'Unified order'],
  mode: ['运输方式', 'Mode'],
  origin: ['起运地', 'Origin'],
  destination: ['目的地', 'Destination'],
  forwarder: ['货代', 'Forwarder'],
  freightCost: ['运费', 'Freight'],
  etd: ['ETD', 'ETD'],
  eta: ['ETA', 'ETA'],
  containerNo: ['柜号', 'Container'],
  blNo: ['提单号', 'B/L'],
  trackingNo: ['追踪号', 'Tracking no.'],
  trackingUrl: ['跟踪链接', 'Tracking link'],
  eventAt: ['时间节点', 'Event time'],
  location: ['地点', 'Location'],
  description: ['描述', 'Description'],
  isMilestone: ['关键节点', 'Milestone'],
  content: ['内容', 'Content'],
  scope: ['归属', 'Scope'],
  totalAmount: ['订单金额', 'Order amount'],
  title: ['标题', 'Title'],
  orderDate: ['订单日期', 'Order date'],
  promisedDate: ['承诺交期', 'Promised date'],
  unitWeightKg: ['单件重量', 'Unit weight'],
  totalWeightKg: ['总重量', 'Total weight'],
  volumeCbm: ['体积', 'Volume'],
  packageCount: ['件数', 'Packages'],
  declaredValue: ['货值', 'Declared value'],
  hsCode: ['HS 编码', 'HS code'],
  sku: ['SKU', 'SKU'],
  isActive: ['启用状态', 'Active'],
  role: ['角色', 'Role'],
  isDraft: ['草稿', 'Draft']
};

const ACTION_TONE: Record<string, 'gray' | 'blue' | 'green' | 'red' | 'amber' | 'copper' | 'violet'> = {
  CREATE: 'green',
  UPDATE: 'blue',
  DELETE: 'red',
  STATUS_CHANGE: 'amber',
  RESTORE: 'violet',
  UPLOAD: 'copper',
  EXPORT: 'gray',
  LINK: 'violet',
  UNLINK: 'gray',
  COMPLETE: 'green'
};

const ACTION_EN: Record<string, string> = {
  CREATE: 'Created',
  UPDATE: 'Updated',
  DELETE: 'Deleted',
  STATUS_CHANGE: 'Status change',
  RESTORE: 'Restored',
  UPLOAD: 'Uploaded',
  EXPORT: 'Exported',
  LINK: 'Linked',
  UNLINK: 'Unlinked',
  COMPLETE: 'Completed',
  IMPORT: 'Imported',
  LOGIN: 'Signed in'
};

const ENTITY_EN: Record<string, string> = {
  CUSTOMER: 'Customer',
  INQUIRY: 'Inquiry',
  PURCHASE_ORDER: 'Purchase order',
  LOGISTICS_ORDER: 'Logistics order',
  ORDER: 'Unified order',
  ORDER_ITEM: 'Cargo item',
  TRACKING_EVENT: 'Tracking event',
  NOTE: 'Note',
  ATTACHMENT: 'Attachment',
  SHIPMENT: 'Shipment'
};

interface Change {
  field: string;
  before: string;
  after: string;
}

function parseChanges(diffJson: string | null): Change[] {
  if (!diffJson) return [];
  try {
    const parsed = JSON.parse(diffJson) as Record<string, { from?: unknown; to?: unknown }>;
    return Object.entries(parsed)
      .slice(0, 12)
      .map(([field, value]) => ({
        field,
        before: value.from === null || value.from === undefined ? '—' : String(value.from),
        after: value.to === null || value.to === undefined ? '—' : String(value.to)
      }));
  } catch {
    return [];
  }
}

/**
 * "Who changed what" feed for a customer. Fed by the same version snapshots the
 * restore feature uses, so every entry is both human-readable and reversible.
 */
export function ActivityFeed({ versions }: { versions: VersionDTO[] }) {
  const { locale } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const items = useMemo(() => (expanded ? versions : versions.slice(0, 12)), [versions, expanded]);

  const fieldLabel = (field: string) => {
    const entry = FIELD_LABELS[field];
    if (entry) return locale === 'en' ? entry[1] : entry[0];
    return field;
  };

  return (
    <SectionCard
      title={
        <span className="flex items-center gap-2">
          更新动态
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
            实时同步
          </span>
        </span>
      }
      description="谁在什么时候改了哪些字段（前 → 后）；其他同事打开同一客户即可看到同样的记录。"
      actions={versions.length > 12 ? (
        <button type="button" className="btn-ghost btn-xs" onClick={() => setExpanded((value) => !value)}>
          {expanded ? '收起' : `展开全部 ${versions.length} 条`}
        </button>
      ) : undefined}
      bodyClassName="p-0"
    >
      {versions.length === 0 ? (
        <div className="p-4">
          <EmptyState title="暂无动态" description="保存客户资料、订单、轨迹或备注后，这里会出现操作人与变更内容。" icon="history" />
        </div>
      ) : (
        <ul className="divide-y divide-stone-200/70">
          {items.map((version) => {
            const changes = parseChanges(version.diffJson);
            const actor = version.createdBy?.name ?? (locale === 'en' ? 'System' : '系统');
            const action =
              locale === 'en' ? ACTION_EN[version.action] ?? version.action : AUDIT_ACTION_LABELS[version.action] ?? version.action;
            const entity =
              locale === 'en' ? ENTITY_EN[version.entityType] ?? version.entityType : ENTITY_LABELS[version.entityType] ?? version.entityType;
            return (
              <li key={version.id} className="flex gap-3 px-5 py-3.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy-50 text-[11px] font-semibold text-navy-700">
                  {actor.slice(0, 1)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[12.5px] font-medium text-navy-900">{actor}</span>
                    <Badge tone={ACTION_TONE[version.action] ?? 'gray'}>{action}</Badge>
                    <span className="text-[12px] text-navy-600">{entity}</span>
                    <span className="text-[10.5px] text-navy-400">v{version.version}</span>
                    <span className="ml-auto text-[10.5px] text-navy-400" title={formatDateTime(version.createdAt)}>
                      {formatRelative(version.createdAt)}
                    </span>
                  </div>
                  {changes.length === 0 ? (
                    <p className="mt-0.5 text-[11.5px] text-navy-500">
                      {version.entityType === 'CUSTOMER' ? '客户资料变更' : '记录变更'}
                    </p>
                  ) : (
                    <ul className="mt-1 space-y-0.5">
                      {changes.slice(0, 5).map((change) => (
                        <li key={`${version.id}-${change.field}`} className="flex flex-wrap items-baseline gap-1 text-[11.5px] text-navy-600">
                          <span className="font-medium text-navy-700">{fieldLabel(change.field)}</span>
                          <span className="text-navy-400">:</span>
                          <span className="rounded bg-red-50 px-1 text-red-700 line-through decoration-red-300">{change.before.slice(0, 60)}</span>
                          <Icon name="arrowRight" size={11} className="text-navy-300" />
                          <span className="rounded bg-emerald-50 px-1 text-emerald-700">{change.after.slice(0, 60)}</span>
                        </li>
                      ))}
                      {changes.length > 5 ? <li className="text-[10.5px] text-navy-400">…另有 {changes.length - 5} 个字段变更</li> : null}
                    </ul>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}
