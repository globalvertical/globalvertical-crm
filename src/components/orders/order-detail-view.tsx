'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { postJson, swrFetcher } from '@/lib/client/api';
import { useRealtime } from '@/lib/client/hooks';
import { useToast } from '@/components/toast';
import { Badge, EmptyState, SectionCard, Skeleton, StatCard } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/icon';
import { cn, formatDate, formatDateTime, formatRelative, money, num, truncate } from '@/lib/utils';
import {
  LOGISTICS_STATUS_LABELS,
  LOGISTICS_STATUS_TONE,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TONE,
  PURCHASE_STATUS_LABELS,
  PURCHASE_STATUS_TONE,
  TRACKING_STATUS_LABELS,
  TRACKING_STATUS_TONE,
  TRANSPORT_MODE_LABELS
} from '@/lib/types';
import type { OrderMasterDTO } from '@/types/api';
import { OrderFormModal } from '@/components/customers/order-forms';

export function OrderDetailView({
  orderId,
  permissions,
  currentUserName
}: {
  orderId: string;
  permissions: string[];
  currentUserName: string;
}) {
  const toast = useToast();
  const [editOpen, setEditOpen] = useState(false);
  const [noteContent, setNoteContent] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const { data, error, isLoading, mutate } = useSWR<OrderMasterDTO>(`/api/orders/${orderId}`, swrFetcher, {
    refreshInterval: 45_000
  });
  const refresh = useCallback(() => void mutate(), [mutate]);
  const canEdit = permissions.includes('order.write');
  const canNote = permissions.includes('note.write');

  useRealtime(
    (event) => {
      if (event.actor !== currentUserName) toast.info(`${event.actor} 更新了订单`, '已同步最新状态');
      refresh();
    },
    { enabled: true }
  );

  async function addNote() {
    if (!data || !noteContent.trim()) return;
    setSavingNote(true);
    try {
      await postJson('/api/notes', {
        customerId: data.customerId,
        orderMasterId: data.id,
        scope: 'ORDER',
        content: noteContent.trim()
      });
      setNoteContent('');
      toast.success('订单备注已保存');
      refresh();
    } catch (error) {
      toast.error('保存失败', (error as Error).message);
    } finally {
      setSavingNote(false);
    }
  }

  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-1/3" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <SectionCard>
        <EmptyState title="无法加载订单" description={(error as Error).message} icon="alert" action={<Link href="/orders" className="btn-ghost btn-xs">返回订单中心</Link>} />
      </SectionCard>
    );
  }

  const purchase = data.purchaseOrder;
  const logistics = data.logisticsOrders ?? [];
  const items = data.items ?? [];
  const notes = data.notes ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-[11.5px] text-navy-400">
        <Link href="/orders" className="hover:text-copper-700">
          订单中心
        </Link>
        <Icon name="chevronRight" size={12} />
        <span className="text-navy-600">{data.orderNo}</span>
      </div>

      <SectionCard bodyClassName="p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-mono text-xl font-semibold tracking-tight text-navy-900">{data.orderNo}</h1>
              <Badge tone={ORDER_STATUS_TONE[data.status] ?? 'gray'} dot>
                {ORDER_STATUS_LABELS[data.status] ?? data.status}
              </Badge>
            </div>
            <p className="mt-1 text-[13px] font-medium text-navy-800">{data.title || '未命名订单'}</p>
            <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-navy-500">
              {data.customer ? (
                <Link href={`/customers/${data.customer.id}`} className="inline-flex items-center gap-1 text-copper-700 hover:underline">
                  <Icon name="users" size={12} /> {data.customer.name}（{data.customer.code}）
                </Link>
              ) : null}
              <span>下单 {formatDate(data.orderDate)}</span>
              <span>承诺交期 {formatDate(data.promisedDate)}</span>
              <span>更新 {formatRelative(data.updatedAt)}</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canEdit ? (
              <button type="button" className="btn-ghost btn-xs" onClick={() => setEditOpen(true)}>
                <Icon name="edit" size={13} /> 编辑订单
              </button>
            ) : null}
            {data.customer ? (
              <Link href={`/customers/${data.customer.id}`} className="btn-ghost btn-xs">
                客户详情 <Icon name="chevronRight" size={12} />
              </Link>
            ) : null}
          </div>
        </div>
        {data.remark ? <p className="mt-3 rounded-lg bg-stone-50 px-3 py-2 text-[11.5px] text-navy-600">{data.remark}</p> : null}
      </SectionCard>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="订单金额" value={money(data.totalAmount, data.currency)} sub={purchase ? `采购单 ${purchase.poNo}` : '未关联采购单'} icon="orders" />
        <StatCard label="采购状态" value={purchase ? PURCHASE_STATUS_LABELS[purchase.status] ?? purchase.status : '—'} sub={purchase?.supplier ?? '无供应商'} icon="package" tone="copper" />
        <StatCard label="物流段数" value={logistics.length} sub={logistics[0] ? `${TRANSPORT_MODE_LABELS[logistics[0].mode] ?? logistics[0].mode} · ${logistics[0].origin} → ${logistics[0].destination}` : '暂无物流'} icon="ship" />
        <StatCard label="货物项数" value={items.length} sub={`轨迹节点 ${logistics.reduce((sum, row) => sum + (row.trackingEvents?.length ?? 0), 0)} 个`} icon="link" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="采购信息" description="同一订单主表下的采购侧记录">
          {purchase ? (
            <div className="space-y-2 text-[12px]">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11.5px] text-navy-700">{purchase.poNo}</span>
                <Badge tone={PURCHASE_STATUS_TONE[purchase.status] ?? 'gray'}>{PURCHASE_STATUS_LABELS[purchase.status] ?? purchase.status}</Badge>
              </div>
              <Row label="供应商" value={purchase.supplier || '—'} />
              <Row label="金额" value={purchase.amount ? money(purchase.amount, purchase.currency) : '—'} />
              <Row label="负责人" value={purchase.owner?.name ?? '未分配'} />
            </div>
          ) : (
            <EmptyState compact title="暂无采购单" description="可在客户详情的采购板块创建并挂到该订单" icon="package" />
          )}
        </SectionCard>

        <SectionCard title="物流信息" description="物流侧状态与轨迹会自动同步到采购视图">
          {logistics.length === 0 ? (
            <EmptyState compact title="暂无物流单" description="在客户详情的物流板块创建并关联该订单" icon="ship" />
          ) : (
            <ul className="space-y-3">
              {logistics.map((row) => (
                <li key={row.id} className="rounded-xl border border-stone-200/80 px-3 py-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11.5px] font-medium text-navy-800">{row.loNo}</span>
                    <Badge tone={LOGISTICS_STATUS_TONE[row.status] ?? 'gray'}>{LOGISTICS_STATUS_LABELS[row.status] ?? row.status}</Badge>
                    <span className="text-[10.5px] text-navy-500">
                      {TRANSPORT_MODE_LABELS[row.mode] ?? row.mode} · {row.origin} → {row.destination}
                    </span>
                  </div>
                  <p className="mt-1 text-[10.5px] text-navy-500">
                    货代 {row.forwarder || '—'} · 运费 {row.freightCost ? money(row.freightCost, row.currency) : '待报价'} · ETD {formatDate(row.etd)} / ETA {formatDate(row.eta)}
                  </p>
                  {(row.trackingEvents ?? []).slice(0, 3).map((event) => (
                    <p key={event.id} className="mt-1 flex flex-wrap items-center gap-1 text-[10.5px] text-navy-600">
                      <Badge tone={TRACKING_STATUS_TONE[event.status] ?? 'gray'}>{TRACKING_STATUS_LABELS[event.status] ?? event.status}</Badge>
                      <span className="text-navy-400">{formatDateTime(event.eventAt)}</span>
                      {truncate(event.description, 48)}
                    </p>
                  ))}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      <SectionCard title={`货物明细（${items.length}）`} description="品名、图片、数量、重量体积、对应订单号" bodyClassName="p-0">
        {items.length === 0 ? (
          <div className="p-4">
            <EmptyState title="暂无货物" icon="package" />
          </div>
        ) : (
          <div className="scroll-x">
            <table className="w-full min-w-[860px]">
              <thead>
                <tr>
                  <th className="table-head px-4 py-2.5">图片</th>
                  <th className="table-head px-3 py-2.5">品名 / SKU</th>
                  <th className="table-head px-3 py-2.5">数量</th>
                  <th className="table-head px-3 py-2.5">重量 / 体积</th>
                  <th className="table-head px-3 py-2.5">货值</th>
                  <th className="table-head px-3 py-2.5">HS 编码</th>
                  <th className="table-head px-3 py-2.5">备注</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td className="table-cell px-4">
                      <div className="flex h-12 w-14 items-center justify-center overflow-hidden rounded-lg bg-stone-100">
                        {item.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={item.imageUrl} alt={item.name} className="h-full w-full object-cover" />
                        ) : (
                          <Icon name="image" size={15} className="text-navy-300" />
                        )}
                      </div>
                    </td>
                    <td className="table-cell">
                      <p className="text-[12px] font-medium text-navy-800">{item.name}</p>
                      <p className="text-[10.5px] text-navy-500">{item.sku || '无 SKU'}</p>
                      {item.description ? <p className="text-[10px] text-navy-400">{truncate(item.description, 50)}</p> : null}
                    </td>
                    <td className="table-cell">
                      {num(item.quantity, 0)} {item.unit}
                    </td>
                    <td className="table-cell">
                      {item.totalWeightKg ? `${num(item.totalWeightKg)} kg` : '—'}
                      <br />
                      <span className="text-[10.5px] text-navy-500">{item.volumeCbm ? `${num(item.volumeCbm, 3)} m³` : '—'}</span>
                    </td>
                    <td className="table-cell">{item.declaredValue ? money(item.declaredValue, item.currency) : '—'}</td>
                    <td className="table-cell font-mono text-[10.5px]">{item.hsCode || '—'}</td>
                    <td className="table-cell max-w-[220px] text-[11px]">{item.remark || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <SectionCard title="订单备注" description="采购 / 物流同事共享">
          {canNote ? (
            <div className="mb-3 space-y-2">
              <textarea
                className="input min-h-[70px]"
                value={noteContent}
                onChange={(event) => setNoteContent(event.target.value)}
                placeholder="记录与本订单相关的异常、节点承诺、单证要求…"
              />
              <div className="flex justify-end">
                <button type="button" className="btn-primary btn-xs" onClick={addNote} disabled={savingNote || !noteContent.trim()}>
                  保存订单备注
                </button>
              </div>
            </div>
          ) : null}
          {notes.length === 0 ? (
            <p className="text-[11.5px] text-navy-400">暂无备注</p>
          ) : (
            <ul className="space-y-2.5">
              {notes.map((note) => (
                <li key={note.id} className="rounded-lg border border-stone-200/70 px-3 py-2">
                  <p className="text-[11px] text-navy-500">
                    {note.author?.name ?? '—'} · {formatDateTime(note.createdAt)}
                  </p>
                  <p className="prose-note mt-0.5">{note.content}</p>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="关联关系" description="采购 ↔ 物流 的显式关联表">
          {(data.links ?? []).length === 0 ? (
            <p className="text-[11.5px] text-navy-400">暂无显式关联（可能通过同一订单主表自动串联）。</p>
          ) : (
            <ul className="space-y-1.5">
              {(data.links ?? []).map((link) => (
                <li key={link.id} className="rounded-lg bg-stone-50 px-3 py-2 text-[11px] text-navy-700">
                  <span className="font-mono">{link.fromType}</span>
                  <span className="mx-1 text-navy-300">↔</span>
                  <span className="font-mono">{link.toType}</span>
                  <span className="ml-2 rounded bg-white px-1.5 py-0.5 text-[10px]">{link.relationType}</span>
                  <p className="mt-0.5 text-[10px] text-navy-400">{link.note || '无说明'}</p>
                </li>
              ))}
            </ul>
          )}
          {(data.versions ?? []).length > 0 ? (
            <p className="mt-3 text-[10.5px] text-navy-400">版本快照 {(data.versions ?? []).length} 个，最新 {formatRelative(data.versions?.[0]?.createdAt)}</p>
          ) : null}
        </SectionCard>
      </div>

      {editOpen ? <OrderFormModal open={editOpen} order={data} onClose={() => setEditOpen(false)} onSaved={refresh} /> : null}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className={cn('flex items-center justify-between gap-3')}>
      <span className="text-[11px] text-navy-500">{label}</span>
      <span className="text-[12px] text-navy-800">{value}</span>
    </div>
  );
}
