'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import useSWR from 'swr';
import { apiFetch, swrFetcher } from '@/lib/client/api';
import { useDebounced } from '@/lib/client/hooks';
import { cn } from '@/lib/utils';
import { Icon } from '@/components/ui/icon';
import { Modal, Spinner, InlineError, Badge } from '@/components/ui/primitives';
import { useToast } from '@/components/toast';

interface Suggestion {
  id: string;
  code: string;
  name: string;
  company: string;
  phone: string;
  isOverdue: boolean;
  overdueDays: number;
  purchaseOrders: number;
  logisticsOrders: number;
}

const SOURCES = [
  ['REFERRAL', '老客户转介绍'],
  ['WEBSITE', '官网询盘'],
  ['FAIR', '展会'],
  ['SOCIAL', '社媒/微信'],
  ['OUTBOUND', '主动开发'],
  ['OTHER', '其他']
];

export function GlobalSearch({ canCreate }: { canCreate: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const debounced = useDebounced(query.trim(), 220);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const { data, isLoading, mutate } = useSWR<{ items: Suggestion[] }>(
    debounced.length >= 1 ? `/api/customers?mode=suggest&q=${encodeURIComponent(debounced)}` : null,
    swrFetcher,
    { keepPreviousData: true, revalidateOnFocus: true }
  );

  const items = data?.items ?? [];

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const go = useCallback(
    (id: string) => {
      setOpen(false);
      setQuery('');
      router.push(`/customers/${id}`);
    },
    [router]
  );

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, Math.max(items.length - 1, 0)));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (items[activeIndex]) go(items[activeIndex].id);
      else if (query.trim()) setCreateOpen(true);
    }
  }

  return (
    <div ref={containerRef} className="relative w-full max-w-xl">
      <div className="relative">
        <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-navy-400" />
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            setActiveIndex(0);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="搜索客户名称 / 编号 / 联系人 / 电话…"
          className="w-full rounded-xl border border-stone-200 bg-white/90 py-2 pl-9 pr-16 text-sm text-navy-900 shadow-sm outline-none transition placeholder:text-navy-300 focus:border-copper-300 focus:bg-white focus:ring-2 focus:ring-copper-100"
          aria-label="搜索客户"
          role="combobox"
          aria-expanded={open}
          aria-controls="global-search-results"
        />
        <span className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded-md border border-stone-200 px-1.5 py-0.5 text-[10px] text-navy-400 sm:block">
          Ctrl K
        </span>
      </div>

      {open && (query.trim().length > 0 || items.length > 0) ? (
        <div
          id="global-search-results"
          role="listbox"
          className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 max-h-[60vh] overflow-y-auto rounded-xl border border-stone-200 bg-white p-1.5 shadow-2xl"
        >
          {isLoading && items.length === 0 ? (
            <div className="flex items-center gap-2 px-3 py-4 text-xs text-navy-500">
              <Spinner size={14} /> 正在搜索…
            </div>
          ) : null}

          {items.map((item, index) => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={index === activeIndex}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => go(item.id)}
              className={cn(
                'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition',
                index === activeIndex ? 'bg-stone-100' : 'hover:bg-stone-50'
              )}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-navy-50 text-[11px] font-semibold text-navy-700">
                {item.name.slice(0, 1)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate text-[13px] font-medium text-navy-900">{item.name}</span>
                  {item.isOverdue ? <Badge tone="red">{item.overdueDays} 天未跟进</Badge> : null}
                </span>
                <span className="mt-0.5 flex items-center gap-2 text-[11px] text-navy-500">
                  <span className="font-mono">{item.code}</span>
                  {item.company ? <span className="truncate">{item.company}</span> : null}
                  {item.phone ? <span className="truncate">{item.phone}</span> : null}
                </span>
              </span>
              <span className="shrink-0 text-right text-[10px] text-navy-400">
                采购 {item.purchaseOrders} · 物流 {item.logisticsOrders}
              </span>
            </button>
          ))}

          {!isLoading && items.length === 0 && query.trim() ? (
            <div className="px-3 py-3 text-xs text-navy-500">
              没有匹配「{query.trim()}」的客户。
              {canCreate ? (
                <button
                  type="button"
                  className="mt-2 flex w-full items-center gap-2 rounded-lg bg-navy-900 px-3 py-2 text-left text-[12px] text-white hover:bg-navy-800"
                  onClick={() => setCreateOpen(true)}
                >
                  <Icon name="plus" size={14} /> 新建客户「{query.trim()}」
                </button>
              ) : null}
            </div>
          ) : null}

          {canCreate && items.length > 0 ? (
            <button
              type="button"
              className="mt-1 flex w-full items-center gap-2 rounded-lg border border-dashed border-stone-300 px-3 py-2 text-left text-[12px] text-navy-600 hover:border-copper-300 hover:text-copper-800"
              onClick={() => setCreateOpen(true)}
            >
              <Icon name="plus" size={14} /> 没有找到？新建客户
            </button>
          ) : null}
        </div>
      ) : null}

      <CreateCustomerModal
        open={createOpen}
        initialName={query.trim()}
        onClose={() => setCreateOpen(false)}
        onCreated={(id) => {
          setCreateOpen(false);
          setQuery('');
          void mutate();
          toast.success('客户已创建', '已自动生成客户编号与跟进计划');
          router.push(`/customers/${id}`);
        }}
      />
    </div>
  );
}

export function CreateCustomerModal({
  open,
  initialName,
  onClose,
  onCreated
}: {
  open: boolean;
  initialName?: string;
  onClose: () => void;
  onCreated?: (id: string) => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState({
    name: initialName ?? '',
    company: '',
    contactName: '',
    phone: '',
    email: '',
    wechat: '',
    country: 'Australia',
    address: '',
    source: 'REFERRAL',
    level: 'B',
    remark: ''
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setForm((current) => ({ ...current, name: initialName || current.name }));
      setError('');
    }
  }, [open, initialName]);

  function update(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit() {
    if (!form.name.trim()) {
      setError('客户名称必填');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const created = await apiFetch<{ id: string }>('/api/customers', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          name: form.name.trim(),
          tags: []
        })
      });
      onCreated?.(created.id);
    } catch (err) {
      setError((err as Error).message);
      toast.error('创建客户失败', (err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="新建客户"
      description="保存后会生成客户编号，并按艾宾浩斯节奏（第 1/2/4/7 天）自动生成跟进任务。"
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose} disabled={saving}>
            取消
          </button>
          <button type="button" className="btn-primary" onClick={submit} disabled={saving}>
            {saving ? <Spinner size={14} /> : <Icon name="check" size={15} />}
            创建客户
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <InlineError message={error} />
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className="label">
              客户名称 <span className="text-red-500">*</span>
            </span>
            <input className="input" value={form.name} onChange={(event) => update('name', event.target.value)} placeholder="公司或个人买家名称" autoFocus />
          </label>
          <label className="block">
            <span className="label">公司</span>
            <input className="input" value={form.company} onChange={(event) => update('company', event.target.value)} placeholder="AUMEI HOME PTY LTD" />
          </label>
          <label className="block">
            <span className="label">联系人</span>
            <input className="input" value={form.contactName} onChange={(event) => update('contactName', event.target.value)} placeholder="Jessica Chen" />
          </label>
          <label className="block">
            <span className="label">电话</span>
            <input className="input" value={form.phone} onChange={(event) => update('phone', event.target.value)} placeholder="+61 412 345 678" />
          </label>
          <label className="block">
            <span className="label">邮箱</span>
            <input className="input" value={form.email} onChange={(event) => update('email', event.target.value)} placeholder="name@company.com" />
          </label>
          <label className="block">
            <span className="label">微信 / WhatsApp</span>
            <input className="input" value={form.wechat} onChange={(event) => update('wechat', event.target.value)} />
          </label>
          <label className="block">
            <span className="label">国家 / 地区</span>
            <input className="input" value={form.country} onChange={(event) => update('country', event.target.value)} />
          </label>
          <label className="block sm:col-span-2">
            <span className="label">地址</span>
            <input className="input" value={form.address} onChange={(event) => update('address', event.target.value)} placeholder="Street, Suburb, State, Postcode" />
          </label>
          <label className="block">
            <span className="label">来源</span>
            <select className="input" value={form.source} onChange={(event) => update('source', event.target.value)}>
              {SOURCES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">客户等级</span>
            <select className="input" value={form.level} onChange={(event) => update('level', event.target.value)}>
              <option value="A">A 类重点</option>
              <option value="B">B 类常规</option>
              <option value="C">C 类观察</option>
            </select>
          </label>
          <label className="block sm:col-span-2">
            <span className="label">备注</span>
            <textarea className="input min-h-[70px]" value={form.remark} onChange={(event) => update('remark', event.target.value)} placeholder="背景、偏好、账期等" />
          </label>
        </div>
      </div>
    </Modal>
  );
}
