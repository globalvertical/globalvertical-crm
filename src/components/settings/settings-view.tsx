'use client';

import { useEffect, useMemo, useState } from 'react';
import useSWR from 'swr';
import { apiFetch, downloadFile, patchJson, postJson, putJson, swrFetcher } from '@/lib/client/api';
import { useToast } from '@/components/toast';
import { Badge, ConfirmDialog, EmptyState, Field, InlineError, Modal, SectionCard, Spinner, Tabs } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/icon';
import { cn, formatBytes, formatDateTime } from '@/lib/utils';
import { PushSetupPanel } from '@/components/push-setup';

interface AppSettings {
  companyName: string;
  companyContact: string;
  pdfFooter: string;
  dailyDigestTime: string;
  digestEnabled: boolean;
  overdueHighlightDays: number;
  wecomWebhook: string;
  dingtalkWebhook: string;
  emailWebhook: string;
  webhookEnabled: boolean;
}

interface Rule {
  id?: string;
  day: number;
  label: string;
  template: string;
  isActive: boolean;
}

interface SettingsResponse {
  settings: AppSettings;
  rules: Rule[];
  runtime: {
    storageDriver: string;
    pushConfigured: boolean;
    cronSecretConfigured: boolean;
    dailyDigestCron: string;
    backupCron: string;
    registrationOpen: boolean;
    appUrl: string;
  };
  latestBackup: { filename: string; createdAt: string } | null;
}

interface UserRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  jobTitle: string;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  role: { key: string; name: string };
  stats: { notes: number; actions: number };
}

interface BackupRow {
  id: string;
  filename: string;
  sizeBytes: number;
  tableCounts: string;
  status: string;
  trigger: string;
  note: string;
  createdAt: string;
  createdBy?: { name: string } | null;
}

const TABS = [
  { key: 'company', label: '公司与 PDF' },
  { key: 'reminders', label: '提醒规则' },
  { key: 'users', label: '用户与权限' },
  { key: 'backups', label: '备份与恢复' },
  { key: 'webhooks', label: 'Webhook' },
  { key: 'push', label: '桌面通知' }
];

export function SettingsView({ permissions, currentUserId }: { permissions: string[]; currentUserId: string }) {
  const toast = useToast();
  const [tab, setTab] = useState('company');
  const { data, isLoading, mutate } = useSWR<SettingsResponse>('/api/settings', swrFetcher);
  const canWrite = permissions.includes('settings.write');
  const canManageUsers = permissions.includes('user.manage');
  const canBackup = permissions.includes('backup.manage');

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-copper-700">系统管理</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-navy-900">系统设置</h1>
        <p className="mt-1 text-sm text-navy-500">提醒规则、用户权限、备份恢复、Webhook 与桌面通知配置。</p>
      </div>

      <Tabs tabs={TABS.filter((item) => (item.key === 'users' ? canManageUsers : item.key === 'backups' ? permissions.includes('backup.read') : true))} active={tab} onChange={setTab} />

      {isLoading || !data ? (
        <SectionCard bodyClassName="flex items-center gap-2 py-8 text-[12px] text-navy-400">
          <Spinner size={16} /> 加载系统设置…
        </SectionCard>
      ) : (
        <>
          {tab === 'company' ? <CompanyPanel data={data} canWrite={canWrite} onSaved={() => void mutate()} /> : null}
          {tab === 'reminders' ? <ReminderRulePanel data={data} canWrite={canWrite} onSaved={() => void mutate()} /> : null}
          {tab === 'users' ? <UsersPanel currentUserId={currentUserId} /> : null}
          {tab === 'backups' ? <BackupPanel permissions={permissions} canBackup={canBackup} /> : null}
          {tab === 'webhooks' ? <WebhookPanel data={data} canWrite={canWrite} onSaved={() => void mutate()} /> : null}
          {tab === 'push' ? (
            <SectionCard title="桌面通知与 PWA" description="Web Push 订阅、每日汇总推送与降级方案">
              <PushSetupPanel />
              <div className="mt-4 space-y-2 text-[11.5px] leading-relaxed text-navy-600">
                <p className="font-medium text-navy-800">授权步骤</p>
                <ol className="list-decimal space-y-1 pl-4">
                  <li>用 Chrome / Edge 打开部署地址（HTTPS 或 localhost 才允许注册 Service Worker）。</li>
                  <li>点击上方「开启通知」→ 浏览器地址栏左侧选择「允许」通知。</li>
                  <li>点击「发送测试」确认系统通知中心能收到测试推送。</li>
                  <li>每日 {data.settings.dailyDigestTime} 由 worker（或 /api/cron/daily）推送「今日需跟进客户 X 个，逾期客户 Y 个」。</li>
                </ol>
                <p className="font-medium text-navy-800">降级方案</p>
                <ul className="list-disc space-y-1 pl-4">
                  <li>浏览器关闭 / 拒绝通知：退化为站内提醒中心 + 首页统计卡片。</li>
                  <li>配置企业微信 / 钉钉 / 邮件 Webhook 后，定时任务会把同样的汇总发到群或邮箱。</li>
                  <li>服务器定时任务由 node-cron worker 执行；也可用外部 Cron 调 <code className="rounded bg-stone-100 px-1">/api/cron/daily?secret=…</code>。</li>
                </ul>
                <p className="text-navy-500">
                  运行环境：存储 {data.runtime.storageDriver.toUpperCase()} · 推送密钥 {data.runtime.pushConfigured ? '已配置' : '未配置（VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY）'} · Cron Secret{' '}
                  {data.runtime.cronSecretConfigured ? '已配置' : '未配置'}
                </p>
              </div>
            </SectionCard>
          ) : null}
        </>
      )}
    </div>
  );
}

function CompanyPanel({ data, canWrite, onSaved }: { data: SettingsResponse; canWrite: boolean; onSaved: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState(data.settings);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => setForm(data.settings), [data.settings]);

  async function save() {
    setSaving(true);
    setError('');
    try {
      await putJson('/api/settings', form);
      toast.success('已保存', 'PDF 页眉页脚与公司信息会立即生效');
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <SectionCard title="公司与 PDF 模板" description="导出的客户记录 PDF 会使用这里的公司名、联系方式与页脚">
      <div className="space-y-3">
        <InlineError message={error} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="公司名称">
            <input className="input" value={form.companyName} onChange={(event) => setForm({ ...form, companyName: event.target.value })} disabled={!canWrite} />
          </Field>
          <Field label="公司联系方式">
            <input className="input" value={form.companyContact} onChange={(event) => setForm({ ...form, companyContact: event.target.value })} disabled={!canWrite} />
          </Field>
          <Field label="PDF 页脚" className="sm:col-span-2">
            <input className="input" value={form.pdfFooter} onChange={(event) => setForm({ ...form, pdfFooter: event.target.value })} disabled={!canWrite} />
          </Field>
        </div>
        <div className="rounded-xl bg-stone-50 px-3 py-2.5 text-[11px] text-navy-500">
          应用地址 {data.runtime.appUrl} · 自助注册 {data.runtime.registrationOpen ? '已开启（新用户默认为只读访客）' : '已关闭'} · 最近备份{' '}
          {data.latestBackup ? `${data.latestBackup.filename}（${formatDateTime(data.latestBackup.createdAt)}）` : '暂无'}
        </div>
        {canWrite ? (
          <div className="flex justify-end">
            <button type="button" className="btn-primary" onClick={save} disabled={saving}>
              {saving ? <Spinner size={14} /> : <Icon name="check" size={15} />} 保存设置
            </button>
          </div>
        ) : null}
      </div>
    </SectionCard>
  );
}

function ReminderRulePanel({ data, canWrite, onSaved }: { data: SettingsResponse; canWrite: boolean; onSaved: () => void }) {
  const toast = useToast();
  const [rules, setRules] = useState<Rule[]>(data.rules);
  const [settings, setSettings] = useState(data.settings);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setRules(data.rules);
    setSettings(data.settings);
  }, [data]);

  function updateRule(index: number, patch: Partial<Rule>) {
    setRules((current) => current.map((rule, idx) => (idx === index ? { ...rule, ...patch } : rule)));
  }

  async function save() {
    setSaving(true);
    setError('');
    try {
      await putJson('/api/settings/followup-rules', { rules: rules.map((rule) => ({ day: Number(rule.day), label: rule.label, template: rule.template, isActive: rule.isActive })) });
      await putJson('/api/settings', {
        dailyDigestTime: settings.dailyDigestTime,
        digestEnabled: settings.digestEnabled,
        overdueHighlightDays: Number(settings.overdueHighlightDays)
      });
      toast.success('提醒规则已保存', '新的节奏从下一次任务生成开始生效');
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <SectionCard title="艾宾浩斯跟进节奏" description="默认第 1、2、4、7 天；可增删节点，任务生成保持幂等">
        <div className="space-y-2">
          {rules.map((rule, index) => (
            <div key={`${rule.day}-${index}`} className="grid gap-2 rounded-xl border border-stone-200 p-2.5 sm:grid-cols-[80px_1fr_1.4fr_auto]">
              <label className="block">
                <span className="label">第 N 天</span>
                <input
                  type="number"
                  min={0}
                  max={120}
                  className="input"
                  value={rule.day}
                  onChange={(event) => updateRule(index, { day: Number(event.target.value) })}
                  disabled={!canWrite}
                />
              </label>
              <label className="block">
                <span className="label">节点名称</span>
                <input className="input" value={rule.label} onChange={(event) => updateRule(index, { label: event.target.value })} disabled={!canWrite} />
              </label>
              <label className="block">
                <span className="label">任务说明</span>
                <input className="input" value={rule.template} onChange={(event) => updateRule(index, { template: event.target.value })} disabled={!canWrite} />
              </label>
              <div className="flex items-end gap-2">
                <label className="flex items-center gap-1 text-[11px] text-navy-600">
                  <input type="checkbox" checked={rule.isActive} onChange={(event) => updateRule(index, { isActive: event.target.checked })} disabled={!canWrite} />
                  启用
                </label>
                {canWrite && rules.length > 1 ? (
                  <button type="button" className="btn-subtle btn-xs text-red-600" onClick={() => setRules((current) => current.filter((_, idx) => idx !== index))}>
                    <Icon name="trash" size={12} />
                  </button>
                ) : null}
              </div>
            </div>
          ))}
          {canWrite ? (
            <button
              type="button"
              className="btn-ghost btn-xs"
              onClick={() => setRules((current) => [...current, { day: Math.min(120, Math.max(...current.map((rule) => rule.day), 0) + 3), label: '新增跟进节点', template: '', isActive: true }])}
            >
              <Icon name="plus" size={12} /> 添加节点
            </button>
          ) : null}
        </div>
      </SectionCard>

      <SectionCard title="每日汇总与逾期阈值">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="每日推送时间">
            <input type="time" className="input" value={settings.dailyDigestTime} onChange={(event) => setSettings({ ...settings, dailyDigestTime: event.target.value })} disabled={!canWrite} />
          </Field>
          <Field label="高逾期阈值（天）">
            <input
              type="number"
              className="input"
              value={settings.overdueHighlightDays}
              onChange={(event) => setSettings({ ...settings, overdueHighlightDays: Number(event.target.value) })}
              disabled={!canWrite}
            />
          </Field>
          <label className="flex items-end gap-2 pb-2 text-[12px] text-navy-700">
            <input type="checkbox" checked={settings.digestEnabled} onChange={(event) => setSettings({ ...settings, digestEnabled: event.target.checked })} disabled={!canWrite} />
            启用每日桌面推送汇总
          </label>
        </div>
        <InlineError message={error} />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-navy-400">当前 Cron：任务生成 {data.runtime.dailyDigestCron} · 备份 {data.runtime.backupCron}（worker 进程，时区 Asia/Shanghai）</p>
          {canWrite ? (
            <button type="button" className="btn-primary" onClick={save} disabled={saving}>
              {saving ? <Spinner size={14} /> : <Icon name="check" size={15} />} 保存提醒规则
            </button>
          ) : null}
        </div>
      </SectionCard>
    </div>
  );
}

function WebhookPanel({ data, canWrite, onSaved }: { data: SettingsResponse; canWrite: boolean; onSaved: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState(data.settings);
  const [saving, setSaving] = useState(false);

  useEffect(() => setForm(data.settings), [data.settings]);

  async function save() {
    setSaving(true);
    try {
      await putJson('/api/settings', {
        wecomWebhook: form.wecomWebhook,
        dingtalkWebhook: form.dingtalkWebhook,
        emailWebhook: form.emailWebhook,
        webhookEnabled: form.webhookEnabled
      });
      toast.success('Webhook 配置已保存');
      onSaved();
    } catch (error) {
      toast.error('保存失败', (error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <SectionCard title="通知 Webhook（备选降级）" description="浏览器关闭或拒绝通知时，每日汇总仍可发到群或邮箱">
      <div className="space-y-3">
        <Field label="企业微信机器人 Webhook">
          <input className="input" value={form.wecomWebhook} onChange={(event) => setForm({ ...form, wecomWebhook: event.target.value })} placeholder="https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=..." disabled={!canWrite} />
        </Field>
        <Field label="钉钉机器人 Webhook">
          <input className="input" value={form.dingtalkWebhook} onChange={(event) => setForm({ ...form, dingtalkWebhook: event.target.value })} placeholder="https://oapi.dingtalk.com/robot/send?access_token=..." disabled={!canWrite} />
        </Field>
        <Field label="邮件 Webhook（自建中转 / Zapier / Make）">
          <input className="input" value={form.emailWebhook} onChange={(event) => setForm({ ...form, emailWebhook: event.target.value })} placeholder="https://your-mail-bridge.example/send" disabled={!canWrite} />
        </Field>
        <label className="flex items-center gap-2 text-[12px] text-navy-700">
          <input type="checkbox" checked={form.webhookEnabled} onChange={(event) => setForm({ ...form, webhookEnabled: event.target.checked })} disabled={!canWrite} />
          启用 Webhook 推送（每日汇总时同时发送）
        </label>
        <p className="rounded-lg bg-stone-50 px-3 py-2 text-[11px] text-navy-500">
          企业微信载荷：{'{ "msgtype": "text", "text": { "content": "今日需跟进客户 X 个，逾期客户 Y 个" } }'}；钉钉同构。邮件载荷：{'{ "subject", "text", "to" }'}。
        </p>
        {canWrite ? (
          <div className="flex justify-end">
            <button type="button" className="btn-primary" onClick={save} disabled={saving}>
              {saving ? <Spinner size={14} /> : <Icon name="check" size={15} />} 保存 Webhook
            </button>
          </div>
        ) : null}
      </div>
    </SectionCard>
  );
}

function UsersPanel({ currentUserId }: { currentUserId: string }) {
  const toast = useToast();
  const { data, isLoading, mutate } = useSWR<{ users: UserRow[]; roles: Array<{ key: string; name: string; permissions: string[] }> }>('/api/users', swrFetcher);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'PURCHASING', phone: '', jobTitle: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function create() {
    setSaving(true);
    setError('');
    try {
      await postJson('/api/users', form);
      toast.success('用户已创建');
      setCreateOpen(false);
      setForm({ name: '', email: '', password: '', role: 'PURCHASING', phone: '', jobTitle: '' });
      void mutate();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function update(user: UserRow, patch: Record<string, unknown>) {
    try {
      await patchJson(`/api/users/${user.id}`, patch);
      toast.success('已更新用户');
      void mutate();
    } catch (err) {
      toast.error('更新失败', (err as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      <SectionCard
        title="用户与角色"
        description="管理员可管理全部数据；采购维护采购板块；物流维护物流与轨迹；只读访客仅可查看"
        actions={
          <button type="button" className="btn-primary btn-xs" onClick={() => setCreateOpen(true)}>
            <Icon name="plus" size={13} /> 新建用户
          </button>
        }
        bodyClassName="p-0"
      >
        {isLoading ? (
          <div className="flex items-center gap-2 px-5 py-6 text-[12px] text-navy-400">
            <Spinner size={14} /> 加载用户…
          </div>
        ) : (
          <div className="scroll-x">
            <table className="w-full min-w-[760px]">
              <thead>
                <tr>
                  <th className="table-head px-4 py-2.5">用户</th>
                  <th className="table-head px-3 py-2.5">角色</th>
                  <th className="table-head px-3 py-2.5">最近登录</th>
                  <th className="table-head px-3 py-2.5">状态</th>
                  <th className="table-head px-4 py-2.5 text-right">操作</th>
                </tr>
              </thead>
              <tbody>
                {(data?.users ?? []).map((user) => (
                  <tr key={user.id} className="hover:bg-stone-50/70">
                    <td className="table-cell px-4">
                      <p className="text-[12.5px] font-medium text-navy-800">
                        {user.name}
                        {user.id === currentUserId ? <span className="ml-1 rounded bg-copper-50 px-1 text-[9px] text-copper-700">当前</span> : null}
                      </p>
                      <p className="text-[10.5px] text-navy-500">{user.email}</p>
                      <p className="text-[10px] text-navy-400">
                        {user.jobTitle || '未填职位'} · 备注 {user.stats.notes} · 操作 {user.stats.actions}
                      </p>
                    </td>
                    <td className="table-cell">
                      <select
                        className="input h-8 w-auto px-2 py-1 text-[11px]"
                        value={user.role.key}
                        onChange={(event) => void update(user, { role: event.target.value })}
                        disabled={user.id === currentUserId}
                      >
                        <option value="ADMIN">管理员</option>
                        <option value="PURCHASING">采购</option>
                        <option value="LOGISTICS">物流</option>
                        <option value="VIEWER">只读访客</option>
                      </select>
                    </td>
                    <td className="table-cell text-[11px]">{user.lastLoginAt ? formatDateTime(user.lastLoginAt) : '从未登录'}</td>
                    <td className="table-cell">
                      {user.isActive ? <Badge tone="green">启用</Badge> : <Badge tone="gray">已停用</Badge>}
                    </td>
                    <td className="table-cell px-4 text-right">
                      <button
                        type="button"
                        className={cn('btn-ghost btn-xs', user.isActive && 'text-red-600')}
                        onClick={() => void update(user, { isActive: !user.isActive })}
                        disabled={user.id === currentUserId}
                      >
                        {user.isActive ? '停用' : '启用'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <SectionCard title="角色权限矩阵" description="服务端对每个 API 都会重新校验权限">
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {(data?.roles ?? []).map((role) => (
            <div key={role.key} className="rounded-xl border border-stone-200 p-3">
              <p className="text-[12.5px] font-semibold text-navy-900">{role.name}</p>
              <p className="mb-1.5 text-[10px] uppercase tracking-wide text-navy-400">{role.key}</p>
              <ul className="space-y-0.5">
                {role.permissions.slice(0, 12).map((permission) => (
                  <li key={permission} className="truncate text-[10.5px] text-navy-600">
                    · {permission}
                  </li>
                ))}
                {role.permissions.length > 12 ? <li className="text-[10px] text-navy-400">…共 {role.permissions.length} 项</li> : null}
              </ul>
            </div>
          ))}
        </div>
      </SectionCard>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="新建用户"
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setCreateOpen(false)}>
              取消
            </button>
            <button type="button" className="btn-primary" onClick={create} disabled={saving}>
              {saving ? <Spinner size={14} /> : null} 创建
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <InlineError message={error} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="姓名" required>
              <input className="input" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
            </Field>
            <Field label="邮箱" required>
              <input className="input" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
            </Field>
            <Field label="初始密码" required hint="至少 8 位">
              <input className="input" type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
            </Field>
            <Field label="角色">
              <select className="input" value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>
                <option value="ADMIN">管理员</option>
                <option value="PURCHASING">采购</option>
                <option value="LOGISTICS">物流</option>
                <option value="VIEWER">只读访客</option>
              </select>
            </Field>
            <Field label="职位">
              <input className="input" value={form.jobTitle} onChange={(event) => setForm({ ...form, jobTitle: event.target.value })} />
            </Field>
            <Field label="电话">
              <input className="input" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
            </Field>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function BackupPanel({ permissions, canBackup }: { permissions: string[]; canBackup: boolean }) {
  const toast = useToast();
  const { data, isLoading, mutate } = useSWR<{ items: BackupRow[]; storage: { keep: number; cron: string; driver: string } }>('/api/backups', swrFetcher, {
    refreshInterval: 60_000
  });
  const [creating, setCreating] = useState(false);
  const [restoring, setRestoring] = useState<BackupRow | null>(null);
  const [confirmText, setConfirmText] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const counts = useMemo(() => {
    const row = data?.items?.[0];
    if (!row) return '';
    try {
      const parsed = JSON.parse(row.tableCounts) as Record<string, number>;
      return `客户 ${parsed.customer ?? 0} · 订单 ${parsed.orderMaster ?? 0} · 版本 ${parsed.versionSnapshot ?? 0}`;
    } catch {
      return '';
    }
  }, [data]);

  async function create() {
    setCreating(true);
    try {
      await postJson('/api/backups', { note: note || '手动备份' });
      toast.success('备份已生成', '文件带时间戳，可在列表下载');
      setNote('');
      void mutate();
    } catch (error) {
      toast.error('备份失败', (error as Error).message);
    } finally {
      setCreating(false);
    }
  }

  async function download(row: BackupRow) {
    try {
      const result = await downloadFile(`/api/backups/${row.id}/download`, row.filename);
      toast.success('备份已下载', `${result.name} · ${formatBytes(result.size)}`);
    } catch (error) {
      toast.error('下载失败', (error as Error).message);
    }
  }

  async function restore() {
    if (!restoring) return;
    if (confirmText !== 'RESTORE') {
      toast.error('请输入 RESTORE 确认');
      return;
    }
    setBusy(true);
    try {
      await apiFetch('/api/backups/restore', {
        method: 'POST',
        body: JSON.stringify({ filename: restoring.filename, confirm: 'RESTORE' })
      });
      toast.success('恢复完成', '数据库已回滚到该备份，请重新登录确认');
      setRestoring(null);
      setConfirmText('');
      void mutate();
    } catch (error) {
      toast.error('恢复失败', (error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!permissions.includes('backup.read')) {
    return (
      <SectionCard>
        <EmptyState title="没有备份权限" description="仅管理员可以查看与恢复备份。" icon="lock" />
      </SectionCard>
    );
  }

  return (
    <div className="space-y-4">
      <SectionCard
        title="全库备份"
        description={`JSON 快照（含全部表）· 自动保留最近 ${data?.storage.keep ?? 30} 份 · 定时 ${data?.storage.cron ?? '02:30'} · 存储 ${data?.storage.driver ?? 'local'}`}
        actions={
          canBackup ? (
            <div className="flex items-center gap-2">
              <input className="input h-8 w-40 px-2 py-1 text-[11px]" placeholder="备份备注（可选）" value={note} onChange={(event) => setNote(event.target.value)} />
              <button type="button" className="btn-primary btn-xs" onClick={create} disabled={creating}>
                {creating ? <Spinner size={12} /> : <Icon name="backup" size={13} />} 立即备份
              </button>
            </div>
          ) : null
        }
        bodyClassName="p-0"
      >
        {isLoading ? (
          <div className="flex items-center gap-2 px-5 py-6 text-[12px] text-navy-400">
            <Spinner size={14} /> 加载备份…
          </div>
        ) : (data?.items ?? []).length === 0 ? (
          <div className="p-4">
            <EmptyState title="暂无备份" description="点击「立即备份」生成第一份全库快照。" icon="backup" />
          </div>
        ) : (
          <div className="scroll-x">
            <table className="w-full min-w-[820px]">
              <thead>
                <tr>
                  <th className="table-head px-4 py-2.5">文件名</th>
                  <th className="table-head px-3 py-2.5">大小</th>
                  <th className="table-head px-3 py-2.5">触发</th>
                  <th className="table-head px-3 py-2.5">状态</th>
                  <th className="table-head px-3 py-2.5">时间</th>
                  <th className="table-head px-4 py-2.5 text-right">操作</th>
                </tr>
              </thead>
              <tbody>
                {(data?.items ?? []).map((row) => (
                  <tr key={row.id}>
                    <td className="table-cell px-4">
                      <p className="font-mono text-[11px] text-navy-800">{row.filename}</p>
                      <p className="text-[10px] text-navy-400">{row.note || counts}</p>
                    </td>
                    <td className="table-cell text-[11.5px]">{formatBytes(row.sizeBytes)}</td>
                    <td className="table-cell">
                      <Badge tone={row.trigger === 'CRON' ? 'violet' : 'gray'}>{row.trigger === 'CRON' ? '定时' : '手动'}</Badge>
                    </td>
                    <td className="table-cell">
                      <Badge tone={row.status === 'READY' ? 'green' : row.status === 'RESTORED' ? 'copper' : 'red'}>{row.status}</Badge>
                    </td>
                    <td className="table-cell text-[11px]">{formatDateTime(row.createdAt)}</td>
                    <td className="table-cell px-4 text-right">
                      <div className="flex justify-end gap-1">
                        <button type="button" className="btn-ghost btn-xs" onClick={() => void download(row)}>
                          <Icon name="download" size={12} /> 下载
                        </button>
                        {canBackup ? (
                          <button type="button" className="btn-subtle btn-xs text-red-600" onClick={() => setRestoring(row)}>
                            恢复
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <p className="text-[10.5px] leading-relaxed text-navy-400">
        备份文件命名带时间戳（backup-YYYYMMDD-HHmmss.json），保存在服务器 storage/backups，也可通过设置页下载。恢复会整库替换：请先下载当前备份再执行。
      </p>

      <Modal
        open={Boolean(restoring)}
        onClose={() => {
          setRestoring(null);
          setConfirmText('');
        }}
        title="从备份恢复全库"
        description="危险操作：当前数据将被备份内容整体替换（包括用户与权限）"
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setRestoring(null)} disabled={busy}>
              取消
            </button>
            <button type="button" className="btn bg-red-600 text-white hover:bg-red-700" onClick={restore} disabled={busy || confirmText !== 'RESTORE'}>
              {busy ? <Spinner size={14} /> : null} 确认恢复
            </button>
          </>
        }
      >
        <div className="space-y-3 text-[12px] text-navy-700">
          <p>
            即将恢复到 <span className="font-mono">{restoring?.filename}</span>（{restoring ? formatDateTime(restoring.createdAt) : ''}）。
          </p>
          <p className="rounded-lg bg-red-50 px-3 py-2 text-[11px] text-red-700">
            恢复期间请勿操作；恢复后所有会话仍有效，但数据回到备份时点。若备份中不包含当前账号，系统会拒绝执行。
          </p>
          <Field label="输入 RESTORE 以确认">
            <input className="input font-mono" value={confirmText} onChange={(event) => setConfirmText(event.target.value)} placeholder="RESTORE" />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
