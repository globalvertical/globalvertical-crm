'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { swrFetcher } from '@/lib/client/api';
import { useDebounced } from '@/lib/client/hooks';
import { Badge, EmptyState, Pagination, SectionCard, Skeleton } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/icon';
import { cn, formatDate, formatRelative, money } from '@/lib/utils';
import {
  LOGISTICS_STATUS_LABELS,
  LOGISTICS_STATUS_TONE,
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TONE,
  PURCHASE_STATUS_LABELS,
  PURCHASE_STATUS_TONE
} from '@/lib/types';
import type { OrderMasterDTO } from '@/types/api';

interface OrdersResponse {
  items: OrderMasterDTO[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export function OrdersView() {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const debounced = useDebounced(q, 260);

  const key = useMemo(() => {
    const params = new URLSearchParams();
    if (debounced.trim()) params.set('q', debounced.trim());
    if (status) params.set('status', status);
    params.set('page', String(page));
    params.set('pageSize', '20');
    return `/api/orders?${params.toString()}`;
  }, [debounced, status, page]);

  const { data, isLoading, isValidating } = useSWR<OrdersResponse>(key, swrFetcher, { keepPreviousData: true });
  const rows = data?.items ?? [];

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-copper-700">订单主线</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-navy-900">订单中心</h1>
        <p className="mt-1 text-sm text-navy-500">统一订单主表：一条订单同时承载采购与物流，状态自动推导，避免两套表格对不上。</p>
      </div>

      <SectionCard bodyClassName="p-3 sm:p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Icon name="search" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-navy-400" />
            <input
              className="input pl-9"
              value={q}
              onChange={(event) => {
                setQ(event.target.value);
                setPage(1);
              }}
              placeholder="搜索订单号 / 采购单号 / 物流单号 / 客户"
            />
          </div>
          <select
            className="input w-auto min-w-[150px]"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="">全部状态</option>
            {ORDER_STATUSES.map((value) => (
              <option key={value} value={value}>
                {ORDER_STATUS_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
        {isValidating && !isLoading ? <p className="mt-2 text-[11px] text-navy-400">正在刷新…</p> : null}
      </SectionCard>

      {isLoading ? (
        <SectionCard bodyClassName="space-y-2">
          {Array.from({ length: 5 }).map((_, index) => (
            <Skeleton key={index} className="h-12 w-full" />
          ))}
        </SectionCard>
      ) : rows.length === 0 ? (
        <SectionCard>
          <EmptyState title="暂无订单" description="在客户详情中创建采购订单或物流订单，会自动生成统一订单。" icon="orders" />
        </SectionCard>
      ) : (
        <>
          <div className="card overflow-hidden">
            <div className="scroll-x">
              <table className="w-full min-w-[940px]">
                <thead>
                  <tr>
                    <th className="table-head px-4 py-2.5">订单</th>
                    <th className="table-head px-3 py-2.5">客户</th>
                    <th className="table-head px-3 py-2.5">状态</th>
                    <th className="table-head px-3 py-2.5">采购</th>
                    <th className="table-head px-3 py-2.5">物流</th>
                    <th className="table-head px-3 py-2.5">货物</th>
                    <th className="table-head px-4 py-2.5 text-right">更新</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((order) => {
                    const purchase = order.purchaseOrder;
                    const logistics = order.logisticsOrders ?? [];
                    return (
                      <tr key={order.id} className="transition hover:bg-stone-50/70">
                        <td className="table-cell px-4">
                          <Link href={`/orders/${order.id}`} className="font-mono text-[11.5px] font-medium text-navy-900 hover:text-copper-700">
                            {order.orderNo}
                          </Link>
                          <p className="mt-0.5 max-w-[220px] truncate text-[11.5px] text-navy-600">{order.title || '未命名订单'}</p>
                          <p className="text-[10px] text-navy-400">下单 {formatDate(order.orderDate)}</p>
                        </td>
                        <td className="table-cell">
                          {order.customer ? (
                            <Link href={`/customers/${order.customer.id}`} className="text-[12px] text-navy-800 hover:text-copper-700">
                              {order.customer.name}
                            </Link>
                          ) : (
                            '—'
                          )}
                          <p className="text-[10px] text-navy-400">{order.customer?.code}</p>
                        </td>
                        <td className="table-cell">
                          <Badge tone={ORDER_STATUS_TONE[order.status] ?? 'gray'} dot>
                            {ORDER_STATUS_LABELS[order.status] ?? order.status}
                          </Badge>
                          <p className="mt-1 text-[10.5px] text-navy-500">{money(order.totalAmount, order.currency)}</p>
                        </td>
                        <td className="table-cell">
                          {purchase ? (
                            <>
                              <span className="font-mono text-[10.5px] text-navy-600">{purchase.poNo}</span>
                              <p className="mt-0.5">
                                <Badge tone={PURCHASE_STATUS_TONE[purchase.status] ?? 'gray'}>{PURCHASE_STATUS_LABELS[purchase.status] ?? purchase.status}</Badge>
                              </p>
                            </>
                          ) : (
                            <span className="text-[11px] text-navy-400">—</span>
                          )}
                        </td>
                        <td className="table-cell">
                          {logistics.length === 0 ? (
                            <span className="text-[11px] text-navy-400">—</span>
                          ) : (
                            <div className="space-y-0.5">
                              {logistics.slice(0, 2).map((row) => (
                                <div key={row.id} className={cn('flex flex-wrap items-center gap-1')}>
                                  <span className="font-mono text-[10px] text-navy-600">{row.loNo}</span>
                                  <Badge tone={LOGISTICS_STATUS_TONE[row.status] ?? 'gray'}>{LOGISTICS_STATUS_LABELS[row.status] ?? row.status}</Badge>
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="table-cell text-[12px]">{order._count?.items ?? 0} 项</td>
                        <td className="table-cell px-4 text-right">
                          <p className="text-[11px] text-navy-600">{formatRelative(order.updatedAt)}</p>
                          <Link href={`/orders/${order.id}`} className="mt-1 inline-flex items-center gap-1 text-[11px] text-copper-700 hover:underline">
                            详情 <Icon name="chevronRight" size={11} />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          <div className="flex justify-end">
            <Pagination page={data?.page ?? 1} totalPages={data?.totalPages ?? 1} total={data?.total} onChange={setPage} />
          </div>
        </>
      )}
    </div>
  );
}
