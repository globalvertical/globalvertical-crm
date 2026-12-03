'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import useSWR from 'swr';
import { apiFetch, swrFetcher } from '@/lib/client/api';
import { useRealtime } from '@/lib/client/hooks';
import { cn, initials, formatRelative } from '@/lib/utils';
import type { SessionUser } from '@/lib/auth';
import { ENTITY_LABELS } from '@/lib/types';
import { Icon, type IconName } from '@/components/ui/icon';
import { Badge, Spinner } from '@/components/ui/primitives';
import { GlobalSearch } from '@/components/global-search';
import { LocaleSwitch } from '@/components/locale-switch';
import { useToast } from '@/components/toast';

interface ShellUser extends SessionUser {
  lastLoginAt?: string | null;
}

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  type: string;
  isRead: boolean;
  createdAt: string;
}

export function AppShell({
  user,
  reminders,
  unread,
  children
}: {
  user: ShellUser;
  reminders: { dueToday: number; overdue: number; highOverdue: number };
  unread: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const toast = useToast();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const canSeeSettings = user.permissions.includes('settings.read') || user.permissions.includes('user.manage');
  const canCreateCustomer = user.permissions.includes('customer.write');

  const nav = useMemo<Array<{ href: string; label: string; icon: IconName; badge?: number; show: boolean }>>(
    () => [
      { href: '/dashboard', label: '仪表盘', icon: 'dashboard', show: true },
      { href: '/customers', label: '客户', icon: 'users', show: true },
      { href: '/orders', label: '订单中心', icon: 'orders', show: true },
      { href: '/reminders', label: '提醒中心', icon: 'reminders', badge: reminders.overdue, show: true },
      { href: '/stats', label: '跟进统计', icon: 'chart', show: true },
      { href: '/settings', label: '系统设置', icon: 'settings', show: canSeeSettings }
    ],
    [reminders.overdue, canSeeSettings]
  );

  const { connected } = useRealtime((event) => {
    if (!event.actor || event.actor === user.name) return;
    const entity = ENTITY_LABELS[event.entityType] ?? '数据';
    toast.info(`${event.actor} 更新了${entity}`, '其他同事的改动已同步，正在刷新最新数据');
    router.refresh();
  });
  const { data: notificationData, mutate } = useSWR<{ items: NotificationItem[]; unread: number }>('/api/notifications', swrFetcher, {
    refreshInterval: 60_000
  });

  useEffect(() => {
    setMobileOpen(false);
    setBellOpen(false);
  }, [pathname]);

  async function signOut() {
    setSigningOut(true);
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
      router.push('/login');
      router.refresh();
    } catch {
      toast.error('退出失败', '请刷新页面重试');
    } finally {
      setSigningOut(false);
    }
  }

  async function markAllRead() {
    try {
      await apiFetch('/api/notifications', { method: 'PATCH', body: JSON.stringify({}) });
      void mutate();
    } catch {
      /* ignore */
    }
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center gap-2 border-b border-stone-200/70 px-4">
        <Link href="/dashboard" className="flex items-center gap-2" onClick={() => setMobileOpen(false)}>
          <img src="/brand/logo.png" alt="Global Vertical" className="h-8 w-auto" />
        </Link>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-4">
        {nav
          .filter((item) => item.show)
          .map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'group flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-medium transition',
                  active ? 'bg-copper-50 text-navy-900 ring-1 ring-copper-200/70' : 'text-navy-600 hover:bg-stone-100 hover:text-navy-900'
                )}
              >
                <Icon name={item.icon} size={17} className={active ? 'text-copper-700' : 'text-navy-400 group-hover:text-navy-600'} />
                <span className="flex-1">{item.label}</span>
                {item.badge ? (
                  <span className={cn('rounded-full px-1.5 py-0.5 text-[10px] font-semibold', active ? 'bg-red-500 text-white' : 'bg-red-50 text-red-600')}>
                    {item.badge}
                  </span>
                ) : null}
              </Link>
            );
          })}
      </nav>

      <div className="border-t border-stone-200/70 p-3">
        <div className="flex items-center gap-2 rounded-xl bg-stone-50 px-2.5 py-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-navy-900 text-[11px] font-semibold text-white">
            {initials(user.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12px] font-medium text-navy-900">{user.name}</p>
            <p className="truncate text-[10.5px] text-navy-500">
              {user.roleName} · {user.email}
            </p>
          </div>
          <button type="button" onClick={signOut} disabled={signingOut} className="rounded-lg p-1.5 text-navy-400 hover:bg-white hover:text-navy-700" title="退出登录">
            {signingOut ? <Spinner size={14} /> : <Icon name="logout" size={15} />}
          </button>
        </div>
        <div className="mt-2 flex items-center justify-between px-1 text-[10px] text-navy-400">
          <span className="inline-flex items-center gap-1">
            <span className={cn('h-1.5 w-1.5 rounded-full', connected ? 'bg-emerald-500' : 'bg-navy-300')} />
            {connected ? '实时协作已连接' : '实时连接中…'}
          </span>
          <LocaleSwitch compact className="md:hidden" />
          <span>v1.0</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] border-r border-stone-200/80 bg-white/95 backdrop-blur lg:block">{sidebar}</aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-navy-950/40" onClick={() => setMobileOpen(false)} aria-hidden="true" />
          <aside className="absolute inset-y-0 left-0 w-[268px] bg-white shadow-2xl">{sidebar}</aside>
        </div>
      ) : null}

      <div className="lg:pl-[248px]">
        <header className="sticky top-0 z-20 border-b border-stone-200/70 bg-stone-50/85 backdrop-blur">
          <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-3 px-3 sm:px-5">
            <button type="button" className="rounded-xl p-2 text-navy-600 hover:bg-white lg:hidden" onClick={() => setMobileOpen(true)} aria-label="打开菜单">
              <Icon name="menu" size={20} />
            </button>
            <GlobalSearch canCreate={canCreateCustomer} />

            <div className="ml-auto flex items-center gap-1.5">
              <LocaleSwitch compact className="mr-1 hidden md:inline-flex" />
              <Link
                href="/reminders?filter=overdue"
                className={cn(
                  'hidden items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11.5px] font-medium sm:flex',
                  reminders.overdue > 0 ? 'border-red-200 bg-red-50 text-red-700' : 'border-stone-200 bg-white text-navy-600'
                )}
                title="超过 7 天未跟进的客户"
              >
                <Icon name="alert" size={14} />
                逾期 {reminders.overdue}
              </Link>

              <div className="relative">
                <button
                  type="button"
                  className="relative rounded-xl p-2 text-navy-600 hover:bg-white"
                  onClick={() => setBellOpen((open) => !open)}
                  aria-label="通知"
                >
                  <Icon name="bell" size={19} />
                  {(notificationData?.unread ?? unread) > 0 ? (
                    <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-semibold text-white">
                      {notificationData?.unread ?? unread}
                    </span>
                  ) : null}
                </button>

                {bellOpen ? (
                  <div className="absolute right-0 top-[calc(100%+8px)] w-[min(92vw,360px)] overflow-hidden rounded-xl border border-stone-200 bg-white shadow-2xl">
                    <div className="flex items-center justify-between border-b border-stone-200/70 px-3 py-2.5">
                      <span className="text-[12px] font-semibold text-navy-900">通知</span>
                      <button type="button" className="text-[11px] text-copper-700 hover:underline" onClick={markAllRead}>
                        全部已读
                      </button>
                    </div>
                    <div className="max-h-[320px] overflow-y-auto">
                      {(notificationData?.items ?? []).length === 0 ? (
                        <p className="px-3 py-6 text-center text-[11.5px] text-navy-400">暂无通知</p>
                      ) : (
                        (notificationData?.items ?? []).slice(0, 12).map((item) => (
                          <div key={item.id} className={cn('border-b border-stone-100 px-3 py-2.5 last:border-0', !item.isRead && 'bg-stone-50/70')}>
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-[12px] font-medium text-navy-900">{item.title}</p>
                              <span className="shrink-0 text-[10px] text-navy-400">{formatRelative(item.createdAt)}</span>
                            </div>
                            <p className="mt-0.5 text-[11.5px] leading-relaxed text-navy-500">{item.body}</p>
                          </div>
                        ))
                      )}
                    </div>
                    <Link href="/reminders" className="block border-t border-stone-200/70 px-3 py-2 text-center text-[11.5px] text-navy-600 hover:bg-stone-50">
                      前往提醒中心 →
                    </Link>
                  </div>
                ) : null}
              </div>

              <div className="ml-1 hidden items-center gap-2 rounded-xl border border-stone-200 bg-white px-2 py-1 sm:flex">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-navy-900 text-[9px] font-semibold text-white">
                  {initials(user.name)}
                </span>
                <span className="text-[11px] font-medium text-navy-700">{user.name.split('（')[0]}</span>
                <Badge tone="copper" className="ml-0.5">
                  {user.roleName}
                </Badge>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1440px] px-3 py-5 sm:px-5 sm:py-7">{children}</main>
      </div>
    </div>
  );
}
