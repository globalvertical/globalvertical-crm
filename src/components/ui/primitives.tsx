'use client';

import { useEffect, useId, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type { Tone } from '@/lib/types';
import { Icon, type IconName } from './icon';

export const TONE_CLASS: Record<Tone, string> = {
  gray: 'border-navy-200/70 bg-navy-50 text-navy-600',
  blue: 'border-sky-200 bg-sky-50 text-sky-700',
  amber: 'border-amber-200 bg-amber-50 text-amber-800',
  green: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  red: 'border-red-200 bg-red-50 text-red-700',
  copper: 'border-copper-200 bg-copper-50 text-copper-800',
  violet: 'border-violet-200 bg-violet-50 text-violet-700'
};

export function Badge({
  children,
  tone = 'gray',
  className,
  dot
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
  dot?: boolean;
}) {
  return (
    <span className={cn('chip', TONE_CLASS[tone], className)}>
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" /> : null}
      {children}
    </span>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('card', className)}>{children}</div>;
}

export function PageHeader({
  title,
  description,
  actions,
  eyebrow
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  eyebrow?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow ? <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-copper-700">{eyebrow}</div> : null}
        <h1 className="truncate text-2xl font-semibold tracking-tight text-navy-900 sm:text-[26px]">{title}</h1>
        {description ? <div className="mt-1.5 max-w-3xl text-sm text-navy-500">{description}</div> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function SectionCard({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
  id
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  id?: string;
}) {
  return (
    <section id={id} className={cn('card overflow-hidden', className)}>
      {title || actions ? (
        <header className="flex flex-col gap-2 border-b border-stone-200/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[15px] font-semibold text-navy-900">{title}</h2>
            {description ? <p className="mt-0.5 text-xs text-navy-500">{description}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </header>
      ) : null}
      <div className={cn('px-5 py-4', bodyClassName)}>{children}</div>
    </section>
  );
}

export function EmptyState({
  title = '暂无记录',
  description,
  icon = 'package',
  action,
  compact
}: {
  title?: string;
  description?: string;
  icon?: IconName;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center rounded-xl border border-dashed border-stone-300 bg-stone-50/60 text-center', compact ? 'py-8' : 'py-12')}>
      <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-white text-navy-400 shadow-sm">
        <Icon name={icon} size={20} />
      </div>
      <p className="text-sm font-medium text-navy-700">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-xs text-navy-500">{description}</p> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

export function Spinner({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg className={cn('animate-spin', className)} width={size} height={size} viewBox="0 0 24 24" fill="none" aria-label="加载中">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.2" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton h-4 w-full', className)} />;
}

export function Field({
  label,
  error,
  hint,
  required,
  children,
  className
}: {
  label?: ReactNode;
  error?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn('block', className)}>
      {label ? (
        <span className="label">
          {label}
          {required ? <span className="ml-0.5 text-red-500">*</span> : null}
        </span>
      ) : null}
      {children}
      {error ? <span className="field-error">{error}</span> : hint ? <span className="mt-1 block text-[11px] text-navy-400">{hint}</span> : null}
    </label>
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md'
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;
  const widths = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-navy-950/35 p-3 backdrop-blur-[2px] sm:p-6" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div className={cn('relative my-4 w-full animate-fade-in rounded-2xl border border-stone-200 bg-white shadow-2xl', widths[size])}>
        <header className="flex items-start justify-between gap-4 border-b border-stone-200/80 px-5 py-4">
          <div>
            <h2 id={titleId} className="text-base font-semibold text-navy-900">
              {title}
            </h2>
            {description ? <p className="mt-0.5 text-xs text-navy-500">{description}</p> : null}
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-navy-400 hover:bg-stone-100 hover:text-navy-700" aria-label="关闭">
            <Icon name="close" size={18} />
          </button>
        </header>
        <div className="max-h-[70vh] overflow-y-auto px-5 py-4">{children}</div>
        {footer ? <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-stone-200/80 bg-stone-50/50 px-5 py-3">{footer}</footer> : null}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmText = '确认',
  danger,
  loading,
  onCancel,
  onConfirm
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmText?: string;
  danger?: boolean;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onCancel} disabled={loading}>
            取消
          </button>
          <button type="button" className={danger ? 'btn bg-red-600 text-white hover:bg-red-700' : 'btn-primary'} onClick={onConfirm} disabled={loading}>
            {loading ? <Spinner size={14} /> : null}
            {confirmText}
          </button>
        </>
      }
    >
      <div className="text-sm text-navy-700">{message}</div>
    </Modal>
  );
}

export function Tabs({
  tabs,
  active,
  onChange,
  className
}: {
  tabs: Array<{ key: string; label: ReactNode; count?: number }>;
  active: string;
  onChange: (key: string) => void;
  className?: string;
}) {
  return (
    <div className={cn('flex gap-1 overflow-x-auto rounded-xl border border-stone-200 bg-white p-1', className)} role="tablist">
      {tabs.map((tab) => {
        const selected = tab.key === active;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.key)}
            className={cn(
              'flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-[13px] font-medium transition',
              selected ? 'bg-navy-900 text-white shadow-sm' : 'text-navy-600 hover:bg-stone-100'
            )}
          >
            {tab.label}
            {typeof tab.count === 'number' ? (
              <span className={cn('rounded-full px-1.5 py-0.5 text-[10px]', selected ? 'bg-white/15 text-white' : 'bg-stone-100 text-navy-500')}>{tab.count}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function StatCard({
  label,
  value,
  sub,
  icon,
  tone = 'navy',
  alert
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  icon?: IconName;
  tone?: 'navy' | 'copper' | 'red' | 'green';
  alert?: boolean;
}) {
  const iconTone = {
    navy: 'bg-navy-50 text-navy-700',
    copper: 'bg-copper-50 text-copper-700',
    red: 'bg-red-50 text-red-600',
    green: 'bg-emerald-50 text-emerald-700'
  }[tone];

  return (
    <div className={cn('card px-5 py-4', alert && 'border-red-200 bg-red-50/40')}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wider text-navy-500">{label}</p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-navy-900">{value}</p>
          {sub ? <p className="mt-1 text-[11px] text-navy-500">{sub}</p> : null}
        </div>
        {icon ? (
          <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', iconTone)}>
            <Icon name={icon} size={18} />
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function Pagination({
  page,
  totalPages,
  total,
  onChange
}: {
  page: number;
  totalPages: number;
  total?: number;
  onChange: (page: number) => void;
}) {
  if (totalPages <= 1) {
    return total !== undefined ? <p className="text-xs text-navy-400">共 {total} 条</p> : null;
  }
  return (
    <div className="flex items-center justify-between gap-3 text-xs text-navy-500">
      <span>
        第 {page} / {totalPages} 页{total !== undefined ? ` · 共 ${total} 条` : ''}
      </span>
      <div className="flex gap-1">
        <button type="button" className="btn-ghost btn-xs" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          <Icon name="chevronLeft" size={14} /> 上一页
        </button>
        <button type="button" className="btn-ghost btn-xs" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
          下一页 <Icon name="chevronRight" size={14} />
        </button>
      </div>
    </div>
  );
}

export function InlineError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-700">
      <Icon name="alert" size={14} className="mt-0.5 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

export function Th({ children, className }: { children?: ReactNode; className?: string }) {
  return <th className={cn('table-head px-3 py-2.5 font-semibold', className)}>{children}</th>;
}

export function Td({ children, className, colSpan }: { children?: ReactNode; className?: string; colSpan?: number }) {
  return (
    <td className={cn('table-cell', className)} colSpan={colSpan}>
      {children}
    </td>
  );
}
