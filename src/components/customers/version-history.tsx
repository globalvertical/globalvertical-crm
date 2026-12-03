'use client';

import { useMemo, useState } from 'react';
import useSWR from 'swr';
import { postJson, swrFetcher } from '@/lib/client/api';
import { useToast } from '@/components/toast';
import { Badge, ConfirmDialog, EmptyState, SectionCard, Spinner } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/icon';
import { AUDIT_ACTION_LABELS, ENTITY_LABELS } from '@/lib/types';
import { formatDateTime, formatRelative, truncate } from '@/lib/utils';
import type { VersionDTO } from '@/types/api';

interface AuditRow {
  id: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}

const ACTION_TONE: Record<string, 'gray' | 'blue' | 'green' | 'red' | 'amber' | 'copper' | 'violet'> = {
  CREATE: 'green',
  UPDATE: 'blue',
  DELETE: 'red',
  STATUS_CHANGE: 'amber',
  RESTORE: 'violet',
  UPLOAD: 'copper',
  EXPORT: 'gray',
  LINK: 'violet',
  UNLINK: 'gray'
};

export function VersionHistory({
  customerId,
  versions,
  canRestore,
  onChanged
}: {
  customerId: string;
  versions: VersionDTO[];
  canRestore: boolean;
  onChanged: () => void;
}) {
  const toast = useToast();
  const [detail, setDetail] = useState<VersionDTO | null>(null);
  const [restoring, setRestoring] = useState<VersionDTO | null>(null);
  const [busy, setBusy] = useState(false);

  const detailDiff = useMemo(() => {
    if (!detail?.diffJson) return [] as Array<{ field: string; from: string; to: string }>;
    try {
      const parsed = JSON.parse(detail.diffJson) as Record<string, { from: unknown; to: unknown }>;
      return Object.entries(parsed).slice(0, 40).map(([field, change]) => ({
        field,
        from: change.from === null || change.from === undefined ? '—' : String(change.from),
        to: change.to === null || change.to === undefined ? '—' : String(change.to)
      }));
    } catch {
      return [];
    }
  }, [detail]);

  async function restore() {
    if (!restoring) return;
    setBusy(true);
    try {
      await postJson(`/api/versions/${restoring.id}/restore`, {});
      toast.success('已恢复到历史版本', `已回滚到 v${restoring.version}，本次恢复同样写入审计日志`);
      setRestoring(null);
      onChanged();
    } catch (error) {
      toast.error('恢复失败', (error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <SectionCard
        title={
          <span className="flex items-center gap-2">
            版本历史 <Badge tone="gray">{versions.length}</Badge>
          </span>
        }
        description="每次新增 / 编辑 / 删除 / 状态变更都会生成快照，可查看变更前后并按时间点恢复"
        bodyClassName="p-0"
      >
        {versions.length === 0 ? (
          <div className="p-4">
            <EmptyState title="暂无版本快照" description="保存任意修改后，这里会出现可恢复的时间点。" icon="history" />
          </div>
        ) : (
          <ul className="divide-y divide-stone-200/70">
            {versions.map((version) => (
              <li key={version.id} className="flex flex-wrap items-start gap-2 px-5 py-3">
                <span className="mt-0.5 flex h-6 w-6 items-center justify-center rounded-md bg-stone-100 text-[10px] font-semibold text-navy-600">v{version.version}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[12px] font-medium text-navy-900">{ENTITY_LABELS[version.entityType] ?? version.entityType}</span>
                    <Badge tone={ACTION_TONE[version.action] ?? 'gray'}>{AUDIT_ACTION_LABELS[version.action] ?? version.action}</Badge>
                    <span className="text-[10.5px] text-navy-400">{formatDateTime(version.createdAt)}</span>
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-navy-600">{version.label || version.action}</p>
                  <p className="text-[10px] text-navy-400">
                    {version.createdBy?.name ?? '系统'} · {formatRelative(version.createdAt)}
                  </p>
                </div>
                <div className="flex gap-1">
                  <button type="button" className="btn-ghost btn-xs" onClick={() => setDetail(version)}>
                    查看变更
                  </button>
                  {canRestore ? (
                    <button type="button" className="btn-subtle btn-xs text-copper-700" onClick={() => setRestoring(version)}>
                      恢复
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <AuditTrail customerId={customerId} />

      {detail ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-navy-950/35 p-3 backdrop-blur-[2px] sm:p-6" role="dialog" aria-modal="true">
          <div className="absolute inset-0" onClick={() => setDetail(null)} aria-hidden="true" />
          <div className="relative my-4 w-full max-w-2xl animate-fade-in rounded-2xl border border-stone-200 bg-white shadow-2xl">
            <header className="flex items-start justify-between border-b border-stone-200/80 px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-navy-900">
                  版本 v{detail.version} · {ENTITY_LABELS[detail.entityType] ?? detail.entityType}
                </h2>
                <p className="text-[11px] text-navy-500">
                  {formatDateTime(detail.createdAt)} · {detail.createdBy?.name ?? '系统'} · {detail.label}
                </p>
              </div>
              <button type="button" className="rounded-lg p-1.5 text-navy-400 hover:bg-stone-100" onClick={() => setDetail(null)}>
                <Icon name="close" size={18} />
              </button>
            </header>
            <div className="max-h-[62vh] overflow-y-auto px-5 py-4">
              <h3 className="mb-2 text-[12px] font-semibold text-navy-700">字段变更（前 → 后）</h3>
              {detailDiff.length === 0 ? (
                <p className="text-[11.5px] text-navy-400">该版本无字段级差异（可能是创建快照）。</p>
              ) : (
                <div className="overflow-hidden rounded-lg border border-stone-200">
                  <table className="w-full">
                    <thead>
                      <tr>
                        <th className="table-head px-2.5 py-1.5">字段</th>
                        <th className="table-head px-2.5 py-1.5">变更前</th>
                        <th className="table-head px-2.5 py-1.5">变更后</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailDiff.map((row) => (
                        <tr key={row.field}>
                          <td className="table-cell px-2.5 py-1.5 font-mono text-[10.5px] text-navy-500">{row.field}</td>
                          <td className="table-cell px-2.5 py-1.5 text-[10.5px] text-red-700">{truncate(row.from, 80)}</td>
                          <td className="table-cell px-2.5 py-1.5 text-[10.5px] text-emerald-700">{truncate(row.to, 80)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <details className="mt-3">
                <summary className="cursor-pointer text-[11.5px] text-navy-500">查看完整快照 JSON</summary>
                <pre className="mt-1.5 max-h-[260px] overflow-auto rounded-lg bg-navy-950 p-3 text-[10px] leading-relaxed text-stone-100">
                  {JSON.stringify(JSON.parse(detail.snapshotJson || '{}'), null, 2)}
                </pre>
              </details>
            </div>
            <footer className="flex justify-end gap-2 border-t border-stone-200/80 bg-stone-50/50 px-5 py-3">
              <button type="button" className="btn-ghost" onClick={() => setDetail(null)}>
                关闭
              </button>
              {canRestore ? (
                <button type="button" className="btn-primary" onClick={() => setRestoring(detail)}>
                  恢复到该版本
                </button>
              ) : null}
            </footer>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(restoring)}
        title={`恢复到 v${restoring?.version ?? ''}？`}
        message="系统会把该快照的字段写回当前记录，并生成一条新的「恢复」版本与审计日志。历史记录不会被删除。"
        confirmText="确认恢复"
        loading={busy}
        onCancel={() => setRestoring(null)}
        onConfirm={restore}
      />
    </div>
  );
}

function AuditTrail({ customerId }: { customerId: string }) {
  const { data, isLoading } = useSWR<{ items: AuditRow[] }>(`/api/audit?customerId=${customerId}&take=60`, swrFetcher);

  return (
    <SectionCard title="审计日志（只读，不可删除）" description="记录操作人、时间、动作与变更前后内容" bodyClassName="p-0">
      {isLoading ? (
        <div className="flex items-center gap-2 px-5 py-6 text-[11.5px] text-navy-400">
          <Spinner size={14} /> 加载审计日志…
        </div>
      ) : (data?.items ?? []).length === 0 ? (
        <div className="p-4">
          <EmptyState title="暂无审计记录" icon="history" />
        </div>
      ) : (
        <ul className="divide-y divide-stone-200/70">
          {(data?.items ?? []).map((row) => (
            <li key={row.id} className="flex flex-wrap items-start gap-2 px-5 py-2.5">
              <Badge tone={ACTION_TONE[row.action] ?? 'gray'}>{AUDIT_ACTION_LABELS[row.action] ?? row.action}</Badge>
              <div className="min-w-0 flex-1">
                <p className="text-[11.5px] leading-snug text-navy-800">{row.summary}</p>
                <p className="text-[10px] text-navy-400">
                  {row.actorName}（{row.actorRole}）· {formatDateTime(row.createdAt)} · {ENTITY_LABELS[row.entityType] ?? row.entityType}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
