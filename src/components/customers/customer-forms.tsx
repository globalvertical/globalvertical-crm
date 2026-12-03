'use client';

import { useEffect, useState } from 'react';
import useSWR from 'swr';
import { patchJson, postJson, swrFetcher } from '@/lib/client/api';
import { Field, InlineError, Modal, Spinner } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/icon';
import { useToast } from '@/components/toast';
import {
  CUSTOMER_LEVELS,
  INQUIRY_STATUSES,
  INQUIRY_STATUS_LABELS,
  LOGISTICS_STATUSES,
  LOGISTICS_STATUS_LABELS,
  PURCHASE_STATUSES,
  PURCHASE_STATUS_LABELS,
  QUOTE_STATUSES,
  QUOTE_STATUS_LABELS,
  TRANSPORT_MODES,
  TRANSPORT_MODE_LABELS
} from '@/lib/types';
import type { CustomerDTO, InquiryDTO, LogisticsOrderDTO, PurchaseOrderDTO } from '@/types/api';

export const INQUIRY_SOURCES = [
  ['EMAIL', '邮件'],
  ['WECHAT', '微信'],
  ['WHATSAPP', 'WhatsApp'],
  ['PHONE', '电话'],
  ['FAIR', '展会'],
  ['WEBSITE', '官网'],
  ['OTHER', '其他']
];

interface StaffOption {
  id: string;
  name: string;
  jobTitle: string;
  roleName: string;
}

export function useStaff(): StaffOption[] {
  const { data } = useSWR<{ items: StaffOption[] }>('/api/users/options', swrFetcher, { revalidateOnFocus: false });
  return data?.items ?? [];
}

export function dateOnly(value?: string | null): string {
  return value ? value.slice(0, 10) : '';
}

function numOrNull(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function OwnerSelect({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const staff = useStaff();
  return (
    <select className="input" value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">未分配</option>
      {staff.map((member) => (
        <option key={member.id} value={member.id}>
          {member.name}（{member.roleName}）
        </option>
      ))}
    </select>
  );
}

export function ModalActions({
  onCancel,
  onSubmit,
  saving,
  submitText = '保存',
  disabled
}: {
  onCancel: () => void;
  onSubmit: () => void;
  saving: boolean;
  submitText?: string;
  disabled?: boolean;
}) {
  return (
    <>
      <button type="button" className="btn-ghost" onClick={onCancel} disabled={saving}>
        取消
      </button>
      <button type="button" className="btn-primary" onClick={onSubmit} disabled={saving || disabled}>
        {saving ? <Spinner size={14} /> : <Icon name="check" size={15} />}
        {saving ? '保存中…' : submitText}
      </button>
    </>
  );
}

// ------------------------------------------------------------------ customer

export function CustomerEditModal({
  open,
  customer,
  onClose,
  onSaved
}: {
  open: boolean;
  customer: CustomerDTO;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState({
    name: '',
    company: '',
    contactName: '',
    phone: '',
    email: '',
    wechat: '',
    country: '',
    address: '',
    source: 'REFERRAL',
    level: 'B',
    status: 'ACTIVE',
    tags: '',
    remark: '',
    ownerId: ''
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm({
      name: customer.name,
      company: customer.company,
      contactName: customer.contactName,
      phone: customer.phone,
      email: customer.email,
      wechat: customer.wechat,
      country: customer.country,
      address: customer.address,
      source: customer.source,
      level: customer.level,
      status: customer.status,
      tags: (JSON.parse(customer.tags || '[]') as string[]).join(','),
      remark: customer.remark,
      ownerId: customer.ownerId ?? customer.owner?.id ?? ''
    });
    setError('');
  }, [open, customer]);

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
      await patchJson(`/api/customers/${customer.id}`, {
        ...form,
        name: form.name.trim(),
        tags: form.tags
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
        ownerId: form.ownerId || null
      });
      toast.success('客户资料已更新', '变更已写入审计日志并生成版本快照');
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const staff = useStaff();

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="编辑客户资料"
      description="每次保存都会生成版本快照，可在「版本与审计」中恢复。"
      footer={<ModalActions onCancel={onClose} onSubmit={submit} saving={saving} />}
    >
      <div className="space-y-4">
        <InlineError message={error} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="客户名称" required className="sm:col-span-2">
            <input className="input" value={form.name} onChange={(event) => update('name', event.target.value)} />
          </Field>
          <Field label="公司">
            <input className="input" value={form.company} onChange={(event) => update('company', event.target.value)} />
          </Field>
          <Field label="联系人">
            <input className="input" value={form.contactName} onChange={(event) => update('contactName', event.target.value)} />
          </Field>
          <Field label="电话">
            <input className="input" value={form.phone} onChange={(event) => update('phone', event.target.value)} />
          </Field>
          <Field label="邮箱">
            <input className="input" value={form.email} onChange={(event) => update('email', event.target.value)} />
          </Field>
          <Field label="微信 / WhatsApp">
            <input className="input" value={form.wechat} onChange={(event) => update('wechat', event.target.value)} />
          </Field>
          <Field label="国家 / 地区">
            <input className="input" value={form.country} onChange={(event) => update('country', event.target.value)} />
          </Field>
          <Field label="地址" className="sm:col-span-2">
            <input className="input" value={form.address} onChange={(event) => update('address', event.target.value)} />
          </Field>
          <Field label="来源">
            <select className="input" value={form.source} onChange={(event) => update('source', event.target.value)}>
              {[
                ['REFERRAL', '老客户转介绍'],
                ['WEBSITE', '官网询盘'],
                ['FAIR', '展会'],
                ['SOCIAL', '社媒/微信'],
                ['OUTBOUND', '主动开发'],
                ['OTHER', '其他']
              ].map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="客户等级">
            <select className="input" value={form.level} onChange={(event) => update('level', event.target.value)}>
              {CUSTOMER_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {level} 类
                </option>
              ))}
            </select>
          </Field>
          <Field label="状态">
            <select className="input" value={form.status} onChange={(event) => update('status', event.target.value)}>
              <option value="ACTIVE">合作中</option>
              <option value="ARCHIVED">已归档</option>
            </select>
          </Field>
          <Field label="负责人">
            <select className="input" value={form.ownerId} onChange={(event) => update('ownerId', event.target.value)}>
              <option value="">未分配</option>
              {staff.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}（{member.roleName}）
                </option>
              ))}
            </select>
          </Field>
          <Field label="标签" hint="英文逗号分隔，最多 20 个" className="sm:col-span-2">
            <input className="input" value={form.tags} onChange={(event) => update('tags', event.target.value)} placeholder="家具, 悉尼, 圣诞档" />
          </Field>
          <Field label="备注" className="sm:col-span-2">
            <textarea className="input min-h-[80px]" value={form.remark} onChange={(event) => update('remark', event.target.value)} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------- inquiry

export function InquiryFormModal({
  open,
  customerId,
  initial,
  onClose,
  onSaved
}: {
  open: boolean;
  customerId: string;
  initial?: InquiryDTO | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const staff = useStaff();
  const [form, setForm] = useState({
    inquiryAt: dateOnly(new Date().toISOString()),
    source: 'EMAIL',
    productRequirement: '',
    quantity: '',
    targetPrice: '',
    quotedAmount: '',
    quotedCurrency: 'USD',
    quoteStatus: 'PENDING',
    followUpStatus: 'NEW',
    priority: 'MEDIUM',
    ownerId: '',
    nextFollowUpAt: '',
    remark: ''
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm({
      inquiryAt: dateOnly(initial?.inquiryAt) || dateOnly(new Date().toISOString()),
      source: initial?.source ?? 'EMAIL',
      productRequirement: initial?.productRequirement ?? '',
      quantity: initial?.quantity ?? '',
      targetPrice: initial?.targetPrice != null ? String(initial.targetPrice) : '',
      quotedAmount: initial?.quotedAmount != null ? String(initial.quotedAmount) : '',
      quotedCurrency: initial?.quotedCurrency ?? 'USD',
      quoteStatus: initial?.quoteStatus ?? 'PENDING',
      followUpStatus: initial?.followUpStatus ?? 'NEW',
      priority: initial?.priority ?? 'MEDIUM',
      ownerId: initial?.ownerId ?? '',
      nextFollowUpAt: dateOnly(initial?.nextFollowUpAt),
      remark: initial?.remark ?? ''
    });
    setError('');
  }, [open, initial]);

  function update(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit() {
    if (!form.productRequirement.trim()) {
      setError('请填写产品需求');
      return;
    }
    setSaving(true);
    setError('');
    const payload = {
      ...form,
      targetPrice: numOrNull(form.targetPrice),
      quotedAmount: numOrNull(form.quotedAmount),
      ownerId: form.ownerId || null
    };
    try {
      if (initial) {
        await patchJson(`/api/inquiries/${initial.id}`, payload);
        toast.success('询盘已更新');
      } else {
        await postJson(`/api/customers/${customerId}/inquiries`, payload);
        toast.success('询盘已创建', '已同步到采购板块');
      }
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? `编辑询盘 ${initial.inquiryNo}` : '新增询盘'}
      size="lg"
      footer={<ModalActions onCancel={onClose} onSubmit={submit} saving={saving} />}
    >
      <div className="space-y-4">
        <InlineError message={error} />
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="询盘时间">
            <input type="date" className="input" value={form.inquiryAt} onChange={(event) => update('inquiryAt', event.target.value)} />
          </Field>
          <Field label="询盘来源">
            <select className="input" value={form.source} onChange={(event) => update('source', event.target.value)}>
              {INQUIRY_SOURCES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="优先级">
            <select className="input" value={form.priority} onChange={(event) => update('priority', event.target.value)}>
              <option value="HIGH">高</option>
              <option value="MEDIUM">中</option>
              <option value="LOW">低</option>
            </select>
          </Field>
          <Field label="产品需求" required className="sm:col-span-3">
            <textarea
              className="input min-h-[84px]"
              value={form.productRequirement}
              onChange={(event) => update('productRequirement', event.target.value)}
              placeholder="规格、材质、认证、包装要求…"
            />
          </Field>
          <Field label="数量">
            <input className="input" value={form.quantity} onChange={(event) => update('quantity', event.target.value)} placeholder="120 张 / 480 把" />
          </Field>
          <Field label="目标价">
            <input className="input" inputMode="decimal" value={form.targetPrice} onChange={(event) => update('targetPrice', event.target.value)} />
          </Field>
          <Field label="报价金额">
            <input className="input" inputMode="decimal" value={form.quotedAmount} onChange={(event) => update('quotedAmount', event.target.value)} />
          </Field>
          <Field label="币种">
            <select className="input" value={form.quotedCurrency} onChange={(event) => update('quotedCurrency', event.target.value)}>
              {['USD', 'CNY', 'AUD', 'EUR', 'GBP'].map((currency) => (
                <option key={currency} value={currency}>
                  {currency}
                </option>
              ))}
            </select>
          </Field>
          <Field label="报价状态">
            <select className="input" value={form.quoteStatus} onChange={(event) => update('quoteStatus', event.target.value)}>
              {QUOTE_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {QUOTE_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="跟进状态">
            <select className="input" value={form.followUpStatus} onChange={(event) => update('followUpStatus', event.target.value)}>
              {INQUIRY_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {INQUIRY_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="跟进人">
            <select className="input" value={form.ownerId} onChange={(event) => update('ownerId', event.target.value)}>
              <option value="">未分配</option>
              {staff.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="下次跟进">
            <input type="date" className="input" value={form.nextFollowUpAt} onChange={(event) => update('nextFollowUpAt', event.target.value)} />
          </Field>
          <Field label="备注" className="sm:col-span-3">
            <textarea className="input min-h-[64px]" value={form.remark} onChange={(event) => update('remark', event.target.value)} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------- purchase orders

export function PurchaseFormModal({
  open,
  customerId,
  initial,
  orders,
  onClose,
  onSaved
}: {
  open: boolean;
  customerId: string;
  initial?: PurchaseOrderDTO | null;
  orders: Array<{ id: string; orderNo: string; title: string }>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const staff = useStaff();
  const [form, setForm] = useState({
    productSummary: '',
    supplier: '',
    quantity: '',
    amount: '',
    currency: 'USD',
    status: 'CONFIRMED',
    orderedAt: dateOnly(new Date().toISOString()),
    expectedAt: '',
    ownerId: '',
    remark: '',
    orderMasterId: '',
    orderTitle: ''
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm({
      productSummary: initial?.productSummary ?? '',
      supplier: initial?.supplier ?? '',
      quantity: initial?.quantity ?? '',
      amount: initial?.amount != null ? String(initial.amount) : '',
      currency: initial?.currency ?? 'USD',
      status: initial?.status ?? 'CONFIRMED',
      orderedAt: dateOnly(initial?.orderedAt) || dateOnly(new Date().toISOString()),
      expectedAt: dateOnly(initial?.expectedAt),
      ownerId: initial?.ownerId ?? '',
      remark: initial?.remark ?? '',
      orderMasterId: initial?.orderMasterId ?? '',
      orderTitle: ''
    });
    setError('');
  }, [open, initial]);

  function update(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit() {
    if (!form.productSummary.trim()) {
      setError('请填写产品概述');
      return;
    }
    setSaving(true);
    setError('');
    const payload = {
      productSummary: form.productSummary.trim(),
      supplier: form.supplier,
      quantity: form.quantity,
      amount: numOrNull(form.amount),
      currency: form.currency,
      status: form.status,
      orderedAt: form.orderedAt,
      expectedAt: form.expectedAt || null,
      ownerId: form.ownerId || null,
      remark: form.remark,
      orderMasterId: form.orderMasterId || null,
      orderTitle: form.orderTitle
    };
    try {
      if (initial) {
        await patchJson(`/api/purchase-orders/${initial.id}`, payload);
        toast.success('采购订单已更新');
      } else {
        await postJson(`/api/customers/${customerId}/purchase-orders`, payload);
        toast.success('采购订单已创建', '已生成统一订单主表，物流可直接关联');
      }
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? `编辑采购订单 ${initial.poNo}` : '新建采购订单'}
      description={initial ? undefined : '保存后自动创建统一订单（OrderMaster），物流订单可直接挂到该订单上。'}
      size="lg"
      footer={<ModalActions onCancel={onClose} onSubmit={submit} saving={saving} />}
    >
      <div className="space-y-4">
        <InlineError message={error} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="产品概述" required className="sm:col-span-2">
            <input className="input" value={form.productSummary} onChange={(event) => update('productSummary', event.target.value)} placeholder="胡桃木餐桌 120 张 + 餐椅 480 把" />
          </Field>
          <Field label="供应商">
            <input className="input" value={form.supplier} onChange={(event) => update('supplier', event.target.value)} />
          </Field>
          <Field label="数量">
            <input className="input" value={form.quantity} onChange={(event) => update('quantity', event.target.value)} placeholder="120 张 / 480 把" />
          </Field>
          <Field label="金额">
            <input className="input" inputMode="decimal" value={form.amount} onChange={(event) => update('amount', event.target.value)} />
          </Field>
          <Field label="币种">
            <select className="input" value={form.currency} onChange={(event) => update('currency', event.target.value)}>
              {['USD', 'CNY', 'AUD', 'EUR', 'GBP'].map((currency) => (
                <option key={currency} value={currency}>
                  {currency}
                </option>
              ))}
            </select>
          </Field>
          <Field label="下单日期">
            <input type="date" className="input" value={form.orderedAt} onChange={(event) => update('orderedAt', event.target.value)} />
          </Field>
          <Field label="预计到货">
            <input type="date" className="input" value={form.expectedAt} onChange={(event) => update('expectedAt', event.target.value)} />
          </Field>
          <Field label="订单状态">
            <select className="input" value={form.status} onChange={(event) => update('status', event.target.value)}>
              {PURCHASE_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {PURCHASE_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="跟进人">
            <select className="input" value={form.ownerId} onChange={(event) => update('ownerId', event.target.value)}>
              <option value="">未分配</option>
              {staff.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                </option>
              ))}
            </select>
          </Field>
          {!initial ? (
            <>
              <Field label="关联统一订单" className="sm:col-span-2" hint="选择已有订单可与已有物流单互通；留空则新建统一订单">
                <select className="input" value={form.orderMasterId} onChange={(event) => update('orderMasterId', event.target.value)}>
                  <option value="">＋ 新建统一订单</option>
                  {orders.map((order) => (
                    <option key={order.id} value={order.id}>
                      {order.orderNo} · {order.title || '未命名订单'}
                    </option>
                  ))}
                </select>
              </Field>
              {form.orderMasterId ? null : (
                <Field label="统一订单标题" className="sm:col-span-2">
                  <input className="input" value={form.orderTitle} onChange={(event) => update('orderTitle', event.target.value)} placeholder="留空自动使用产品概述" />
                </Field>
              )}
            </>
          ) : null}
          <Field label="备注" className="sm:col-span-2">
            <textarea className="input min-h-[64px]" value={form.remark} onChange={(event) => update('remark', event.target.value)} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

// --------------------------------------------------------- logistics orders

export function LogisticsFormModal({
  open,
  customerId,
  initial,
  orders,
  onClose,
  onSaved
}: {
  open: boolean;
  customerId: string;
  initial?: LogisticsOrderDTO | null;
  orders: Array<{ id: string; orderNo: string; title: string }>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const staff = useStaff();
  const [form, setForm] = useState({
    mode: 'SEA',
    origin: '',
    destination: '',
    forwarder: '',
    freightCost: '',
    currency: 'USD',
    status: 'INQUIRY',
    quoteNo: '',
    etd: '',
    eta: '',
    actualArrival: '',
    containerNo: '',
    blNo: '',
    trackingNo: '',
    trackingUrl: '',
    ownerId: '',
    remark: '',
    orderMasterId: ''
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm({
      mode: initial?.mode ?? 'SEA',
      origin: initial?.origin ?? '',
      destination: initial?.destination ?? '',
      forwarder: initial?.forwarder ?? '',
      freightCost: initial?.freightCost != null ? String(initial.freightCost) : '',
      currency: initial?.currency ?? 'USD',
      status: initial?.status ?? 'INQUIRY',
      quoteNo: initial?.quoteNo ?? '',
      etd: dateOnly(initial?.etd),
      eta: dateOnly(initial?.eta),
      actualArrival: dateOnly(initial?.actualArrival),
      containerNo: initial?.containerNo ?? '',
      blNo: initial?.blNo ?? '',
      trackingNo: initial?.trackingNo ?? '',
      trackingUrl: initial?.trackingUrl ?? '',
      ownerId: initial?.ownerId ?? '',
      remark: initial?.remark ?? '',
      orderMasterId: initial?.orderMasterId ?? ''
    });
    setError('');
  }, [open, initial]);

  function update(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit() {
    setSaving(true);
    setError('');
    const payload = {
      ...form,
      freightCost: numOrNull(form.freightCost),
      ownerId: form.ownerId || null,
      orderMasterId: form.orderMasterId || null,
      etd: form.etd || null,
      eta: form.eta || null,
      actualArrival: form.actualArrival || null
    };
    try {
      if (initial) {
        await patchJson(`/api/logistics-orders/${initial.id}`, payload);
        toast.success('物流订单已更新', '采购视图与统一订单状态已同步');
      } else {
        await postJson(`/api/customers/${customerId}/logistics-orders`, payload);
        toast.success('物流订单已创建', '已关联统一订单，可开始记录轨迹');
      }
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? `编辑物流订单 ${initial.loNo}` : '新建物流订单 / 物流询价'}
      description={initial ? undefined : '状态选「物流询价」即为询价记录；关联统一订单后采购与物流状态自动互通。'}
      size="lg"
      footer={<ModalActions onCancel={onClose} onSubmit={submit} saving={saving} />}
    >
      <div className="space-y-4">
        <InlineError message={error} />
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="运输方式">
            <select className="input" value={form.mode} onChange={(event) => update('mode', event.target.value)}>
              {TRANSPORT_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {TRANSPORT_MODE_LABELS[mode]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="状态">
            <select className="input" value={form.status} onChange={(event) => update('status', event.target.value)}>
              {LOGISTICS_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {LOGISTICS_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="货代">
            <input className="input" value={form.forwarder} onChange={(event) => update('forwarder', event.target.value)} />
          </Field>
          <Field label="起运地">
            <input className="input" value={form.origin} onChange={(event) => update('origin', event.target.value)} placeholder="深圳蛇口" />
          </Field>
          <Field label="目的地">
            <input className="input" value={form.destination} onChange={(event) => update('destination', event.target.value)} placeholder="Sydney Port Botany" />
          </Field>
          <Field label="运费">
            <input className="input" inputMode="decimal" value={form.freightCost} onChange={(event) => update('freightCost', event.target.value)} />
          </Field>
          <Field label="币种">
            <select className="input" value={form.currency} onChange={(event) => update('currency', event.target.value)}>
              {['USD', 'CNY', 'AUD', 'EUR', 'GBP'].map((currency) => (
                <option key={currency} value={currency}>
                  {currency}
                </option>
              ))}
            </select>
          </Field>
          <Field label="ETD">
            <input type="date" className="input" value={form.etd} onChange={(event) => update('etd', event.target.value)} />
          </Field>
          <Field label="ETA">
            <input type="date" className="input" value={form.eta} onChange={(event) => update('eta', event.target.value)} />
          </Field>
          <Field label="柜号">
            <input className="input" value={form.containerNo} onChange={(event) => update('containerNo', event.target.value)} />
          </Field>
          <Field label="提单号">
            <input className="input" value={form.blNo} onChange={(event) => update('blNo', event.target.value)} />
          </Field>
          <Field label="追踪号">
            <input className="input" value={form.trackingNo} onChange={(event) => update('trackingNo', event.target.value)} />
          </Field>
          <Field label="跟踪链接" className="sm:col-span-2">
            <input className="input" value={form.trackingUrl} onChange={(event) => update('trackingUrl', event.target.value)} placeholder="https://carrier.com/track?..." />
          </Field>
          <Field label="跟进人">
            <select className="input" value={form.ownerId} onChange={(event) => update('ownerId', event.target.value)}>
              <option value="">未分配</option>
              {staff.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                </option>
              ))}
            </select>
          </Field>
          {!initial ? (
            <Field label="关联统一订单" className="sm:col-span-3" hint="选择采购订单所在的统一订单，可自动建立采购↔物流关联">
              <select className="input" value={form.orderMasterId} onChange={(event) => update('orderMasterId', event.target.value)}>
                <option value="">＋ 新建统一订单</option>
                {orders.map((order) => (
                  <option key={order.id} value={order.id}>
                    {order.orderNo} · {order.title || '未命名订单'}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
          <Field label="备注" className="sm:col-span-3">
            <textarea className="input min-h-[64px]" value={form.remark} onChange={(event) => update('remark', event.target.value)} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}
