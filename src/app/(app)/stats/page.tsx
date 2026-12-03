import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { reminderStats } from '@/lib/followup';
import { dashboardStats } from '@/lib/services/customers';
import { INQUIRY_STATUS_LABELS, ORDER_STATUS_LABELS, PURCHASE_STATUS_LABELS, LOGISTICS_STATUS_LABELS } from '@/lib/types';
import { dateKey, formatDate, money, num } from '@/lib/utils';
import { Badge, EmptyState, SectionCard, StatCard } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/icon';

export const dynamic = 'force-dynamic';
export const metadata = { title: '跟进统计' };

export default async function StatsPage() {
  const [dashboard, reminders, orders, inquiries, overdueCustomers, topCustomers] = await Promise.all([
    dashboardStats(),
    reminderStats(),
    prisma.orderMaster.findMany({
      where: { deletedAt: null, orderDate: { gte: new Date(Date.now() - 210 * 86_400_000) } },
      select: { orderDate: true, totalAmount: true, status: true }
    }),
    prisma.inquiry.groupBy({ by: ['followUpStatus'], where: { deletedAt: null }, _count: { followUpStatus: true } }),
    prisma.customer.findMany({
      where: { deletedAt: null, status: 'ACTIVE', isOverdue: true },
      orderBy: { overdueDays: 'desc' },
      take: 8,
      select: { id: true, name: true, code: true, overdueDays: true, owner: { select: { name: true } }, lastFollowUpAt: true }
    }),
    prisma.customer.findMany({
      where: { deletedAt: null },
      take: 6,
      orderBy: { purchaseOrders: { _count: 'desc' } },
      select: {
        id: true,
        name: true,
        code: true,
        level: true,
        isOverdue: true,
        _count: { select: { purchaseOrders: true, logisticsOrders: true, inquiries: true, orders: true } }
      }
    })
  ]);

  const months: Array<{ key: string; label: string; orders: number; amount: number }> = [];
  for (let i = 6; i >= 0; i -= 1) {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - i);
    const key = dateKey(date).slice(0, 7);
    months.push({ key, label: key, orders: 0, amount: 0 });
  }
  for (const order of orders) {
    const key = dateKey(order.orderDate).slice(0, 7);
    const bucket = months.find((month) => month.key === key);
    if (bucket) {
      bucket.orders += 1;
      bucket.amount += order.totalAmount ?? 0;
    }
  }
  const maxOrders = Math.max(...months.map((month) => month.orders), 1);
  const totalInquiries = inquiries.reduce((sum, row) => sum + row._count.followUpStatus, 0);
  const won = inquiries.find((row) => row.followUpStatus === 'WON')?._count.followUpStatus ?? 0;
  const winRate = totalInquiries ? Math.round((won / totalInquiries) * 100) : 0;
  const avgOverdue = overdueCustomers.length
    ? Math.round(overdueCustomers.reduce((sum, row) => sum + row.overdueDays, 0) / overdueCustomers.length)
    : 0;

  const orderStatusGroups = orders.reduce<Record<string, number>>((acc, order) => {
    acc[order.status] = (acc[order.status] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-copper-700">经营分析</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-navy-900">跟进统计</h1>
        <p className="mt-1 text-sm text-navy-500">询盘转化、订单趋势、逾期分布与团队跟进效率。</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="客户总数" value={dashboard.customers} sub={`合作中 ${dashboard.activeCustomers} · 本月新增 ${dashboard.newThisMonth}`} icon="users" />
        <StatCard label="询盘转化率" value={`${winRate}%`} sub={`成交 ${won} / 询盘 ${totalInquiries}`} icon="chart" tone="green" />
        <StatCard label="采购金额合计" value={money(dashboard.purchaseAmount)} sub={`采购订单 ${dashboard.purchases} 单`} icon="package" tone="copper" />
        <StatCard label="物流运费合计" value={money(dashboard.freightAmount)} sub={`物流订单 ${dashboard.logistics} 单`} icon="ship" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <SectionCard title="近 7 个月订单趋势" description="统一订单数量与金额">
          <div className="flex h-48 items-end gap-2">
            {months.map((month) => {
              const height = Math.max(6, Math.round((month.orders / maxOrders) * 100));
              return (
                <div key={month.key} className="flex flex-1 flex-col items-center justify-end gap-1">
                  <span className="text-[10px] text-navy-500">{month.orders}</span>
                  <div className="flex w-full items-end justify-center" style={{ height: '120px' }}>
                    <div
                      className="w-full rounded-t-md bg-gradient-to-t from-navy-800 to-navy-500"
                      style={{ height: `${height}%` }}
                      title={`${month.label} · ${month.orders} 单 · ${money(month.amount)}`}
                    />
                  </div>
                  <span className="text-[10px] text-navy-400">{month.key.slice(5)} 月</span>
                </div>
              );
            })}
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <div className="rounded-lg bg-stone-50 px-3 py-2 text-[11px] text-navy-600">
              近 7 个月订单金额：<span className="font-semibold text-navy-900">{money(months.reduce((sum, month) => sum + month.amount, 0))}</span>
            </div>
            <div className="rounded-lg bg-stone-50 px-3 py-2 text-[11px] text-navy-600">
              预警：<span className="font-semibold text-navy-900">逾期 {reminders.overdue} 个</span> · 高逾期 {reminders.highOverdue} 个 · 平均逾期 {avgOverdue} 天
            </div>
          </div>
        </SectionCard>

        <SectionCard title="询盘状态分布" description="当前所有询盘跟进阶段">
          {inquiries.length === 0 ? (
            <EmptyState compact title="暂无询盘" icon="file" />
          ) : (
            <div className="space-y-2.5">
              {inquiries.map((row) => {
                const count = row._count.followUpStatus;
                const total = totalInquiries || 1;
                return (
                  <div key={row.followUpStatus}>
                    <div className="mb-1 flex items-center justify-between text-[11.5px] text-navy-700">
                      <span>{INQUIRY_STATUS_LABELS[row.followUpStatus] ?? row.followUpStatus}</span>
                      <span className="text-navy-500">
                        {count} · {Math.round((count / total) * 100)}%
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-stone-100">
                      <div className="h-full rounded-full bg-copper-600/80" style={{ width: `${Math.max(4, (count / total) * 100)}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-1.5">
            {Object.entries(orderStatusGroups).map(([status, count]) => (
              <Badge key={status} tone="blue">
                {ORDER_STATUS_LABELS[status] ?? status} {count}
              </Badge>
            ))}
          </div>
        </SectionCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="逾期客户（按逾期天数）" description="超过 7 天未跟进自动标记高逾期" bodyClassName="p-0">
          {overdueCustomers.length === 0 ? (
            <div className="p-4">
              <EmptyState compact title="暂无逾期客户" icon="check" />
            </div>
          ) : (
            <ul className="divide-y divide-stone-200/70">
              {overdueCustomers.map((customer) => (
                <li key={customer.id} className="flex items-center gap-2 px-5 py-2.5">
                  <Icon name="alert" size={14} className="text-red-500" />
                  <Link href={`/customers/${customer.id}`} className="text-[12.5px] font-medium text-navy-800 hover:text-copper-700">
                    {customer.name}
                  </Link>
                  <span className="text-[10.5px] text-navy-400">{customer.code}</span>
                  <span className="ml-auto text-[11px] text-red-600">{customer.overdueDays} 天未跟进</span>
                  <span className="text-[10.5px] text-navy-400">{customer.owner?.name ?? '未分配'}</span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="客户订单排行" description="按采购订单数量" bodyClassName="p-0">
          <div className="scroll-x">
            <table className="w-full min-w-[520px]">
              <thead>
                <tr>
                  <th className="table-head px-4 py-2">客户</th>
                  <th className="table-head px-3 py-2">询盘</th>
                  <th className="table-head px-3 py-2">采购</th>
                  <th className="table-head px-3 py-2">物流</th>
                  <th className="table-head px-3 py-2">状态</th>
                </tr>
              </thead>
              <tbody>
                {topCustomers.map((customer) => (
                  <tr key={customer.id}>
                    <td className="table-cell px-4">
                      <Link href={`/customers/${customer.id}`} className="text-[12px] font-medium text-navy-800 hover:text-copper-700">
                        {customer.name}
                      </Link>
                      <p className="text-[10px] text-navy-400">{customer.code}</p>
                    </td>
                    <td className="table-cell">{customer._count.inquiries}</td>
                    <td className="table-cell">{customer._count.purchaseOrders}</td>
                    <td className="table-cell">{customer._count.logisticsOrders}</td>
                    <td className="table-cell">
                      {customer.isOverdue ? <Badge tone="red">逾期</Badge> : <Badge tone="green">正常</Badge>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>

      <SectionCard title="采购与物流状态对照" description="两套状态通过统一订单主表映射">
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-xl border border-amber-200/70 bg-amber-50/40 p-3">
            <p className="mb-1.5 text-[11px] font-semibold text-amber-900">采购订单状态</p>
            <div className="flex flex-wrap gap-1">
              {Object.values(PURCHASE_STATUS_LABELS).map((label) => (
                <span key={label} className="rounded bg-white/80 px-1.5 py-0.5 text-[10px] text-amber-800">
                  {label}
                </span>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-violet-200/70 bg-violet-50/40 p-3">
            <p className="mb-1.5 text-[11px] font-semibold text-violet-900">物流订单状态</p>
            <div className="flex flex-wrap gap-1">
              {Object.values(LOGISTICS_STATUS_LABELS).map((label) => (
                <span key={label} className="rounded bg-white/80 px-1.5 py-0.5 text-[10px] text-violet-800">
                  {label}
                </span>
              ))}
            </div>
          </div>
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-navy-500">
          统一订单状态取采购与物流两条线中「更靠后」的阶段：例如采购为「生产中」、物流为「运输中」时，统一订单显示「在途」；两边都会读到同一状态，避免各说各话。
          最近一次统计时间：{formatDate(new Date())}，任务完成率 {num(reminders.completedToday, 0)} / {num(reminders.pendingTasks + reminders.completedToday, 0)}。
        </p>
      </SectionCard>
    </div>
  );
}
