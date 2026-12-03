'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { patchJson, postJson, swrFetcher } from '@/lib/client/api';
import { useRealtime } from '@/lib/client/hooks';
import { useToast } from '@/components/toast';
import { Badge, EmptyState, SectionCard, Skeleton, StatCard, Tabs } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/icon';
import { cn, formatDate, formatDateTime, formatRelative } from '@/lib/utils';
import { TASK_CHANNEL_LABELS } from '@/lib/types';
import type { FollowUpTaskDTO } from '@/types/api';
import { PushSetupPanel } from '@/components/push-setup';

interface RemindersResponse {
  stats: {
    dueToday: number;
    overdue: number;
    highOverdue: number;
    pendingTasks: number;
    completedToday: number;
    upcoming: number;
    totalCustomers: number;
    digestMessage: string;
  };
  tasks: FollowUpTaskDTO[];
  recentDone: Array<FollowUpTaskDTO & { customer?: { id: string; name: string } }>;
}

const FILTERS = [
  { key: 'today', label: '今日待跟进' },
  { key: 'overdue', label: '逾期' },
  { key: 'upcoming', label: '未来' },
  { key: 'done', label: '已完成' },
  { key: 'all', label: '全部' }
];

export function ReminderCenter({ canWrite, permissions }: { canWrite: boolean; permissions: string[] }) {
  const toast = useToast();
  const [filter, setFilter] = useState('today');
  const [busyId, setBusyId] = useState('');
  const [generating, setGenerating] = useState(false);

  const { data, isLoading, mutate } = useSWR<RemindersResponse>(`/api/reminders?filter=${filter}`, swrFetcher, {
    refreshInterval: 60_000
  });

  useRealtime(
    () => {
      void mutate();
    },
    { enabled: true }
  );

  const stats = data?.stats;
  const tasks = data?.tasks ?? [];

  const tabs = useMemo(
    () =>
      FILTERS.map((item) => ({
        key: item.key,
        label: item.label,
        count:
          item.key === 'today'
            ? stats?.dueToday
            : item.key === 'overdue'
              ? stats?.overdue
              : item.key === 'upcoming'
                ? stats?.upcoming
                : item.key === 'done'
                  ? stats?.completedToday
                  : stats?.pendingTasks
      })),
    [stats]
  );

  async function complete(task: FollowUpTaskDTO) {
    setBusyId(task.id);
    try {
      await patchJson(`/api/reminders/${task.id}`, { status: 'DONE', note: '已完成电话/微信跟进' });
      toast.success('已标记完成', '客户跟进时间已刷新，艾宾浩斯节奏重新开始');
      void mutate();
    } catch (error) {
      toast.error('操作失败', (error as Error).message);
    } finally {
      setBusyId('');
    }
  }

  async function snooze(task: FollowUpTaskDTO, days: number) {
    setBusyId(task.id);
    try {
      await patchJson(`/api/reminders/${task.id}`, { status: 'SNOOZED', snoozeDays: days });
      toast.info(`已延后 ${days} 天`, '任务会在新的到期日回到列表');
      void mutate();
    } catch (error) {
      toast.error('操作失败', (error as Error).message);
    } finally {
      setBusyId('');
    }
  }

  async function generate() {
    setGenerating(true);
    try {
      const result = await postJson<{ created: number; scanned: number }>('/api/reminders/generate', {});
      toast.success('已重新计算跟进任务', `扫描 ${result.scanned} 个客户，新增 ${result.created} 条任务（幂等，不会重复）`);
      void mutate();
    } catch (error) {
      toast.error('生成失败', (error as Error).message);
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-copper-700">跟进引擎</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-navy-900">提醒中心</h1>
          <p className="mt-1 text-sm text-navy-500">
            艾宾浩斯节奏：首次咨询 / 最后跟进后的第 1、2、4、7 天自动生成任务；超过 7 天未跟进标记为高逾期。
          </p>
        </div>
        {canWrite ? (
          <button type="button" className="btn-ghost" onClick={generate} disabled={generating}>
            <Icon name="refresh" size={15} className={cn(generating && 'animate-spin')} />
            {generating ? '计算中…' : '重新生成任务'}
          </button>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="今日需跟进" value={stats?.dueToday ?? '—'} sub={stats?.digestMessage ?? ''} icon="clock" tone="copper" />
        <StatCard label="逾期客户" value={stats?.overdue ?? '—'} sub={`高逾期（>7 天）${stats?.highOverdue ?? 0} 个`} icon="alert" tone="red" alert={(stats?.overdue ?? 0) > 0} />
        <StatCard label="待处理任务" value={stats?.pendingTasks ?? '—'} sub={`未来任务 ${stats?.upcoming ?? 0} 条`} icon="reminders" />
        <StatCard label="今日已完成" value={stats?.completedToday ?? '—'} sub={`活跃客户 ${stats?.totalCustomers ?? 0} 个`} icon="check" tone="green" />
      </div>

      <SectionCard title="桌面通知与降级配置" bodyClassName="space-y-3">
        <PushSetupPanel />
        {permissions.includes('settings.write') ? (
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-navy-500">
            <Link href="/settings?tab=reminders" className="btn-ghost btn-xs">
              <Icon name="settings" size={13} /> 配置提醒规则 / Webhook
            </Link>
            <span>浏览器关闭时依赖 PWA Service Worker 推送与定时任务；企业微信 / 钉钉 / 邮件 Webhook 可在设置页启用。</span>
          </div>
        ) : null}
      </SectionCard>

      <Tabs tabs={tabs} active={filter} onChange={setFilter} />

      <SectionCard bodyClassName="p-0">
        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-12 w-full" />
            ))}
          </div>
        ) : tasks.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="该分类暂无任务"
              description="任务由系统按艾宾浩斯节奏自动生成；也可以点击右上角「重新生成任务」。"
              icon="check"
            />
          </div>
        ) : (
          <ul className="divide-y divide-stone-200/70">
            {tasks.map((task) => {
              const overdue = new Date(task.dueAt).getTime() < Date.now() && task.status === 'PENDING';
              return (
                <li key={task.id} className={cn('flex flex-wrap items-center gap-2 px-5 py-3', overdue && 'bg-red-50/30')}>
                  <span
                    className={cn(
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                      task.status === 'DONE' ? 'bg-emerald-50 text-emerald-600' : overdue ? 'bg-red-100 text-red-600' : 'bg-copper-50 text-copper-700'
                    )}
                  >
                    <Icon name={task.status === 'DONE' ? 'check' : overdue ? 'alert' : 'clock'} size={15} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link href={`/customers/${task.customerId}`} className="truncate text-[13px] font-medium text-navy-900 hover:text-copper-700">
                        {task.customer?.name ?? task.title}
                      </Link>
                      <Badge tone="amber">第 {task.ruleDay} 天</Badge>
                      {task.customer?.isOverdue ? <Badge tone="red">逾期 {task.customer.overdueDays} 天</Badge> : null}
                      <Badge tone="gray">{TASK_CHANNEL_LABELS[task.channel] ?? task.channel}</Badge>
                      {task.status === 'DONE' ? <Badge tone="green">已完成</Badge> : null}
                      {task.status === 'SNOOZED' ? <Badge tone="violet">已延后</Badge> : null}
                    </div>
                    <p className="mt-0.5 text-[11px] text-navy-500">
                      到期 {formatDateTime(task.dueAt)} · {formatRelative(task.dueAt)} · 负责人 {task.customer?.owner?.name ?? '未分配'}
                      {task.note ? ` · ${task.note}` : ''}
                    </p>
                  </div>
                  {canWrite && task.status !== 'DONE' ? (
                    <div className="flex flex-wrap gap-1">
                      <button type="button" className="btn-primary btn-xs" onClick={() => void complete(task)} disabled={busyId === task.id}>
                        <Icon name="check" size={12} /> 完成跟进
                      </button>
                      <button type="button" className="btn-ghost btn-xs" onClick={() => void snooze(task, 1)} disabled={busyId === task.id}>
                        延后 1 天
                      </button>
                      <button type="button" className="btn-subtle btn-xs" onClick={() => void snooze(task, 3)} disabled={busyId === task.id}>
                        3 天
                      </button>
                    </div>
                  ) : (
                    <Link href={`/customers/${task.customerId}`} className="btn-ghost btn-xs">
                      查看客户
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>

      <SectionCard title="最近完成的跟进" description="完成后自动重置该客户的提醒节奏" bodyClassName="p-0">
        {(data?.recentDone ?? []).length === 0 ? (
          <p className="px-5 py-4 text-[11.5px] text-navy-400">暂无完成记录</p>
        ) : (
          <ul className="divide-y divide-stone-200/70">
            {(data?.recentDone ?? []).map((task) => (
              <li key={task.id} className="flex items-center gap-2 px-5 py-2.5 text-[11.5px] text-navy-600">
                <Icon name="check" size={13} className="text-emerald-600" />
                <Link href={`/customers/${task.customerId}`} className="font-medium text-navy-800 hover:text-copper-700">
                  {task.customer?.name ?? task.title}
                </Link>
                <span className="text-navy-400">第 {task.ruleDay} 天任务</span>
                <span className="ml-auto text-[10.5px] text-navy-400">
                  {task.completedBy?.name ?? '—'} · {task.completedAt ? formatDate(task.completedAt) : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  );
}
