'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { swrFetcher } from '@/lib/client/api';
import { useDebounced } from '@/lib/client/hooks';
import { cn, formatDate, formatRelative, truncate } from '@/lib/utils';
import { Badge, EmptyState, Pagination, SectionCard, Skeleton } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/icon';
import { NewCustomerButton } from '@/components/new-customer-button';

interface CustomerRow {
  id: string;
  code: string;
  name: string;
  company: string;
  contactName: string;
  phone: string;
  email: string;
  level: string;
  status: string;
  tags: string[];
  ownerName: string;
  lastFollowUpAt: string | null;
  nextFollowUpAt: string | null;
  overdueDays: number;
  isOverdue: boolean;
  createdAt: string;
  counts: { inquiries: number; purchaseOrders: number; logisticsOrders: number; orders: number };
  lastNote: { content: string; createdAt: string; author: string } | null;
}

interface ListResponse {
  items: CustomerRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

const LEVEL_TONE: Record<string, 'red' | 'copper' | 'gray'> = { A: 'red', B: 'copper', C: 'gray' };

export function CustomerListView({ canCreate }: { canCreate: boolean }) {
  const [q, setQ] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [level, setLevel] = useState('');
  const [sort, setSort] = useState('lastFollowUpAt');
  const [page, setPage] = useState(1);
  const debounced = useDebounced(q, 260);

  const key = useMemo(() => {
    const params = new URLSearchParams();
    if (debounced.trim()) params.set('q', debounced.trim());
    if (overdueOnly) params.set('overdue', '1');
    if (level) params.set('level', level);
    params.set('sort', sort);
    params.set('page', String(page));
    params.set('pageSize', '20');
    return `/api/customers?${params.toString()}`;
  }, [debounced, overdueOnly, level, sort, page]);

  const { data, isLoading, isValidating } = useSWR<ListResponse>(key, swrFetcher, { keepPreviousData: true });

  const rows = data?.items ?? [];
  const hasFilter = Boolean(debounced.trim() || overdueOnly || level);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-copper-700">客户档案</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-navy-900">客户</h1>
          <p className="mt-1 text-sm text-navy-500">共 {data?.total ?? 0} 个客户 · 逾期客户自动置顶，点击进入采购 / 物流双板块。</p>
        </div>
        <NewCustomerButton canCreate={canCreate} />
      </div>

      <SectionCard bodyClassName="p-3 sm:p-4">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Icon name="search" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-navy-400" />
            <input
              className="input pl-9"
              placeholder="搜索客户名称 / 编号 / 联系人 / 电话…"
              value={q}
              onChange={(event) => {
                setQ(event.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              className="input w-auto min-w-[120px]"
              value={level}
              onChange={(event) => {
                setLevel(event.target.value);
                setPage(1);
              }}
            >
              <option value="">全部等级</option>
              <option value="A">A 类重点</option>
              <option value="B">B 类常规</option>
              <option value="C">C 类观察</option>
            </select>
            <select className="input w-auto min-w-[136px]" value={sort} onChange={(event) => setSort(event.target.value)}>
              <option value="lastFollowUpAt">按最后跟进</option>
              <option value="nextFollowUpAt">按下次跟进</option>
              <option value="createdAt">按创建时间</option>
              <option value="name">按名称</option>
            </select>
            <button
              type="button"
              onClick={() => {
                setOverdueOnly((value) => !value);
                setPage(1);
              }}
              className={cn(
                'btn border text-[12px]',
                overdueOnly ? 'border-red-300 bg-red-50 text-red-700' : 'border-stone-200 bg-white text-navy-600 hover:bg-stone-50'
              )}
            >
              <Icon name="alert" size={14} /> 仅看逾期
            </button>
            {hasFilter ? (
              <button
                type="button"
                className="btn-subtle text-[12px]"
                onClick={() => {
                  setQ('');
                  setOverdueOnly(false);
                  setLevel('');
                  setPage(1);
                }}
              >
                清空筛选
              </button>
            ) : null}
          </div>
        </div>
        {isValidating && !isLoading ? <p className="mt-2 text-[11px] text-navy-400">正在刷新…</p> : null}
      </SectionCard>

      {isLoading ? (
        <SectionCard bodyClassName="space-y-2">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="flex items-center gap-3">
              <Skeleton className="h-9 w-9 rounded-xl" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3 w-1/3" />
                <Skeleton className="h-2.5 w-1/4" />
              </div>
              <Skeleton className="h-3 w-20" />
            </div>
          ))}
        </SectionCard>
      ) : rows.length === 0 ? (
        <SectionCard>
          <EmptyState
            title={hasFilter ? '没有符合条件的客户' : '还没有客户'}
            description={hasFilter ? '试试更换关键词或清空筛选条件。' : '从顶部搜索框新建第一个客户，系统会自动生成跟进计划。'}
            icon="users"
            action={canCreate && !hasFilter ? <NewCustomerButton canCreate={canCreate} /> : null}
          />
        </SectionCard>
      ) : (
        <>
          {/* desktop table */}
          <div className="card hidden overflow-hidden lg:block">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="table-head px-4 py-2.5">客户</th>
                  <th className="table-head px-3 py-2.5">联系人</th>
                  <th className="table-head px-3 py-2.5">订单</th>
                  <th className="table-head px-3 py-2.5">最后跟进</th>
                  <th className="table-head px-3 py-2.5">下次跟进</th>
                  <th className="table-head px-3 py-2.5">最近备注</th>
                  <th className="table-head px-4 py-2.5 text-right">操作</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className={cn('transition hover:bg-stone-50/70', row.isOverdue && 'bg-red-50/30')}>
                    <td className="table-cell px-4">
                      <div className="flex items-start gap-2.5">
                        <span
                          className={cn(
                            'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[11px] font-semibold',
                            row.isOverdue ? 'bg-red-100 text-red-700' : 'bg-navy-50 text-navy-700'
                          )}
                        >
                          {row.name.slice(0, 1)}
                        </span>
                        <div className="min-w-0">
                          <Link href={`/customers/${row.id}`} className="flex items-center gap-1.5 text-[13px] font-medium text-navy-900 hover:text-copper-700">
                            {row.name}
                            <Badge tone={LEVEL_TONE[row.level] ?? 'gray'}>{row.level}</Badge>
                            {row.isOverdue ? <Badge tone="red" dot>逾期 {row.overdueDays} 天</Badge> : null}
                          </Link>
                          <p className="mt-0.5 font-mono text-[10.5px] text-navy-400">
                            {row.code}
                            {row.company ? ` · ${row.company}` : ''}
                          </p>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {row.tags.slice(0, 3).map((tag) => (
                              <span key={tag} className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-navy-500">
                                {tag}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="table-cell">
                      <p className="text-[12.5px] text-navy-800">{row.contactName || '—'}</p>
                      <p className="text-[11px] text-navy-500">{row.phone || row.email || '—'}</p>
                      <p className="text-[10.5px] text-navy-400">负责人 {row.ownerName}</p>
                    </td>
                    <td className="table-cell">
                      <div className="flex flex-wrap gap-1">
                        <span className="rounded-md bg-sky-50 px-1.5 py-0.5 text-[10.5px] text-sky-700">询盘 {row.counts.inquiries}</span>
                        <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[10.5px] text-amber-800">采购 {row.counts.purchaseOrders}</span>
                        <span className="rounded-md bg-violet-50 px-1.5 py-0.5 text-[10.5px] text-violet-700">物流 {row.counts.logisticsOrders}</span>
                      </div>
                    </td>
                    <td className="table-cell">
                      <p className="text-[12px] text-navy-800">{formatDate(row.lastFollowUpAt)}</p>
                      <p className="text-[10.5px] text-navy-400">{formatRelative(row.lastFollowUpAt)}</p>
                    </td>
                    <td className="table-cell">
                      <p className={cn('text-[12px]', row.isOverdue ? 'font-medium text-red-600' : 'text-navy-800')}>{formatDate(row.nextFollowUpAt)}</p>
                      <p className="text-[10.5px] text-navy-400">{row.isOverdue ? '已超期，需立即跟进' : '按艾宾浩斯节奏'}</p>
                    </td>
                    <td className="table-cell max-w-[240px]">
                      {row.lastNote ? (
                        <>
                          <p className="text-[11.5px] leading-snug text-navy-700">{truncate(row.lastNote.content, 46)}</p>
                          <p className="mt-0.5 text-[10px] text-navy-400">
                            {row.lastNote.author} · {formatRelative(row.lastNote.createdAt)}
                          </p>
                        </>
                      ) : (
                        <span className="text-[11px] text-navy-400">暂无备注</span>
                      )}
                    </td>
                    <td className="table-cell px-4 text-right">
                      <Link href={`/customers/${row.id}`} className="btn-ghost btn-xs">
                        打开 <Icon name="chevronRight" size={12} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* mobile cards */}
          <div className="space-y-2 lg:hidden">
            {rows.map((row) => (
              <Link
                key={row.id}
                href={`/customers/${row.id}`}
                className={cn('card block px-4 py-3', row.isOverdue && 'border-red-200 bg-red-50/30')}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-1.5 text-[13.5px] font-medium text-navy-900">
                      {row.name}
                      <Badge tone={LEVEL_TONE[row.level] ?? 'gray'}>{row.level}</Badge>
                      {row.isOverdue ? <Badge tone="red">逾期 {row.overdueDays} 天</Badge> : null}
                    </p>
                    <p className="mt-0.5 text-[11px] text-navy-500">
                      {row.code} · {row.contactName || '未填联系人'} · {row.phone || '无电话'}
                    </p>
                  </div>
                  <Icon name="chevronRight" size={16} className="mt-1 shrink-0 text-navy-300" />
                </div>
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] text-navy-500">
                  <span>询盘 {row.counts.inquiries}</span>
                  <span>采购 {row.counts.purchaseOrders}</span>
                  <span>物流 {row.counts.logisticsOrders}</span>
                  <span>最后跟进 {formatDate(row.lastFollowUpAt)}</span>
                </div>
                {row.lastNote ? <p className="mt-1.5 line-clamp-2 text-[11px] text-navy-600">{truncate(row.lastNote.content, 70)}</p> : null}
              </Link>
            ))}
          </div>

          <div className="flex justify-center sm:justify-end">
            <Pagination page={data?.page ?? 1} totalPages={data?.totalPages ?? 1} total={data?.total} onChange={setPage} />
          </div>
        </>
      )}
    </div>
  );
}
