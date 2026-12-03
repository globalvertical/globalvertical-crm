'use client';

import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import useSWR from 'swr';
import { deleteJson, swrFetcher } from '@/lib/client/api';
import { useRealtime } from '@/lib/client/hooks';
import { useToast } from '@/components/toast';
import { Badge, ConfirmDialog, EmptyState, SectionCard, Skeleton, StatCard, Tabs } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/icon';
import { cn, formatDate, formatDateTime, formatRelative, money } from '@/lib/utils';
import { CUSTOMER_STATUS_LABELS, LOGISTICS_STATUS_LABELS, PURCHASE_STATUS_LABELS, SOURCE_LABELS } from '@/lib/types';
import type { CustomerDetailDTO } from '@/types/api';
import { ExportBar } from './export-bar';
import { PurchaseTab } from './purchase-tab';
import { LogisticsTab } from './logistics-tab';
import { OrdersTab } from './orders-tab';
import { NotesPanel } from './notes-panel';
import { VersionHistory } from './version-history';
import { ActivityFeed } from './activity-feed';
import { CustomerEditModal } from './customer-forms';

const LEVEL_TONE: Record<string, 'red' | 'copper' | 'gray'> = { A: 'red', B: 'copper', C: 'gray' };

export function CustomerDetail({
  customerId,
  permissions,
  currentUserName
}: {
  customerId: string;
  permissions: string[];
  currentUserName: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState('purchase');
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const { data, error, isLoading, mutate } = useSWR<CustomerDetailDTO>(`/api/customers/${customerId}`, swrFetcher, {
    refreshInterval: 45_000,
    revalidateOnFocus: true
  });

  const can = useCallback((permission: string) => permissions.includes(permission), [permissions]);
  const canEditPurchase = can('inquiry.write') || can('purchase.write');
  const canEditLogistics = can('logistics.write');
  const canLink = can('order.link');
  const canRestore = can('version.restore');
  const canDelete = can('customer.delete');

  const refresh = useCallback(() => {
    void mutate();
  }, [mutate]);

  useRealtime(
    (event) => {
      if (event.customerId && event.customerId !== customerId) return;
      if (event.actor !== currentUserName) {
        const label =
          event.type.startsWith('note')
            ? '备注'
            : event.type.startsWith('tracking')
              ? '物流轨迹'
              : event.type.startsWith('logistics')
                ? '物流订单'
                : event.type.startsWith('purchase')
                  ? '采购订单'
                  : event.type.startsWith('order')
                    ? '订单状态'
                    : '客户资料';
        toast.info(`${event.actor} 更新了${label}`, '已为你同步最新数据');
      }
      refresh();
    },
    { enabled: true }
  );

  const customer = data?.customer;
  const tabs = useMemo(
    () => [
      { key: 'purchase', label: '采购板块', count: (data?.inquiries.length ?? 0) + (data?.purchaseOrders.length ?? 0) },
      { key: 'logistics', label: '物流板块', count: data?.logisticsOrders.length ?? 0 },
      { key: 'orders', label: '订单与关联', count: data?.orders.length ?? 0 },
      { key: 'activity', label: '更新动态', count: data?.versions.length ?? 0 },
      { key: 'notes', label: '备注动态', count: data?.notes.filter((note) => !note.isDraft).length ?? 0 },
      { key: 'versions', label: '版本与审计', count: data?.versions.length ?? 0 }
    ],
    [data]
  );

  if (error) {
    return (
      <div className="card card-pad">
        <EmptyState
          title="无法加载客户"
          description={(error as Error).message}
          icon="alert"
          action={
            <Link href="/customers" className="btn-ghost btn-xs">
              返回客户列表
            </Link>
          }
        />
      </div>
    );
  }

  if (isLoading || !data || !customer) {
    return (
      <div className="space-y-4">
        <div className="card card-pad space-y-3">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-7 w-1/3" />
          <Skeleton className="h-3 w-1/2" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="card px-5 py-4">
              <Skeleton className="h-2.5 w-16" />
              <Skeleton className="mt-3 h-6 w-20" />
            </div>
          ))}
        </div>
        <div className="card card-pad">
          <Skeleton className="h-40 w-full" />
        </div>
      </div>
    );
  }

  const stats = data.stats;
  const tags = (() => {
    try {
      return JSON.parse(customer.tags || '[]') as string[];
    } catch {
      return [];
    }
  })();
  const pendingTask = data.pendingTasks[0] ?? null;

  async function confirmDelete() {
    setDeleting(true);
    try {
      await deleteJson(`/api/customers/${customerId}`);
      toast.success('客户已删除', '软删除，可在版本历史与备份中恢复');
      router.push('/customers');
      router.refresh();
    } catch (error) {
      toast.error('删除失败', (error as Error).message);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-[11.5px] text-navy-400">
        <Link href="/customers" className="hover:text-copper-700">
          客户
        </Link>
        <Icon name="chevronRight" size={12} />
        <span className="text-navy-600">{customer.name}</span>
      </div>

      <SectionCard bodyClassName="p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-navy-900">{customer.name}</h1>
              <Badge tone={LEVEL_TONE[customer.level] ?? 'gray'}>{customer.level} 类</Badge>
              <Badge tone={customer.status === 'ACTIVE' ? 'green' : 'gray'}>{CUSTOMER_STATUS_LABELS[customer.status] ?? customer.status}</Badge>
              {customer.isOverdue ? <Badge tone="red" dot>逾期 {customer.overdueDays} 天</Badge> : <Badge tone="green" dot>跟进正常</Badge>}
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-navy-500">
              <span className="font-mono">{customer.code}</span>
              {customer.company ? <span>{customer.company}</span> : null}
              <span>来源 {SOURCE_LABELS[customer.source] ?? customer.source}</span>
              <span>负责人 {customer.owner?.name ?? '未分配'}</span>
              <span>建档 {formatDate(customer.createdAt)}</span>
              {data.versions[0] ? (
                <span className="text-copper-700">
                  最近更新 {data.versions[0].createdBy?.name ?? '系统'} · {formatRelative(data.versions[0].createdAt)}
                </span>
              ) : null}
            </p>
            <div className="mt-2 grid gap-x-5 gap-y-1 text-[12px] text-navy-700 sm:grid-cols-2 lg:grid-cols-3">
              <span className="inline-flex items-center gap-1.5">
                <Icon name="user" size={13} className="text-navy-400" /> {customer.contactName || '未填联系人'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Icon name="phone" size={13} className="text-navy-400" /> {customer.phone || '未填电话'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Icon name="mail" size={13} className="text-navy-400" /> {customer.email || '未填邮箱'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Icon name="cloud" size={13} className="text-navy-400" /> {customer.wechat || '未填微信'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Icon name="pin" size={13} className="text-navy-400" /> {[customer.country, customer.address].filter(Boolean).join(' · ') || '未填地址'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Icon name="calendar" size={13} className="text-navy-400" /> 最后跟进 {formatDate(customer.lastFollowUpAt)}
              </span>
            </div>
            {tags.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1">
                {tags.map((tag) => (
                  <span key={tag} className="rounded-full bg-stone-100 px-2 py-0.5 text-[10.5px] text-navy-600">
                    #{tag}
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          <div className="flex shrink-0 flex-col items-stretch gap-2">
            <ExportBar customerId={customerId} customerName={customer.name} />
            <div className="flex flex-wrap gap-1.5 lg:justify-end">
              {can('customer.write') ? (
                <button type="button" className="btn-ghost btn-xs" onClick={() => setEditOpen(true)}>
                  <Icon name="edit" size={13} /> 编辑资料
                </button>
              ) : null}
              <Link href={`/customers/${customerId}#notes`} className="btn-ghost btn-xs" onClick={() => setTab('notes')}>
                <Icon name="edit" size={13} /> 写备注
              </Link>
              {canDelete ? (
                <button type="button" className="btn-subtle btn-xs text-red-600 hover:bg-red-50" onClick={() => setDeleteOpen(true)}>
                  <Icon name="trash" size={13} /> 删除
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {customer.remark ? (
          <div className="mt-4 rounded-xl bg-stone-50 px-3.5 py-2.5 text-[12px] leading-relaxed text-navy-700">
            <span className="mr-1 font-medium text-navy-500">客户备注：</span>
            {customer.remark}
          </div>
        ) : null}

        {pendingTask ? (
          <div className={cn('mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5', customer.isOverdue ? 'border-red-200 bg-red-50/70' : 'border-amber-200 bg-amber-50/60')}>
            <p className={cn('text-[11.5px]', customer.isOverdue ? 'text-red-700' : 'text-amber-800')}>
              <Icon name="clock" size={13} className="mr-1 inline" />
              待跟进任务：第 {pendingTask.ruleDay} 天 · 到期 {formatDateTime(pendingTask.dueAt)}
            </p>
            <Link href="/reminders" className="btn-ghost btn-xs">
              去提醒中心处理
            </Link>
          </div>
        ) : null}
      </SectionCard>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="采购询盘" value={stats.inquiries} sub="当前咨询与报价记录" icon="file" />
        <StatCard
          label="采购订单"
          value={stats.purchaseOrders}
          sub={`金额 ${money(stats.totalPurchaseAmount, stats.purchaseCurrency)}`}
          icon="package"
          tone="copper"
        />
        <StatCard
          label="物流订单"
          value={stats.logisticsOrders}
          sub={`运费 ${money(stats.totalFreight, stats.freightCurrency)}`}
          icon="ship"
        />
        <StatCard label="货物 / 轨迹" value={`${stats.items} / ${stats.trackingEvents}`} sub="图片与时间节点数" icon="link" />
      </div>

      <Tabs tabs={tabs} active={tab} onChange={setTab} />

      <div id={tab === 'notes' ? 'notes' : undefined}>
        {tab === 'purchase' ? (
          <PurchaseTab
            data={data}
            canEdit={canEditPurchase}
            canDelete={can('purchase.write')}
            onChanged={refresh}
            onOpenLogistics={() => setTab('logistics')}
            onOpenOrder={(orderId) => router.push(`/orders/${orderId}`)}
          />
        ) : null}
        {tab === 'logistics' ? (
          <LogisticsTab
            data={data}
            canEdit={canEditLogistics}
            canDelete={canEditLogistics}
            onChanged={refresh}
            onOpenOrder={(orderId) => router.push(`/orders/${orderId}`)}
          />
        ) : null}
        {tab === 'orders' ? (
          <OrdersTab
            data={data}
            canEdit={can('order.write')}
            canLink={canLink}
            canDelete={can('order.write')}
            onChanged={refresh}
            onOpenOrder={(orderId) => router.push(`/orders/${orderId}`)}
          />
        ) : null}
        {tab === 'activity' ? <ActivityFeed versions={data.versions} /> : null}
        {tab === 'notes' ? (
          <NotesPanel data={data} canEdit={can('note.write')} canDelete={can('note.write')} onChanged={refresh} />
        ) : null}
        {tab === 'versions' ? (
          <VersionHistory customerId={customerId} versions={data.versions} canRestore={canRestore} onChanged={refresh} />
        ) : null}
      </div>

      <SectionCard title="对应订单状态速览" description="采购与物流使用同一订单主表，任一板块更新都会反映在这里">
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {data.orders.map((order) => {
            const purchase = order.purchaseOrder;
            const logistics = order.logisticsOrders?.[0];
            return (
              <Link key={order.id} href={`/orders/${order.id}`} className="rounded-xl border border-stone-200 px-3 py-2.5 transition hover:border-copper-300">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-medium text-navy-800">{order.orderNo}</span>
                  <span className="text-[10px] text-navy-400">{money(order.totalAmount, order.currency)}</span>
                </div>
                <p className="mt-0.5 truncate text-[11.5px] text-navy-700">{order.title || '未命名订单'}</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {purchase ? <Badge tone="amber">采购 {PURCHASE_STATUS_LABELS[purchase.status] ?? purchase.status}</Badge> : <Badge tone="gray">无采购单</Badge>}
                  {logistics ? (
                    <Badge tone="violet">物流 {LOGISTICS_STATUS_LABELS[logistics.status] ?? logistics.status}</Badge>
                  ) : (
                    <Badge tone="gray">无物流单</Badge>
                  )}
                </div>
              </Link>
            );
          })}
          {data.orders.length === 0 ? <p className="text-[11.5px] text-navy-400">暂无订单</p> : null}
        </div>
      </SectionCard>

      <p className="px-1 text-[10.5px] text-navy-400">
        最近导出：{data.exportLogs[0] ? `${data.exportLogs[0].format} · ${formatDateTime(data.exportLogs[0].createdAt)}` : '暂无导出记录'} · 最后更新{' '}
        {formatRelative(customer.updatedAt)}
      </p>

      <CustomerEditModal open={editOpen} customer={customer} onClose={() => setEditOpen(false)} onSaved={refresh} />

      <ConfirmDialog
        open={deleteOpen}
        title={`删除客户「${customer.name}」？`}
        message={
          <>
            客户及其询盘、订单、备注将从列表隐藏（软删除）。费用与轨迹、审计日志、版本快照都会保留，管理员可从备份或版本历史恢复。
            当前关联：询盘 {stats.inquiries}、采购 {stats.purchaseOrders}、物流 {stats.logisticsOrders}。
          </>
        }
        confirmText="删除客户"
        danger
        loading={deleting}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
