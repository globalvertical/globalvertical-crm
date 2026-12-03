'use client';

import { useState } from 'react';
import { deleteJson, patchJson } from '@/lib/client/api';
import { useToast } from '@/components/toast';
import { Badge, ConfirmDialog, EmptyState, SectionCard } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/icon';
import { cn, formatDate, formatDateTime, money, num, truncate } from '@/lib/utils';
import {
  LOGISTICS_STATUSES,
  LOGISTICS_STATUS_LABELS,
  LOGISTICS_STATUS_TONE,
  PURCHASE_STATUS_LABELS,
  TRACKING_STATUS_LABELS,
  TRACKING_STATUS_TONE,
  TRANSPORT_MODE_LABELS
} from '@/lib/types';
import type { CustomerDetailDTO, LogisticsOrderDTO, OrderItemDTO, TrackingEventDTO } from '@/types/api';
import { LogisticsFormModal } from './customer-forms';
import { ItemFormModal, TrackingFormModal } from './order-forms';

export function LogisticsTab({
  data,
  canEdit,
  canDelete,
  onChanged,
  onOpenOrder
}: {
  data: CustomerDetailDTO;
  canEdit: boolean;
  canDelete: boolean;
  onChanged: () => void;
  onOpenOrder: (orderId: string) => void;
}) {
  const toast = useToast();
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<LogisticsOrderDTO | null>(null);
  const [trackingFor, setTrackingFor] = useState<LogisticsOrderDTO | null>(null);
  const [editingTracking, setEditingTracking] = useState<TrackingEventDTO | null>(null);
  const [itemModal, setItemModal] = useState<{ orderId: string; item?: OrderItemDTO } | null>(null);
  const [deleting, setDeleting] = useState<LogisticsOrderDTO | null>(null);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const orders = data.orders.map((order) => ({ id: order.id, orderNo: order.orderNo, title: order.title }));

  async function quickStatus(order: LogisticsOrderDTO, status: string) {
    if (!canEdit || status === order.status) return;
    try {
      await patchJson(`/api/logistics-orders/${order.id}`, { status });
      toast.success('物流状态已更新', `已自动写入轨迹时间线，并同步采购视图`);
      onChanged();
    } catch (error) {
      toast.error('更新失败', (error as Error).message);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      await deleteJson(`/api/logistics-orders/${deleting.id}`);
      toast.success('物流订单已删除', '已保留审计与版本快照');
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
          <h2 className="text-[15px] font-semibold text-navy-900">物流板块</h2>
          <p className="text-[11.5px] text-navy-500">物流询价、运输方式、起运地/目的地、货代、运费、订单、货物图片、轨迹时间线。</p>
        </div>
        {canEdit ? (
          <button type="button" className="btn-primary" onClick={() => setCreateOpen(true)}>
            <Icon name="plus" size={14} /> 新建物流订单 / 询价
          </button>
        ) : null}
      </div>

      {data.logisticsOrders.length === 0 ? (
        <SectionCard>
          <EmptyState
            title="暂无物流订单"
            description="先记录物流询价，订舱后更新为已订舱；关联采购订单后，采购视图会同步显示运输状态。"
            icon="ship"
            action={
              canEdit ? (
                <button type="button" className="btn-copper btn-xs" onClick={() => setCreateOpen(true)}>
                  新建物流订单
                </button>
              ) : null
            }
          />
        </SectionCard>
      ) : (
        data.logisticsOrders.map((order) => {
          const master = data.orders.find((row) => row.id === order.orderMasterId);
          const items = master?.items ?? [];
          const purchase = order.order?.purchaseOrder ?? null;
          const events = order.trackingEvents ?? [];
          const isExpanded = expanded[order.id];
          const visibleEvents = isExpanded ? events : events.slice(0, 4);

          return (
            <SectionCard key={order.id} bodyClassName="p-0" className="overflow-visible">
              <div className="border-b border-stone-200/70 px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[13px] font-semibold text-navy-900">{order.loNo}</span>
                      <Badge tone="blue">{TRANSPORT_MODE_LABELS[order.mode] ?? order.mode}</Badge>
                      <Badge tone={LOGISTICS_STATUS_TONE[order.status] ?? 'gray'} dot>
                        {LOGISTICS_STATUS_LABELS[order.status] ?? order.status}
                      </Badge>
                      {purchase ? (
                        <Badge tone="amber">采购 {PURCHASE_STATUS_LABELS[purchase.status] ?? purchase.status}</Badge>
                      ) : (
                        <Badge tone="gray">未关联采购单</Badge>
                      )}
                      {order.order ? (
                        <button type="button" onClick={() => onOpenOrder(order.order!.id)} className="inline-flex items-center gap-1 text-[11px] text-copper-700 hover:underline">
                          <Icon name="link" size={12} /> {order.order.orderNo}
                        </button>
                      ) : null}
                    </div>
                    <p className="mt-1.5 text-[14px] font-medium text-navy-900">
                      {order.origin || '起运地待定'} <span className="text-navy-300">→</span> {order.destination || '目的地待定'}
                    </p>
                    <p className="text-[11.5px] text-navy-500">
                      货代 {order.forwarder || '待定'} · 运费 {order.freightCost ? money(order.freightCost, order.currency) : '待报价'} · 负责人 {order.owner?.name ?? '未分配'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {canEdit ? (
                      <select
                        className="input h-8 w-auto min-w-[120px] px-2 py-1 text-[11.5px]"
                        value={order.status}
                        onChange={(event) => void quickStatus(order, event.target.value)}
                        aria-label="快速更新物流状态"
                      >
                        {LOGISTICS_STATUSES.map((status) => (
                          <option key={status} value={status}>
                            {LOGISTICS_STATUS_LABELS[status]}
                          </option>
                        ))}
                      </select>
                    ) : null}
                    {canEdit ? (
                      <button
                        type="button"
                        className="btn-ghost btn-xs"
                        onClick={() => {
                          setEditingTracking(null);
                          setTrackingFor(order);
                        }}
                      >
                        <Icon name="plus" size={12} /> 轨迹
                      </button>
                    ) : null}
                    {canEdit ? (
                      <button type="button" className="btn-ghost btn-xs" onClick={() => setEditing(order)}>
                        <Icon name="edit" size={12} /> 编辑
                      </button>
                    ) : null}
                    {canDelete ? (
                      <button type="button" className="btn-subtle btn-xs text-red-600 hover:bg-red-50" onClick={() => setDeleting(order)}>
                        <Icon name="trash" size={12} />
                      </button>
                    ) : null}
                  </div>
                </div>

                <div className="mt-3 grid gap-2 text-[11.5px] sm:grid-cols-2 lg:grid-cols-4">
                  <Meta label="ETD" value={formatDate(order.etd)} hint={order.etd ? '预计开船' : '未设置'} />
                  <Meta label="ETA" value={formatDate(order.eta)} hint={order.eta ? '预计到港' : '未设置'} />
                  <Meta label="柜号 / 提单" value={order.containerNo || '—'} hint={order.blNo || '未填提单'} mono />
                  <Meta
                    label="追踪号"
                    value={order.trackingNo || '—'}
                    hint={order.trackingUrl ? '点击打开船司查询' : order.trackingNo ? '未填跟踪链接，可复制到船司官网查询' : '未填追踪号'}
                    href={order.trackingUrl || undefined}
                  />
                </div>
                {order.remark ? <p className="mt-2 rounded-lg bg-stone-50 px-3 py-1.5 text-[11.5px] text-navy-600">{order.remark}</p> : null}
              </div>

              <div className="grid gap-0 lg:grid-cols-[1.35fr_1fr]">
                <div className="border-b border-stone-200/70 px-5 py-4 lg:border-b-0 lg:border-r">
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="flex items-center gap-1.5 text-[12.5px] font-semibold text-navy-800">
                      <Icon name="clock" size={14} className="text-copper-600" /> 查询轨迹与时间节点
                    </h3>
                    <span className="text-[10.5px] text-navy-400">{events.length} 个节点</span>
                  </div>
                  {events.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-stone-300 px-3 py-4 text-center text-[11.5px] text-navy-400">暂无轨迹，点击「轨迹」新增第一个节点</p>
                  ) : (
                    <ol className="relative space-y-3 border-l border-stone-200 pl-4">
                      {visibleEvents.map((event) => (
                        <li key={event.id} className="relative">
                          <span
                            className={cn(
                              'absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full ring-2 ring-white',
                              event.isMilestone ? 'bg-copper-600' : 'bg-navy-300'
                            )}
                          />
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge tone={TRACKING_STATUS_TONE[event.status] ?? 'gray'}>{TRACKING_STATUS_LABELS[event.status] ?? event.status}</Badge>
                            <span className="text-[11px] text-navy-400">{formatDateTime(event.eventAt)}</span>
                            {event.location ? <span className="text-[11px] text-navy-500">· {event.location}</span> : null}
                            {event.isMilestone ? <span className="text-[10px] font-medium text-copper-700">关键节点</span> : null}
                            {canEdit ? (
                              <button
                                type="button"
                                className="ml-auto text-[10px] text-navy-400 hover:text-copper-700"
                                onClick={() => {
                                  setEditingTracking(event);
                                  setTrackingFor(order);
                                }}
                              >
                                编辑
                              </button>
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-[11.5px] leading-snug text-navy-700">{event.description}</p>
                        </li>
                      ))}
                    </ol>
                  )}
                  {events.length > 4 ? (
                    <button
                      type="button"
                      className="mt-2 text-[11px] text-copper-700 hover:underline"
                      onClick={() => setExpanded((current) => ({ ...current, [order.id]: !isExpanded }))}
                    >
                      {isExpanded ? '收起轨迹' : `展开全部 ${events.length} 个节点`}
                    </button>
                  ) : null}
                </div>

                <div className="px-5 py-4">
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="flex items-center gap-1.5 text-[12.5px] font-semibold text-navy-800">
                      <Icon name="package" size={14} className="text-copper-600" /> 货物信息
                    </h3>
                    {canEdit && master ? (
                      <button type="button" className="btn-ghost btn-xs" onClick={() => setItemModal({ orderId: master.id })}>
                        <Icon name="plus" size={12} /> 添加
                      </button>
                    ) : null}
                  </div>
                  {items.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-stone-300 px-3 py-4 text-center text-[11.5px] text-navy-400">暂无货物明细</p>
                  ) : (
                    <ul className="space-y-2">
                      {items.map((item) => (
                        <li key={item.id} className="flex items-start gap-2.5 rounded-xl border border-stone-200/80 p-2">
                          <div className="flex h-12 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-stone-100">
                            {item.imageUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={item.imageUrl} alt={item.name} className="h-full w-full object-cover" />
                            ) : (
                              <Icon name="image" size={16} className="text-navy-300" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[12px] font-medium text-navy-800">{item.name}</p>
                            <p className="text-[10.5px] text-navy-500">
                              {num(item.quantity, 0)} {item.unit} · {item.totalWeightKg ? `${num(item.totalWeightKg)} kg` : '重量待填'}
                              {item.volumeCbm ? ` · ${num(item.volumeCbm, 3)} m³` : ''}
                            </p>
                            {item.remark ? <p className="mt-0.5 text-[10px] text-navy-400">{truncate(item.remark, 40)}</p> : null}
                          </div>
                          {canEdit && master ? (
                            <button type="button" className="rounded p-1 text-navy-400 hover:bg-stone-100 hover:text-navy-700" onClick={() => setItemModal({ orderId: master.id, item })}>
                              <Icon name="edit" size={13} />
                            </button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                  {purchase ? (
                    <div className="mt-3 rounded-lg bg-amber-50/70 px-3 py-2 text-[10.5px] leading-relaxed text-amber-800">
                      关联采购单 <span className="font-mono">{purchase.poNo}</span> · {PURCHASE_STATUS_LABELS[purchase.status] ?? purchase.status}
                      {purchase.amount ? ` · ${money(purchase.amount, purchase.currency)}` : ''}（采购金额，运费另计）
                    </div>
                  ) : null}
                </div>
              </div>
            </SectionCard>
          );
        })
      )}

      <LogisticsFormModal
        open={createOpen || Boolean(editing)}
        customerId={data.customer.id}
        initial={editing}
        orders={orders}
        onClose={() => {
          setCreateOpen(false);
          setEditing(null);
        }}
        onSaved={onChanged}
      />
      {trackingFor ? (
        <TrackingFormModal
          open={Boolean(trackingFor)}
          logisticsOrderId={trackingFor.id}
          initial={editingTracking}
          onClose={() => {
            setTrackingFor(null);
            setEditingTracking(null);
          }}
          onSaved={onChanged}
        />
      ) : null}
      {itemModal ? (
        <ItemFormModal
          open={Boolean(itemModal)}
          orderId={itemModal.orderId}
          customerId={data.customer.id}
          initial={itemModal.item}
          onClose={() => setItemModal(null)}
          onSaved={onChanged}
        />
      ) : null}
      <ConfirmDialog
        open={Boolean(deleting)}
        title="删除物流订单？"
        message={
          <>
            将删除 <span className="font-mono font-medium">{deleting?.loNo}</span>，其轨迹与图片附件保留在版本历史与审计日志中（软删除）。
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

function Meta({
  label,
  value,
  hint,
  href,
  mono
}: {
  label: string;
  value: string;
  hint: string;
  href?: string;
  mono?: boolean;
}) {
  const content = (
    <>
      <p className="text-[10px] uppercase tracking-wide text-navy-400">{label}</p>
      <p className={cn('text-[12px] font-medium text-navy-800', mono && 'font-mono')}>{value}</p>
      <p className="text-[10px] text-navy-400">{hint}</p>
    </>
  );
  return (
    <div className="rounded-lg border border-stone-200/70 bg-stone-50/50 px-2.5 py-2">
      {href ? (
        <a href={href} target="_blank" rel="noreferrer" className="block hover:text-copper-700">
          {content}
        </a>
      ) : (
        content
      )}
    </div>
  );
}
