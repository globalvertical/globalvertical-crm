'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiFetch } from '@/lib/client/api';
import { InlineError, Spinner } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/icon';
import { LocaleSwitch } from '@/components/locale-switch';

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  function update(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    const next: Record<string, string> = {};
    if (form.name.trim().length < 2) next.name = '姓名至少 2 个字符';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email)) next.email = '请输入合法邮箱';
    if (form.password.length < 8) next.password = '密码至少 8 位';
    if (form.password !== form.confirm) next.confirm = '两次输入的密码不一致';
    setErrors(next);
    if (Object.keys(next).length) return;

    setLoading(true);
    try {
      await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name: form.name.trim(), email: form.email.trim(), password: form.password })
      });
      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      setError((err as Error).message || '注册失败，请重试');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center px-5 py-10">
      <div className="absolute right-5 top-5">
        <LocaleSwitch />
      </div>
      <div className="w-full max-w-[460px]">
        <div className="mb-8 flex items-center justify-between">
          <img src="/brand/logo.png" alt="Global Vertical" className="h-9 w-auto" />
          <Link href="/login" className="text-[12px] text-navy-500 hover:text-navy-800">
            已有账号？去登录
          </Link>
        </div>

        <div className="card card-pad">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-copper-700">加入工作台</p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-navy-900">创建账号</h1>
          <p className="mt-1 text-sm text-navy-500">
            第一位注册者自动获得管理员权限；之后的注册默认为只读访客，由管理员在「系统设置 → 用户权限」中调整。
          </p>

          <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
            <label className="block">
              <span className="label">姓名</span>
              <input className="input" value={form.name} onChange={(event) => update('name', event.target.value)} placeholder="如：李婷" />
              {errors.name ? <span className="field-error">{errors.name}</span> : null}
            </label>
            <label className="block">
              <span className="label">邮箱</span>
              <input className="input" type="email" value={form.email} onChange={(event) => update('email', event.target.value)} placeholder="you@company.com" />
              {errors.email ? <span className="field-error">{errors.email}</span> : null}
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="label">密码</span>
                <input className="input" type="password" value={form.password} onChange={(event) => update('password', event.target.value)} placeholder="至少 8 位" />
                {errors.password ? <span className="field-error">{errors.password}</span> : null}
              </label>
              <label className="block">
                <span className="label">确认密码</span>
                <input className="input" type="password" value={form.confirm} onChange={(event) => update('confirm', event.target.value)} placeholder="再次输入" />
                {errors.confirm ? <span className="field-error">{errors.confirm}</span> : null}
              </label>
            </div>

            <InlineError message={error} />

            <button type="submit" className="btn-primary w-full py-2.5" disabled={loading}>
              {loading ? <Spinner size={16} /> : null}
              {loading ? '创建中…' : '创建并进入工作台'}
            </button>
          </form>

          <div className="mt-5 flex items-start gap-2 rounded-lg bg-stone-50 px-3 py-2.5 text-[11.5px] leading-relaxed text-navy-500">
            <Icon name="lock" size={14} className="mt-0.5 shrink-0 text-navy-400" />
            密码使用 bcrypt 加盐存储；登录态为 HttpOnly + SameSite Cookie，服务端每次请求都会重新校验账号状态。
          </div>
        </div>
      </div>
    </main>
  );
}
