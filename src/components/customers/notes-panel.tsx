'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { deleteJson, patchJson, postJson } from '@/lib/client/api';
import { useToast } from '@/components/toast';
import { Badge, ConfirmDialog, EmptyState, SectionCard } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/icon';
import { cn, formatDateTime, formatRelative } from '@/lib/utils';
import { NOTE_SCOPE_LABELS } from '@/lib/types';
import type { CustomerDetailDTO, NoteDTO } from '@/types/api';

const SCOPES = ['CUSTOMER', 'PURCHASE', 'LOGISTICS'] as const;

export function NotesPanel({
  data,
  canEdit,
  canDelete,
  onChanged
}: {
  data: CustomerDetailDTO;
  canEdit: boolean;
  canDelete: boolean;
  onChanged: () => void;
}) {
  const toast = useToast();
  const [content, setContent] = useState('');
  const [scope, setScope] = useState<(typeof SCOPES)[number]>('CUSTOMER');
  const [saving, setSaving] = useState(false);
  const [draftStatus, setDraftStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [draftTime, setDraftTime] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; content: string } | null>(null);
  const [deleting, setDeleting] = useState<NoteDTO | null>(null);
  const [busy, setBusy] = useState(false);
  const hydrated = useRef(false);

  const published = useMemo(() => data.notes.filter((note) => !note.isDraft), [data.notes]);
  const draft = useMemo(() => data.notes.find((note) => note.isDraft) ?? data.draftNote, [data.notes, data.draftNote]);

  useEffect(() => {
    if (hydrated.current) return;
    if (draft?.content) {
      setContent(draft.content);
      setDraftTime(draft.updatedAt);
    }
    hydrated.current = true;
  }, [draft]);

  // autosave draft every 2.5s of inactivity
  useEffect(() => {
    if (!canEdit) return;
    if (!hydrated.current) return;
    const trimmed = content.trim();
    if (!trimmed) return;
    const timer = window.setTimeout(async () => {
      setDraftStatus('saving');
      try {
        const saved = await postJson<NoteDTO>('/api/notes/draft', {
          customerId: data.customer.id,
          scope,
          content
        });
        setDraftStatus('saved');
        setDraftTime(saved.updatedAt);
      } catch {
        setDraftStatus('idle');
      }
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [content, scope, canEdit, data.customer.id]);

  async function save() {
    if (!content.trim()) {
      toast.error('备注不能为空');
      return;
    }
    setSaving(true);
    try {
      await postJson('/api/notes', {
        customerId: data.customer.id,
        scope,
        content: content.trim()
      });
      setContent('');
      setDraftStatus('idle');
      setDraftTime(null);
      toast.success('备注已保存', '已同步给其他同事并重置跟进提醒节奏');
      onChanged();
    } catch (error) {
      toast.error('保存失败', (error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function saveEdit() {
    if (!editing) return;
    setBusy(true);
    try {
      await patchJson(`/api/notes/${editing.id}`, { content: editing.content });
      toast.success('备注已更新');
      setEditing(null);
      onChanged();
    } catch (error) {
      toast.error('更新失败', (error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      await deleteJson(`/api/notes/${deleting.id}`);
      toast.success('备注已删除');
      setDeleting(null);
      onChanged();
    } catch (error) {
      toast.error('删除失败', (error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <SectionCard
        title="新增备注"
        description="输入时每 2.5 秒自动保存草稿；点击“保存备注”后立即同步给其他已登录同事，并刷新客户跟进时间。"
      >
        {canEdit ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-navy-500">归属</span>
              <select className="input h-8 w-auto px-2 py-1 text-[11.5px]" value={scope} onChange={(event) => setScope(event.target.value as typeof scope)}>
                {SCOPES.map((value) => (
                  <option key={value} value={value}>
                    {NOTE_SCOPE_LABELS[value]}
                  </option>
                ))}
              </select>
              <span className="ml-auto text-[10.5px] text-navy-400">
                {draftStatus === 'saving' ? '草稿保存中…' : draftStatus === 'saved' && draftTime ? `草稿已自动保存 ${formatRelative(draftTime)}` : ''}
              </span>
            </div>
            <textarea
              className="input min-h-[104px]"
              value={content}
              onChange={(event) => {
                setContent(event.target.value);
                setDraftStatus('idle');
              }}
              placeholder="例如：客户确认圣诞档必须在 12/18 前到仓，已与货代锁定 11/23 船期…"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[10.5px] text-navy-400">保存后会写入审计日志；草稿不对外可见。</p>
              <button type="button" className="btn-primary" onClick={save} disabled={saving || !content.trim()}>
                {saving ? <Icon name="refresh" size={14} className="animate-spin" /> : <Icon name="check" size={14} />}
                保存备注
              </button>
            </div>
          </div>
        ) : (
          <p className="rounded-lg bg-stone-50 px-3 py-2 text-[11.5px] text-navy-500">当前角色为只读访客，无法新增备注。</p>
        )}
      </SectionCard>

      <SectionCard
        title={
          <span className="flex items-center gap-2">
            备注与沟通记录 <Badge tone="gray">{published.length}</Badge>
          </span>
        }
        bodyClassName="p-0"
      >
        {published.length === 0 ? (
          <div className="p-4">
            <EmptyState title="暂无备注" description="所有沟通、承诺与异常都写进备注，团队共享同一条时间线。" icon="file" />
          </div>
        ) : (
          <ul className="divide-y divide-stone-200/70">
            {published.map((note) => (
              <li key={note.id} className="px-5 py-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-navy-50 text-[9px] font-semibold text-navy-700">
                    {(note.author?.name ?? '?').slice(0, 1)}
                  </span>
                  <span className="text-[12px] font-medium text-navy-800">{note.author?.name ?? '已注销用户'}</span>
                  <Badge tone={note.scope === 'PURCHASE' ? 'amber' : note.scope === 'LOGISTICS' ? 'violet' : 'gray'}>
                    {NOTE_SCOPE_LABELS[note.scope] ?? note.scope}
                  </Badge>
                  <span className="text-[10.5px] text-navy-400">{formatDateTime(note.createdAt)}</span>
                  <span className="ml-auto flex gap-1">
                    {canEdit ? (
                      <button
                        type="button"
                        className="rounded p-1 text-navy-400 hover:bg-stone-100 hover:text-navy-700"
                        onClick={() => setEditing({ id: note.id, content: note.content })}
                        aria-label="编辑备注"
                      >
                        <Icon name="edit" size={13} />
                      </button>
                    ) : null}
                    {canDelete ? (
                      <button
                        type="button"
                        className="rounded p-1 text-navy-400 hover:bg-red-50 hover:text-red-600"
                        onClick={() => setDeleting(note)}
                        aria-label="删除备注"
                      >
                        <Icon name="trash" size={13} />
                      </button>
                    ) : null}
                  </span>
                </div>
                {editing?.id === note.id ? (
                  <div className="mt-2 space-y-2">
                    <textarea className="input min-h-[80px]" value={editing.content} onChange={(event) => setEditing({ id: note.id, content: event.target.value })} />
                    <div className="flex gap-2">
                      <button type="button" className="btn-primary btn-xs" onClick={saveEdit} disabled={busy}>
                        保存
                      </button>
                      <button type="button" className="btn-ghost btn-xs" onClick={() => setEditing(null)}>
                        取消
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="prose-note mt-1.5">{note.content}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="删除备注？"
        message="删除为软删除，内容仍保留在版本快照与审计日志中。"
        confirmText="删除"
        danger
        loading={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
