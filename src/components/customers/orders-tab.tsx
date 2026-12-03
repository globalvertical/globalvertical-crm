'use client';

import { useState } from 'react';
import Link from 'next/link';
import { deleteJson } from '@/lib/client/api';
import { useToast } from '@/components/toast';
import { Badge, ConfirmDialog, EmptyState, SectionCard } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/icon';
import { cn, formatDate, money, num } from '@/lib/utils';
import {
  LOGISTICS_STATUS_LABELS,
  LOGISTICS_STATUS_TONE,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TONE,
  PURCHASE_STATUS_LABELS,
  PURCHASE_STATUS_TONE,
  TRANSPORT_MODE_LABELS
} from '@/lib/types';
import type { CustomerDetailDTO, OrderItemDTO } from '@/types/api';
import { ItemFormModal, LinkFormModal, OrderFormModal } from './order-forms';

export function OrdersTab({
  data,
  canEdit,
  canLink,
  canDelete,
  onChanged,
  onOpenOrder
}: {
  data: CustomerDetailDTO;
  canEdit: boolean;
  canLink: boolean;
  canDelete: boolean;
  onChanged: () => void;
  onOpenOrder: (orderId: string) => void;
}) {
  const toast = useToast();
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [linkFor, setLinkFor] = useState<string | null>(null);
  const [itemModal, setItemModal] = useState<{ orderId: string; item?: OrderItemDTO } | null>(null);
  const [unlinkId, setUnlinkId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const editingOrder = data.orders.find((order) => order.id === editingOrderId) ?? null;

  async function unlink() {
    if (!unlinkId) return;
    setBusy(true);
    try {
      await deleteJson(`/api/orders/${data.orders[0]?.id ?? ''}/links?linkId=${unlinkId}`);
      toast.success('已解除关联');
      setUnlinkId(null);
      onChanged();
    } catch (error) {
      toast.error('解除关联失败', (error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-semibold text-navy-900">订单与关联</h2>
          <p className="text-[11.5px] text-navy-500">统一订单主表：采购订单与物流订单挂同一条主线，货物与轨迹共用。</p>
        </div>
        {canLink ? (
          <button type="button" className="btn-ghost" onClick={() => setLinkFor(data.orders[0]?.id ?? '')} disabled={data.orders.length === 0}>
            <Icon name="link" size={14} /> 关联采购 ↔ 物流
          </button>
        ) : null}
      </div>

      {data.orders.length === 0 ? (
        <SectionCard>
          <EmptyState title="暂无统一订单" description="创建采购订单或物流订单时会自动生成统一订单主表。" icon="orders" />
        </SectionCard>
      ) : (
        data.orders.map((order) => {
          const items = order.items ?? [];
          const links = order.links ?? [];
          return (
            <SectionCard key={order.id} bodyClassName="p-0">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-200/70 px-5 py-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/orders/${order.id}`} className="font-mono text-[13px] font-semibold text-navy-900 hover:text-copper-700">
                      {order.orderNo}
                    </Link>
                    <Badge tone={ORDER_STATUS_TONE[order.status] ?? 'gray'} dot>
                      {ORDER_STATUS_LABELS[order.status] ?? order.status}
                    </Badge>
                    <span className="text-[11px] text-navy-400">
                      下单 {formatDate(order.orderDate)}
                      {order.promisedDate ? ` · 承诺交期 ${formatDate(order.promisedDate)}` : ''}
                    </span>
                  </div>
                  <p className="mt-1 text-[13px] font-medium text-navy-800">{order.title || '未命名订单'}</p>
                  <p className="text-[11px] text-navy-500">
                    {order.totalAmount ? money(order.totalAmount, order.currency) : '金额待定'} · 货物 {items.length} 项 · 关联 {links.length} 条
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {canEdit ? (
                    <button type="button" className="btn-ghost btn-xs" onClick={() => setEditingOrderId(order.id)}>
                      <Icon name="edit" size={12} /> 编辑订单
                    </button>
                  ) : null}
                  <Link href={`/orders/${order.id}`} className="btn-ghost btn-xs">
                    订单详情 <Icon name="chevronRight" size={12} />
                  </Link>
                </div>
              </div>

              <div className="grid gap-0 lg:grid-cols-2">
                <div className="border-b border-stone-200/70 px-5 py-4 lg:border-b-0 lg:border-r">
                  <h3 className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold text-navy-700">
                    <Icon name="package" size={13} className="text-copper-600" /> 采购侧
                  </h3>
                  {order.purchaseOrder ? (
                    <div className="rounded-xl border border-amber-200/70 bg-amber-50/40 px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11.5px] font-medium text-navy-800">{order.purchaseOrder.poNo}</span>
                        <Badge tone={PURCHASE_STATUS_TONE[order.purchaseOrder.status] ?? 'gray'}>
                          {PURCHASE_STATUS_LABELS[order.purchaseOrder.status] ?? order.purchaseOrder.status}
                        </Badge>
                        {order.purchaseOrder.amount ? (
                          <span className="text-[11px] text-navy-600">{money(order.purchaseOrder.amount, order.purchaseOrder.currency)}</span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-[11px] text-navy-600">{order.purchaseOrder.supplier || '供应商待定'}</p>
                    </div>
                  ) : (
                    <p className="rounded-lg border border-dashed border-stone-300 px-3 py-3 text-center text-[11px] text-navy-400">该统一订单暂无采购单</p>
                  )}
                </div>

                <div className="px-5 py-4">
                  <h3 className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold text-navy-700">
                    <Icon name="ship" size={13} className="text-copper-600" /> 物流侧
                  </h3>
                  {(order.logisticsOrders ?? []).length === 0 ? (
                    <p className="rounded-lg border border-dashed border-stone-300 px-3 py-3 text-center text-[11px] text-navy-400">暂无物流订单</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {(order.logisticsOrders ?? []).map((logistics) => (
                        <li key={logistics.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-stone-200/70 px-2.5 py-2">
                          <span className="font-mono text-[11px] text-navy-700">{logistics.loNo}</span>
                          <Badge tone={LOGISTICS_STATUS_TONE[logistics.status] ?? 'gray'}>
                            {LOGISTICS_STATUS_LABELS[logistics.status] ?? logistics.status}
                          </Badge>
                          <span className="text-[10.5px] text-navy-500">{TRANSPORT_MODE_LABELS[logistics.mode] ?? logistics.mode}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className="border-t border-stone-200/70 px-5 py-4">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-[12px] font-semibold text-navy-700">
                    <Icon name="package" size={13} className="text-copper-600" /> 货物明细
                  </h3>
                  {canEdit ? (
                    <button type="button" className="btn-ghost btn-xs" onClick={() => setItemModal({ orderId: order.id })}>
                      <Icon name="plus" size={12} /> 添加货物
                    </button>
                  ) : null}
                </div>
                {items.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-stone-300 px-3 py-3 text-center text-[11px] text-navy-400">暂无货物，添加品名、数量、重量体积与图片</p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                    {items.map((item) => (
                      <div key={item.id} className="flex items-start gap-2.5 rounded-xl border border-stone-200/80 p-2">
                        <div className="flex h-14 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-stone-100">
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
                          <p className="mt-0.5 truncate text-[10px] text-navy-400">
                            {item.sku || '无 SKU'} · {item.hsCode || '无 HS'}
                          </p>
                        </div>
                        {canEdit ? (
                          <button type="button" className="rounded p-1 text-navy-400 hover:bg-stone-100" onClick={() => setItemModal({ orderId: order.id, item })}>
                            <Icon name="edit" size={13} />
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {links.length > 0 ? (
                <div className="border-t border-stone-200/70 bg-stone-50/50 px-5 py-3">
                  <h3 className="mb-1.5 flex items-center gap-1.5 text-[11.5px] font-semibold text-navy-700">
                    <Icon name="link" size={12} className="text-copper-600" /> 关联关系
                  </h3>
                  <ul className="space-y-1">
                    {links.map((link) => (
                      <li key={link.id} className="flex flex-wrap items-center gap-2 text-[10.5px] text-navy-600">
                        <span className="rounded bg-white px-1.5 py-0.5 font-mono">{link.fromType}</span>
                        <span className="text-navy-300">↔</span>
                        <span className="rounded bg-white px-1.5 py-0.5 font-mono">{link.toType}</span>
                        <span className="rounded bg-white px-1.5 py-0.5">{link.relationType}</span>
                        <span className="text-navy-400">{formatDate(link.createdAt)}</span>
                        {canLink ? (
                          <button type="button" className={cn('ml-1 text-[10px] text-red-500 hover:underline')} onClick={() => setUnlinkId(link.id)}>
                            解除
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </SectionCard>
          );
        })
      )}

      {editingOrder ? (
        <OrderFormModal
          open={Boolean(editingOrder)}
          order={editingOrder}
          onClose={() => setEditingOrderId(null)}
          onSaved={onChanged}
        />
      ) : null}

      <LinkFormModal
        open={Boolean(linkFor)}
        orderId={linkFor ?? ''}
        purchaseOrders={data.purchaseOrders}
        logisticsOrders={data.logisticsOrders}
        onClose={() => setLinkFor(null)}
        onSaved={onChanged}
      />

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
        open={Boolean(unlinkId)}
        title="解除采购 / 物流关联？"
        message="解除后两条记录仍保留在各自板块，但状态不再自动同步。"
        confirmText="解除关联"
        danger
        loading={busy}
        onCancel={() => setUnlinkId(null)}
        onConfirm={unlink}
      />
    </div>
  );
}
