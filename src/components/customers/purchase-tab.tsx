'use client';

import { useState } from 'react';
import { deleteJson } from '@/lib/client/api';
import { useToast } from '@/components/toast';
import { Badge, ConfirmDialog, EmptyState, SectionCard } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/icon';
import { cn, formatDate, formatRelative, money, truncate } from '@/lib/utils';
import {
  INQUIRY_STATUS_LABELS,
  INQUIRY_STATUS_TONE,
  LOGISTICS_STATUS_LABELS,
  LOGISTICS_STATUS_TONE,
  PURCHASE_STATUS_LABELS,
  PURCHASE_STATUS_TONE,
  QUOTE_STATUS_LABELS,
  SOURCE_LABELS
} from '@/lib/types';
import type { CustomerDetailDTO, InquiryDTO, PurchaseOrderDTO } from '@/types/api';
import { InquiryFormModal, PurchaseFormModal } from './customer-forms';

export function PurchaseTab({
  data,
  canEdit,
  canDelete,
  onChanged,
  onOpenLogistics,
  onOpenOrder
}: {
  data: CustomerDetailDTO;
  canEdit: boolean;
  canDelete: boolean;
  onChanged: () => void;
  onOpenLogistics: () => void;
  onOpenOrder: (orderId: string) => void;
}) {
  const toast = useToast();
  const [inquiryOpen, setInquiryOpen] = useState(false);
  const [editingInquiry, setEditingInquiry] = useState<InquiryDTO | null>(null);
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [editingPurchase, setEditingPurchase] = useState<PurchaseOrderDTO | null>(null);
  const [deleting, setDeleting] = useState<{ type: 'inquiry' | 'purchase'; id: string; label: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const attachableOrders = data.orders
    .filter((order) => !order.purchaseOrder)
    .map((order) => ({ id: order.id, orderNo: order.orderNo, title: order.title }));

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      if (deleting.type === 'inquiry') await deleteJson(`/api/inquiries/${deleting.id}`);
      else await deleteJson(`/api/purchase-orders/${deleting.id}`);
      toast.success('已删除', '删除为软删除，可从版本历史恢复');
      setDeleting(null);
      onChanged();
    } catch (error) {
      toast.error('删除失败', (error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-semibold text-navy-900">采购板块</h2>
          <p className="text-[11.5px] text-navy-500">询盘跟进 → 采购订单 → 自动生成统一订单，供物流关联发货与轨迹。</p>
        </div>
        {canEdit ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                setEditingInquiry(null);
                setInquiryOpen(true);
              }}
            >
              <Icon name="plus" size={14} /> 新增询盘
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setEditingPurchase(null);
                setPurchaseOpen(true);
              }}
            >
              <Icon name="plus" size={14} /> 新建采购订单
            </button>
          </div>
        ) : null}
      </div>

      <SectionCard
        title={
          <span className="flex items-center gap-2">
            询盘记录 <Badge tone="blue">{data.inquiries.length}</Badge>
          </span>
        }
        description="客户当前咨询、询盘时间、来源、产品需求、数量、报价与跟进状态"
        bodyClassName="p-0"
      >
        {data.inquiries.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="暂无询盘"
              description="记录客户咨询的产品需求与报价，成交后可一键生成采购订单。"
              icon="file"
              action={
                canEdit ? (
                  <button type="button" className="btn-copper btn-xs" onClick={() => setInquiryOpen(true)}>
                    新增询盘
                  </button>
                ) : null
              }
            />
          </div>
        ) : (
          <div className="scroll-x">
            <table className="w-full min-w-[980px]">
              <thead>
                <tr>
                  <th className="table-head px-4 py-2.5">询盘 / 时间</th>
                  <th className="table-head px-3 py-2.5">来源</th>
                  <th className="table-head px-3 py-2.5">产品需求</th>
                  <th className="table-head px-3 py-2.5">数量 / 报价</th>
                  <th className="table-head px-3 py-2.5">跟进状态</th>
                  <th className="table-head px-3 py-2.5">跟进人</th>
                  <th className="table-head px-3 py-2.5">下次跟进</th>
                  <th className="table-head px-4 py-2.5 text-right">操作</th>
                </tr>
              </thead>
              <tbody>
                {data.inquiries.map((inquiry) => (
                  <tr key={inquiry.id} className="hover:bg-stone-50/70">
                    <td className="table-cell px-4">
                      <p className="font-mono text-[11px] text-navy-500">{inquiry.inquiryNo}</p>
                      <p className="text-[11px] text-navy-500">{formatDate(inquiry.inquiryAt)}</p>
                      {inquiry.order ? (
                        <button type="button" onClick={() => onOpenOrder(inquiry.order!.id)} className="mt-0.5 inline-flex items-center gap-1 text-[10.5px] text-copper-700 hover:underline">
                          <Icon name="link" size={11} /> {inquiry.order.orderNo}
                        </button>
                      ) : null}
                    </td>
                    <td className="table-cell">
                      <Badge tone="gray">{SOURCE_LABELS[inquiry.source] ?? inquiry.source}</Badge>
                      {inquiry.priority === 'HIGH' ? <Badge tone="red" className="ml-1">高优先</Badge> : null}
                    </td>
                    <td className="table-cell max-w-[320px]">
                      <p className="text-[12.5px] leading-snug text-navy-800">{truncate(inquiry.productRequirement, 110)}</p>
                      {inquiry.remark ? <p className="mt-0.5 text-[10.5px] text-navy-400">{truncate(inquiry.remark, 60)}</p> : null}
                    </td>
                    <td className="table-cell">
                      <p className="text-[12px] text-navy-800">{inquiry.quantity || '—'}</p>
                      <p className="text-[11px] text-navy-500">
                        {inquiry.quotedAmount ? money(inquiry.quotedAmount, inquiry.quotedCurrency) : '未报价'}
                        {inquiry.quoteStatus ? ` · ${QUOTE_STATUS_LABELS[inquiry.quoteStatus] ?? inquiry.quoteStatus}` : ''}
                      </p>
                    </td>
                    <td className="table-cell">
                      <Badge tone={INQUIRY_STATUS_TONE[inquiry.followUpStatus] ?? 'gray'} dot>
                        {INQUIRY_STATUS_LABELS[inquiry.followUpStatus] ?? inquiry.followUpStatus}
                      </Badge>
                    </td>
                    <td className="table-cell text-[12px]">{inquiry.owner?.name ?? '未分配'}</td>
                    <td className="table-cell">
                      <p className="text-[11.5px]">{formatDate(inquiry.nextFollowUpAt)}</p>
                      <p className="text-[10px] text-navy-400">{inquiry.nextFollowUpAt ? formatRelative(inquiry.nextFollowUpAt) : '未设置'}</p>
                    </td>
                    <td className="table-cell px-4 text-right">
                      <div className="flex justify-end gap-1">
                        {canEdit ? (
                          <button
                            type="button"
                            className="btn-ghost btn-xs"
                            onClick={() => {
                              setEditingInquiry(inquiry);
                              setInquiryOpen(true);
                            }}
                          >
                            编辑
                          </button>
                        ) : null}
                        {canDelete ? (
                          <button
                            type="button"
                            className="btn-subtle btn-xs text-red-600 hover:bg-red-50"
                            onClick={() => setDeleting({ type: 'inquiry', id: inquiry.id, label: inquiry.inquiryNo })}
                          >
                            <Icon name="trash" size={12} />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <SectionCard
        title={
          <span className="flex items-center gap-2">
            采购订单 <Badge tone="amber">{data.purchaseOrders.length}</Badge>
          </span>
        }
        description="已合作下单的采购订单与货量记录；关联物流订单后状态自动同步"
        bodyClassName="p-0"
      >
        {data.purchaseOrders.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="暂无采购订单"
              description="创建采购订单会自动生成统一订单主表，物流板块即可挂单发货。"
              icon="package"
              action={
                canEdit ? (
                  <button type="button" className="btn-copper btn-xs" onClick={() => setPurchaseOpen(true)}>
                    新建采购订单
                  </button>
                ) : null
              }
            />
          </div>
        ) : (
          <div className="scroll-x">
            <table className="w-full min-w-[1020px]">
              <thead>
                <tr>
                  <th className="table-head px-4 py-2.5">采购单号 / 日期</th>
                  <th className="table-head px-3 py-2.5">产品 / 供应商</th>
                  <th className="table-head px-3 py-2.5">数量 / 金额</th>
                  <th className="table-head px-3 py-2.5">采购状态</th>
                  <th className="table-head px-3 py-2.5">关联物流（状态互通）</th>
                  <th className="table-head px-3 py-2.5">预计到货</th>
                  <th className="table-head px-4 py-2.5 text-right">操作</th>
                </tr>
              </thead>
              <tbody>
                {data.purchaseOrders.map((purchase) => {
                  const linked = purchase.order?.logisticsOrders ?? [];
                  return (
                    <tr key={purchase.id} className="hover:bg-stone-50/70">
                      <td className="table-cell px-4">
                        <p className="font-mono text-[11.5px] font-medium text-navy-800">{purchase.poNo}</p>
                        <p className="text-[11px] text-navy-500">{formatDate(purchase.orderedAt)}</p>
                        {purchase.order ? (
                          <button type="button" onClick={() => onOpenOrder(purchase.order!.id)} className="mt-0.5 inline-flex items-center gap-1 text-[10.5px] text-copper-700 hover:underline">
                            <Icon name="link" size={11} /> {purchase.order.orderNo}
                          </button>
                        ) : null}
                      </td>
                      <td className="table-cell max-w-[280px]">
                        <p className="text-[12.5px] font-medium text-navy-800">{truncate(purchase.productSummary, 70)}</p>
                        <p className="text-[11px] text-navy-500">{purchase.supplier || '供应商待定'}</p>
                      </td>
                      <td className="table-cell">
                        <p className="text-[12px] text-navy-800">{purchase.quantity || '—'}</p>
                        <p className="text-[11px] text-navy-500">{purchase.amount ? money(purchase.amount, purchase.currency) : '金额待定'}</p>
                      </td>
                      <td className="table-cell">
                        <Badge tone={PURCHASE_STATUS_TONE[purchase.status] ?? 'gray'} dot>
                          {PURCHASE_STATUS_LABELS[purchase.status] ?? purchase.status}
                        </Badge>
                      </td>
                      <td className="table-cell">
                        {linked.length === 0 ? (
                          <button type="button" onClick={onOpenLogistics} className="text-[11px] text-copper-700 hover:underline">
                            去物流板块关联 →
                          </button>
                        ) : (
                          <div className="space-y-1">
                            {linked.map((logistics) => (
                              <div key={logistics.id} className="flex flex-wrap items-center gap-1">
                                <span className="font-mono text-[10.5px] text-navy-600">{logistics.loNo}</span>
                                <Badge tone={LOGISTICS_STATUS_TONE[logistics.status] ?? 'gray'}>
                                  {LOGISTICS_STATUS_LABELS[logistics.status] ?? logistics.status}
                                </Badge>
                                {logistics.trackingEvents?.[0] ? (
                                  <span className="text-[10px] text-navy-400">
                                    {formatDate(logistics.trackingEvents[0].eventAt)} {logistics.trackingEvents[0].location}
                                  </span>
                                ) : null}
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="table-cell">
                        <p className="text-[11.5px]">{formatDate(purchase.expectedAt)}</p>
                        <p className="text-[10px] text-navy-400">{purchase.expectedAt ? formatRelative(purchase.expectedAt) : '未设置'}</p>
                      </td>
                      <td className="table-cell px-4 text-right">
                        <div className="flex justify-end gap-1">
                          {canEdit ? (
                            <button
                              type="button"
                              className="btn-ghost btn-xs"
                              onClick={() => {
                                setEditingPurchase(purchase);
                                setPurchaseOpen(true);
                              }}
                            >
                              编辑
                            </button>
                          ) : null}
                          {canDelete ? (
                            <button
                              type="button"
                              className="btn-subtle btn-xs text-red-600 hover:bg-red-50"
                              onClick={() => setDeleting({ type: 'purchase', id: purchase.id, label: purchase.poNo })}
                            >
                              <Icon name="trash" size={12} />
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <div className={cn('rounded-xl border border-dashed border-stone-300 bg-stone-50/60 px-4 py-3 text-[11.5px] leading-relaxed text-navy-500')}>
        采购与物流通过「统一订单主表 + 关联表」互通：物流更新状态 / 轨迹 / 时间节点 / 备注后，会同步显示在采购订单与客户总览；无需重复录入，状态不会不一致。
      </div>

      <InquiryFormModal
        open={inquiryOpen}
        customerId={data.customer.id}
        initial={editingInquiry}
        onClose={() => {
          setInquiryOpen(false);
          setEditingInquiry(null);
        }}
        onSaved={onChanged}
      />
      <PurchaseFormModal
        open={purchaseOpen}
        customerId={data.customer.id}
        initial={editingPurchase}
        orders={attachableOrders}
        onClose={() => {
          setPurchaseOpen(false);
          setEditingPurchase(null);
        }}
        onSaved={onChanged}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        title="确认删除？"
        message={
          <>
            将删除 <span className="font-mono font-medium">{deleting?.label}</span>。所有删除均为软删除，并会记录审计日志与版本快照，可在版本历史中恢复。
          </>
        }
        confirmText="删除"
        danger
        loading={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
