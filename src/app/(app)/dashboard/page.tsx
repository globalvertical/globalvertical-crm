import Link from 'next/link';
import { getSessionUser } from '@/lib/auth';
import { dashboardStats } from '@/lib/services/customers';
import { listReminderTasks, reminderStats } from '@/lib/followup';
import { AUDIT_ACTION_LABELS, ENTITY_LABELS, ORDER_STATUS_LABELS, TASK_CHANNEL_LABELS } from '@/lib/types';
import { formatDate, formatDateTime, formatRelative, money } from '@/lib/utils';
import { Badge, EmptyState, SectionCard, StatCard } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/icon';
import { NewCustomerButton } from '@/components/new-customer-button';
import { PushBanner } from '@/components/push-setup';

export const dynamic = 'force-dynamic';
export const metadata = { title: '仪表盘' };

export default async function DashboardPage() {
  const user = await getSessionUser();
  const [stats, reminders, todayTasks, overdueTasks] = await Promise.all([
    dashboardStats(),
    reminderStats(),
    listReminderTasks({ filter: 'today', take: 6 }),
    listReminderTasks({ filter: 'overdue', take: 6 })
  ]);

  const greetingHour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Shanghai', hour: '2-digit', hour12: false }).format(new Date()));
  const greeting = greetingHour < 11 ? '早上好' : greetingHour < 14 ? '中午好' : greetingHour < 18 ? '下午好' : '晚上好';
  const firstName = user?.name?.split(/[（(]/)[0] ?? '同事';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-copper-700">经营概览 · {formatDate(new Date())}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-navy-900">
            {greeting}，{firstName}
          </h1>
          <p className="mt-1 text-sm text-navy-500">采购与物流两条线共用一个订单主线，今天优先处理逾期客户与到港节点。</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <NewCustomerButton canCreate={Boolean(user?.permissions.includes('customer.write'))} />
          <Link href="/reminders" className="btn-ghost">
            <Icon name="reminders" size={15} /> 提醒中心
          </Link>
          <Link href="/orders" className="btn-primary">
            <Icon name="orders" size={15} /> 订单中心
          </Link>
        </div>
      </div>

      {reminders.overdue > 0 ? (
        <Link
          href="/reminders?filter=overdue"
          className="flex flex-col gap-2 rounded-2xl border border-red-200 bg-red-50/70 px-4 py-3 transition hover:border-red-300 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-7 w-7 items-center justify-center rounded-lg bg-red-100 text-red-600">
              <Icon name="alert" size={16} />
            </span>
            <div>
              <p className="text-[13px] font-semibold text-red-800">
                有 {reminders.overdue} 个客户超过 {stats.overdue > 0 ? 7 : 7} 天未跟进（高逾期 {reminders.highOverdue} 个）
              </p>
              <p className="text-[11.5px] text-red-700/80">今天需跟进 {reminders.dueToday} 个 · 待处理任务 {reminders.pendingTasks} 条，点击进入提醒中心优先处理。</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-[12px] font-medium text-red-700">
            立即处理 <Icon name="arrowRight" size={14} />
          </span>
        </Link>
      ) : null}

      <PushBanner />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="客户总数" value={stats.customers} sub={`合作中 ${stats.activeCustomers} · 本月新增 ${stats.newThisMonth}`} icon="users" />
        <StatCard label="今日需跟进" value={reminders.dueToday} sub={`待处理任务 ${reminders.pendingTasks} 条`} icon="reminders" tone="copper" />
        <StatCard
          label="逾期客户"
          value={reminders.overdue}
          sub={`其中高逾期（>7 天）${reminders.highOverdue} 个`}
          icon="alert"
          tone="red"
          alert={reminders.overdue > 0}
        />
        <StatCard label="本周已完成跟进" value={stats.completedThisWeek} sub="完成任务会重置艾宾浩斯节奏" icon="check" tone="green" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="采购询盘" value={stats.inquiries} sub="累计询盘记录" icon="file" />
        <StatCard label="采购订单" value={stats.purchases} sub="含生产中 / 待发运" icon="package" />
        <StatCard label="物流订单" value={stats.logistics} sub="海运 / 空运 / 快递" icon="ship" />
        <StatCard label="统一订单" value={stats.orders} sub="采购与物流共享主表" icon="link" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.45fr_1fr]">
        <div className="space-y-4">
          <SectionCard
            title={
              <span className="flex items-center gap-2">
                今日跟进任务 <Badge tone="copper">{todayTasks.length}</Badge>
              </span>
            }
            description="第 1/2/4/7 天自动生成；完成后自动为下一个节点续期"
            actions={
              <Link href="/reminders" className="text-[12px] font-medium text-copper-700 hover:underline">
                查看全部
              </Link>
            }
            bodyClassName="p-0"
          >
            {todayTasks.length === 0 ? (
              <div className="p-4">
                <EmptyState compact title="今天没有到期任务" description="所有客户都在跟进节奏内，保持这个状态。" icon="check" />
              </div>
            ) : (
              <ul className="divide-y divide-stone-200/70">
                {todayTasks.map((task) => (
                  <li key={task.id} className="flex flex-wrap items-center gap-2 px-5 py-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-copper-50 text-copper-700">
                      <Icon name="clock" size={15} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link href={`/customers/${task.customer.id}`} className="truncate text-[13px] font-medium text-navy-900 hover:text-copper-700">
                        {task.customer.name}
                      </Link>
                      <p className="text-[11px] text-navy-500">
                        第 {task.ruleDay} 天 · {formatRelative(task.dueAt)} · 负责人 {task.customer.owner?.name ?? '未分配'}
                      </p>
                    </div>
                    <Badge tone="amber">{TASK_CHANNEL_LABELS[task.channel] ?? task.channel}</Badge>
                    <Link href="/reminders" className="btn-ghost btn-xs">
                      处理
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard
            title="逾期客户"
            description="超过 7 天未跟进，客户列表已置顶"
            actions={
              <Link href="/customers?overdue=1" className="text-[12px] font-medium text-copper-700 hover:underline">
                全部逾期
              </Link>
            }
            bodyClassName="p-0"
          >
            {overdueTasks.length === 0 ? (
              <div className="p-4">
                <EmptyState compact title="没有逾期客户" icon="sparkles" />
              </div>
            ) : (
              <ul className="divide-y divide-stone-200/70">
                {overdueTasks.map((task) => (
                  <li key={task.id} className="flex flex-wrap items-center gap-2 px-5 py-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
                      <Icon name="alert" size={15} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link href={`/customers/${task.customer.id}`} className="truncate text-[13px] font-medium text-navy-900 hover:text-copper-700">
                        {task.customer.name}
                      </Link>
                      <p className="text-[11px] text-red-600">
                        已逾期 {task.customer.overdueDays} 天 · 任务到期 {formatDate(task.dueAt)}
                      </p>
                    </div>
                    <Link href={`/customers/${task.customer.id}`} className="btn-ghost btn-xs">
                      去跟进
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="最近更新客户" bodyClassName="p-0">
            <div className="grid gap-0 sm:grid-cols-2">
              {stats.recentCustomers.map((customer) => (
                <Link
                  key={customer.id}
                  href={`/customers/${customer.id}`}
                  className="flex items-center gap-3 border-b border-stone-200/60 px-5 py-3 transition hover:bg-stone-50"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-50 text-[11px] font-semibold text-navy-700">
                    {customer.name.slice(0, 1)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-navy-900">{customer.name}</p>
                    <p className="text-[10.5px] text-navy-500">
                      {customer.code} · 询盘 {customer._count.inquiries} · 采购 {customer._count.purchaseOrders} · 物流 {customer._count.logisticsOrders}
                    </p>
                  </div>
                  {customer.isOverdue ? <Badge tone="red">{customer.overdueDays}d</Badge> : null}
                </Link>
              ))}
            </div>
          </SectionCard>
        </div>

        <div className="space-y-4">
          <SectionCard title="订单阶段分布" description="统一订单主表状态">
            <div className="space-y-2.5">
              {stats.stageCounts.length === 0 ? <EmptyState compact title="暂无订单" icon="orders" /> : null}
              {stats.stageCounts.map((stage) => {
                const total = stats.stageCounts.reduce((sum, item) => sum + item.count, 0) || 1;
                const percent = Math.round((stage.count / total) * 100);
                return (
                  <div key={stage.status}>
                    <div className="mb-1 flex items-center justify-between text-[11.5px]">
                      <span className="flex items-center gap-1.5 text-navy-700">
                        <span className="h-2 w-2 rounded-full bg-navy-300" />
                        {ORDER_STATUS_LABELS[stage.status] ?? stage.status}
                      </span>
                      <span className="text-navy-500">
                        {stage.count} · {percent}%
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-stone-100">
                      <div className="h-full rounded-full bg-copper-600/80" style={{ width: `${Math.max(percent, 4)}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-4 flex items-center justify-between rounded-xl bg-stone-50 px-3 py-2 text-[11px] text-navy-600">
              <span>采购金额合计</span>
              <span className="font-semibold text-navy-900">{money(stats.purchaseAmount)}</span>
            </div>
            <div className="mt-2 flex items-center justify-between rounded-xl bg-stone-50 px-3 py-2 text-[11px] text-navy-600">
              <span>物流运费合计</span>
              <span className="font-semibold text-navy-900">{money(stats.freightAmount)}</span>
            </div>
          </SectionCard>

          <SectionCard title="最近操作动态" description="审计日志（不可删除）" bodyClassName="p-0">
            <ul className="divide-y divide-stone-200/60">
              {stats.recentEvents.length === 0 ? (
                <li className="p-4">
                  <EmptyState compact title="暂无动态" icon="history" />
                </li>
              ) : null}
              {stats.recentEvents.map((event) => (
                <li key={event.id} className="px-5 py-2.5">
                  <div className="flex items-start gap-2">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-copper-500" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] leading-snug text-navy-800">
                        <span className="font-medium">{event.actorName}</span>
                        <span className="mx-1 text-navy-400">·</span>
                        {AUDIT_ACTION_LABELS[event.action] ?? event.action}
                        <span className="mx-1 text-navy-400">·</span>
                        {ENTITY_LABELS[event.entityType] ?? event.entityType}
                      </p>
                      <p className="mt-0.5 text-[10px] text-navy-400">{formatDateTime(event.createdAt)}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </SectionCard>

          <SectionCard title="快捷操作">
            <div className="grid grid-cols-2 gap-2">
              <Link href="/customers" className="rounded-xl border border-stone-200 px-3 py-2.5 text-[12px] text-navy-700 hover:border-copper-300 hover:text-copper-800">
                <Icon name="users" size={15} className="mb-1 block text-copper-600" /> 客户列表
              </Link>
              <Link href="/orders" className="rounded-xl border border-stone-200 px-3 py-2.5 text-[12px] text-navy-700 hover:border-copper-300 hover:text-copper-800">
                <Icon name="orders" size={15} className="mb-1 block text-copper-600" /> 统一订单
              </Link>
              <Link href="/stats" className="rounded-xl border border-stone-200 px-3 py-2.5 text-[12px] text-navy-700 hover:border-copper-300 hover:text-copper-800">
                <Icon name="chart" size={15} className="mb-1 block text-copper-600" /> 跟进统计
              </Link>
              <Link href="/settings" className="rounded-xl border border-stone-200 px-3 py-2.5 text-[12px] text-navy-700 hover:border-copper-300 hover:text-copper-800">
                <Icon name="settings" size={15} className="mb-1 block text-copper-600" /> 系统设置
              </Link>
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
