'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/client/api';
import { Icon } from '@/components/ui/icon';
import { Spinner } from '@/components/ui/primitives';
import { useToast } from '@/components/toast';

type PushState = 'unknown' | 'unsupported' | 'default' | 'granted' | 'denied' | 'subscribed' | 'working';

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(normalized);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

export function usePushSubscription() {
  const [state, setState] = useState<PushState>('unknown');
  const [configured, setConfigured] = useState(true);
  const toast = useToast();

  useEffect(() => {
    let cancelled = false;
    async function inspect() {
      if (typeof window === 'undefined') return;
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        if (!cancelled) setState('unsupported');
        return;
      }
      try {
        const info = await apiFetch<{ configured: boolean; subscriptions: number }>('/api/push');
        if (cancelled) return;
        setConfigured(info.configured);
        if (info.subscriptions > 0) {
          setState('subscribed');
          return;
        }
        setState(Notification.permission === 'granted' ? 'granted' : Notification.permission === 'denied' ? 'denied' : 'default');
      } catch {
        if (!cancelled) setState('default');
      }
    }
    void inspect();
    return () => {
      cancelled = true;
    };
  }, []);

  const subscribe = useCallback(async () => {
    setState('working');
    try {
      if (!('serviceWorker' in navigator)) throw new Error('当前浏览器不支持 Service Worker');
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'denied' : 'default');
        toast.error('未获得通知权限', '请在浏览器地址栏左侧的站点设置中允许通知，或依赖站内提醒中心。');
        return false;
      }
      const info = await apiFetch<{ publicKey: string; configured: boolean }>('/api/push');
      if (!info.configured || !info.publicKey) throw new Error('服务器未配置 VAPID 密钥，暂时只能使用站内提醒');
      const registration = await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(info.publicKey)
        });
      }
      const json = subscription.toJSON() as { endpoint?: string; keys?: { p256dh: string; auth: string } };
      if (!json.endpoint || !json.keys) throw new Error('订阅信息不完整');
      await apiFetch('/api/push', {
        method: 'POST',
        body: JSON.stringify({ endpoint: json.endpoint, keys: json.keys })
      });
      setState('subscribed');
      toast.success('桌面通知已开启', '每天 09:00（可配置）会推送「今日需跟进客户 X 个，逾期客户 Y 个」。');
      return true;
    } catch (error) {
      setState('default');
      toast.error('开启桌面通知失败', (error as Error).message);
      return false;
    }
  }, [toast]);

  const sendTest = useCallback(async () => {
    try {
      const result = await apiFetch<{ sent: number; failed: number }>('/api/push', { method: 'PUT' });
      if (result.sent > 0) toast.success('测试通知已发送', '请查看系统通知中心。');
      else toast.info('没有可用的订阅', '请先点击「开启桌面通知」。');
    } catch (error) {
      toast.error('发送测试通知失败', (error as Error).message);
    }
  }, [toast]);

  return { state, configured, subscribe, sendTest };
}

export function PushBanner() {
  const { state, configured, subscribe } = usePushSubscription();

  if (state === 'subscribed' || state === 'working' || state === 'denied' || state === 'unsupported' || !configured) return null;

  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-copper-200 bg-copper-50/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex h-7 w-7 items-center justify-center rounded-lg bg-white text-copper-700">
          <Icon name="bell" size={15} />
        </span>
        <div>
          <p className="text-[13px] font-semibold text-navy-900">开启浏览器桌面提醒，逾期客户不再漏跟</p>
          <p className="text-[11.5px] text-navy-600">PWA 推送每天 09:00 汇总「今日需跟进 X 个 / 逾期 Y 个」，关闭浏览器也能收到。</p>
        </div>
      </div>
      <button type="button" className="btn-copper shrink-0" onClick={() => void subscribe()}>
        <Icon name="bell" size={14} /> 开启桌面通知
      </button>
    </div>
  );
}

export function PushSetupPanel() {
  const { state, configured, subscribe, sendTest } = usePushSubscription();

  const statusLabel: Record<PushState, string> = {
    unknown: '检测中…',
    unsupported: '浏览器不支持 Web Push',
    default: '未开启',
    granted: '已授权，等待订阅',
    denied: '已被浏览器拒绝',
    subscribed: '已开启',
    working: '订阅中…'
  };

  return (
    <div className="rounded-xl border border-stone-200 bg-stone-50/60 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[13px] font-medium text-navy-900">桌面通知（Web Push）</p>
          <p className="mt-0.5 text-[11.5px] text-navy-500">
            状态：<span className={state === 'subscribed' ? 'font-medium text-emerald-600' : state === 'denied' ? 'font-medium text-red-600' : ''}>{statusLabel[state]}</span>
            {!configured ? ' · 服务端未配置 VAPID 密钥' : ''}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" className="btn-ghost btn-xs" onClick={() => void sendTest()} disabled={state !== 'subscribed'}>
            发送测试
          </button>
          <button type="button" className="btn-primary btn-xs" onClick={() => void subscribe()} disabled={state === 'subscribed' || state === 'working'}>
            {state === 'working' ? <Spinner size={12} /> : null}
            {state === 'subscribed' ? '已订阅' : '开启通知'}
          </button>
        </div>
      </div>
      <p className="mt-2 text-[10.5px] leading-relaxed text-navy-400">
        授权步骤：点击「开启通知」→ 浏览器地址栏左侧允许通知 → 订阅成功。若浏览器不支持或被拒绝，系统会降级为站内提醒中心 + 每日定时汇总邮件/企业微信/钉钉 Webhook。
      </p>
    </div>
  );
}
