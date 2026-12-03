'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/client/api';
import { Icon } from '@/components/ui/icon';
import { InlineError, Spinner } from '@/components/ui/primitives';
import { LocaleSwitch } from '@/components/locale-switch';

export default function LoginPage() {
  const router = useRouter();
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ account?: string; password?: string }>({});
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    const nextErrors: typeof fieldErrors = {};
    if (!account.trim()) nextErrors.account = '请输入账号';
    if (password.length < 6) nextErrors.password = '密码至少 6 位';
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setLoading(true);
    try {
      await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ account: account.trim(), password })
      });
      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      setError((err as Error).message || '账号或密码不正确');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-screen flex-col lg:flex-row">
      <div className="absolute right-5 top-5 z-20">
        <LocaleSwitch />
      </div>

      <section className="relative flex flex-col justify-between overflow-hidden border-b border-stone-200 bg-[#F8F2E7] px-8 py-10 text-navy-900 lg:w-[46%] lg:border-b-0 lg:border-r lg:px-14 lg:py-14">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(700px 420px at 92% 0%, rgba(164,107,42,.14), transparent 62%), radial-gradient(560px 380px at 0% 92%, rgba(18,42,68,.08), transparent 60%)'
          }}
        />
        <div className="relative">
          <div className="inline-flex items-center rounded-2xl bg-white px-3 py-2 shadow-lg">
            <img src="/brand/logo.png" alt="Global Vertical" className="h-8 w-auto" />
          </div>
          <h1 className="mt-10 max-w-md text-[30px] font-semibold leading-tight tracking-tight lg:text-[36px]">
            一个客户视图，
            <br />
            打通采购与物流。
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-navy-600">
            替代共享表格的客户跟单协作台：询盘、采购订单、物流轨迹在同一条订单主线上流转，状态自动同步、全程留痕。
          </p>
          <ul className="mt-8 space-y-3 text-[13px] text-navy-700">
            {[
              ['search', '顶部搜索客户名称，自动补全 / 模糊匹配 / 一键建档'],
              ['link', '采购与物流共用统一订单主表，拒绝重复录入'],
              ['history', '每次改动自动版本快照 + 审计日志，可回溯恢复'],
              ['file', '一键导出带图片与轨迹的中文 PDF 客户记录']
            ].map(([icon, text]) => (
              <li key={text} className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white text-copper-700 shadow-sm">
                  <Icon name={icon as 'search'} size={14} />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <div className="relative mt-10 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-navy-400">
          <span>Global Vertical · 中澳专线 & 跨境采购</span>
          <span className="hidden sm:inline">·</span>
          <span>PWA · Web Push · 版本快照</span>
        </div>
      </section>

      <section className="flex flex-1 items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-[420px]">
          <div className="mb-7 lg:hidden">
            <img src="/brand/logo.png" alt="Global Vertical" className="h-9 w-auto" />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-copper-700">客户经营</p>
          <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-navy-900">登录工作台</h2>
          <p className="mt-1 text-sm text-navy-500">请输入管理员分配的账号与密码；所有操作都会记录操作人与时间。</p>

          <form onSubmit={onSubmit} className="mt-7 space-y-4" noValidate>
            <label className="block">
              <span className="label">账号</span>
              <input
                className="input"
                type="text"
                autoComplete="username"
                value={account}
                onChange={(event) => setAccount(event.target.value)}
                placeholder="请输入账号"
                aria-invalid={Boolean(fieldErrors.account)}
                autoFocus
              />
              {fieldErrors.account ? <span className="field-error">{fieldErrors.account}</span> : null}
            </label>
            <label className="block">
              <span className="label">密码</span>
              <input
                className="input"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="请输入密码"
                aria-invalid={Boolean(fieldErrors.password)}
              />
              {fieldErrors.password ? <span className="field-error">{fieldErrors.password}</span> : null}
            </label>

            <InlineError message={error} />

            <button type="submit" className="btn-primary w-full py-2.5" disabled={loading}>
              {loading ? <Spinner size={16} /> : null}
              {loading ? '登录中…' : '登录'}
            </button>
          </form>

          <div className="mt-6 flex items-start gap-2 rounded-xl border border-stone-200 bg-white/70 px-3 py-2.5 text-[11.5px] leading-relaxed text-navy-500">
            <Icon name="lock" size={14} className="mt-0.5 shrink-0 text-navy-400" />
            <span>
              本系统为内部客户跟单平台，登录后可查看客户资料、采购订单与物流轨迹。没有账号请联系管理员开通；请勿把账号密码转发给外部人员。
            </span>
          </div>
        </div>
      </section>
    </main>
  );
}
