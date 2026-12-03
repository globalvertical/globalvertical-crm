'use client';

import { useState } from 'react';
import { downloadFile } from '@/lib/client/api';
import { useToast } from '@/components/toast';
import { Icon } from '@/components/ui/icon';
import { Spinner } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

export function ExportBar({
  customerId,
  customerName,
  disabled,
  compact
}: {
  customerId: string;
  customerName: string;
  disabled?: boolean;
  compact?: boolean;
}) {
  const toast = useToast();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState<'' | 'pdf' | 'json' | 'csv'>('');
  const [advanced, setAdvanced] = useState(false);

  const rangeQuery = new URLSearchParams();
  if (from) rangeQuery.set('from', from);
  if (to) rangeQuery.set('to', to);
  const suffix = rangeQuery.toString() ? `?${rangeQuery.toString()}` : '';

  async function run(format: 'pdf' | 'json' | 'csv') {
    if (busy) return;
    setBusy(format);
    try {
      const result = await downloadFile(`/api/customers/${customerId}/export/${format}${suffix}`, `${customerName}-订单记录.${format}`);
      toast.success(format === 'pdf' ? 'PDF 已生成并下载' : `${format.toUpperCase()} 已导出`, `${result.name} · ${(result.size / 1024).toFixed(0)} KB`);
    } catch (error) {
      toast.error('导出失败', (error as Error).message);
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="flex flex-col items-stretch gap-2 sm:items-end">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-ghost btn-xs" onClick={() => setAdvanced((value) => !value)}>
          <Icon name="calendar" size={13} /> {advanced ? '收起范围' : '时间范围'}
        </button>
        <button type="button" className={cn(compact ? 'btn-copper btn-xs' : 'btn-copper')} onClick={() => void run('pdf')} disabled={disabled || Boolean(busy)}>
          {busy === 'pdf' ? <Spinner size={14} /> : <Icon name="download" size={15} />}
          {busy === 'pdf' ? '生成中…' : '一键导出 PDF'}
        </button>
        <button type="button" className="btn-ghost btn-xs" onClick={() => void run('json')} disabled={disabled || Boolean(busy)}>
          {busy === 'json' ? <Spinner size={12} /> : <Icon name="file" size={13} />} JSON
        </button>
        <button type="button" className="btn-ghost btn-xs" onClick={() => void run('csv')} disabled={disabled || Boolean(busy)}>
          {busy === 'csv' ? <Spinner size={12} /> : <Icon name="file" size={13} />} CSV
        </button>
      </div>
      {advanced ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-stone-200 bg-white px-2.5 py-2 text-[11px]">
          <label className="flex items-center gap-1.5 text-navy-500">
            从
            <input type="date" className="input h-8 w-[140px] px-2 py-1 text-[11px]" value={from} onChange={(event) => setFrom(event.target.value)} />
          </label>
          <label className="flex items-center gap-1.5 text-navy-500">
            至
            <input type="date" className="input h-8 w-[140px] px-2 py-1 text-[11px]" value={to} onChange={(event) => setTo(event.target.value)} />
          </label>
          {from || to ? (
            <button
              type="button"
              className="text-[11px] text-copper-700 hover:underline"
              onClick={() => {
                setFrom('');
                setTo('');
              }}
            >
              清除
            </button>
          ) : (
            <span className="text-navy-400">不填 = 导出全部</span>
          )}
        </div>
      ) : null}
    </div>
  );
}
