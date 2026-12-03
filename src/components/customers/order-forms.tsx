'use client';

import { useEffect, useRef, useState } from 'react';
import { patchJson, postJson, uploadFile } from '@/lib/client/api';
import { Field, InlineError, Modal, Spinner } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/icon';
import { useToast } from '@/components/toast';
import { ORDER_STATUSES, ORDER_STATUS_LABELS, TRACKING_STATUSES, TRACKING_STATUS_LABELS } from '@/lib/types';
import type { LogisticsOrderDTO, OrderItemDTO, OrderMasterDTO, PurchaseOrderDTO, TrackingEventDTO } from '@/types/api';
import { dateOnly, ModalActions } from './customer-forms';

// ---------------------------------------------------------------- tracking

export function TrackingFormModal({
  open,
  logisticsOrderId,
  initial,
  onClose,
  onSaved
}: {
  open: boolean;
  logisticsOrderId: string;
  initial?: TrackingEventDTO | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState({
    eventAt: '',
    status: 'IN_TRANSIT',
    location: '',
    description: '',
    source: 'MANUAL',
    isMilestone: false
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    setForm({
      eventAt: initial ? new Date(initial.eventAt).toISOString().slice(0, 16) : local,
      status: initial?.status ?? 'IN_TRANSIT',
      location: initial?.location ?? '',
      description: initial?.description ?? '',
      source: initial?.source ?? 'MANUAL',
      isMilestone: initial?.isMilestone ?? false
    });
    setError('');
  }, [open, initial]);

  async function submit() {
    if (!form.description.trim()) {
      setError('请填写轨迹描述');
      return;
    }
    setSaving(true);
    setError('');
    const payload = { ...form, eventAt: new Date(form.eventAt).toISOString() };
    try {
      if (initial) {
        await patchJson(`/api/tracking/${initial.id}`, payload);
        toast.success('轨迹节点已更新');
      } else {
        await postJson(`/api/logistics-orders/${logisticsOrderId}/tracking`, payload);
        toast.success('轨迹已记录', '采购视图与客户 PDF 会同步显示');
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
      title={initial ? '编辑轨迹节点' : '新增物流轨迹'}
      footer={<ModalActions onCancel={onClose} onSubmit={submit} saving={saving} />}
    >
      <div className="space-y-3">
        <InlineError message={error} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="时间">
            <input type="datetime-local" className="input" value={form.eventAt} onChange={(event) => setForm((current) => ({ ...current, eventAt: event.target.value }))} />
          </Field>
          <Field label="节点状态">
            <select className="input" value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value }))}>
              {TRACKING_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {TRACKING_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="地点">
            <input className="input" value={form.location} onChange={(event) => setForm((current) => ({ ...current, location: event.target.value }))} />
          </Field>
          <Field label="来源">
            <select className="input" value={form.source} onChange={(event) => setForm((current) => ({ ...current, source: event.target.value }))}>
              <option value="MANUAL">手工录入</option>
              <option value="CARRIER">船司/航司</option>
              <option value="WEBHOOK">系统对接</option>
            </select>
          </Field>
          <Field label="轨迹描述" required className="sm:col-span-2">
            <textarea className="input min-h-[80px]" value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} placeholder="如：MSC ANNA 已开航，预计 23 天后抵达悉尼" />
          </Field>
          <label className="flex items-center gap-2 text-[12px] text-navy-700">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-stone-300"
              checked={form.isMilestone}
              onChange={(event) => setForm((current) => ({ ...current, isMilestone: event.target.checked }))}
            />
            标记为关键节点（到港 / 清关 / 签收）
          </label>
        </div>
      </div>
    </Modal>
  );
}

// -------------------------------------------------------------------- item

export function ItemFormModal({
  open,
  orderId,
  customerId,
  initial,
  onClose,
  onSaved
}: {
  open: boolean;
  orderId: string;
  customerId: string;
  initial?: OrderItemDTO | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState({
    name: '',
    sku: '',
    description: '',
    quantity: '1',
    unit: 'PCS',
    unitWeightKg: '',
    totalWeightKg: '',
    volumeCbm: '',
    packageCount: '',
    declaredValue: '',
    currency: 'USD',
    hsCode: '',
    remark: ''
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [imageUrl, setImageUrl] = useState('');

  useEffect(() => {
    if (!open) return;
    setForm({
      name: initial?.name ?? '',
      sku: initial?.sku ?? '',
      description: initial?.description ?? '',
      quantity: initial?.quantity != null ? String(initial.quantity) : '1',
      unit: initial?.unit ?? 'PCS',
      unitWeightKg: initial?.unitWeightKg != null ? String(initial.unitWeightKg) : '',
      totalWeightKg: initial?.totalWeightKg != null ? String(initial.totalWeightKg) : '',
      volumeCbm: initial?.volumeCbm != null ? String(initial.volumeCbm) : '',
      packageCount: initial?.packageCount != null ? String(initial.packageCount) : '',
      declaredValue: initial?.declaredValue != null ? String(initial.declaredValue) : '',
      currency: initial?.currency ?? 'USD',
      hsCode: initial?.hsCode ?? '',
      remark: initial?.remark ?? ''
    });
    setImageUrl(initial?.imageUrl ?? '');
    setError('');
  }, [open, initial]);

  async function submit() {
    if (!form.name.trim()) {
      setError('请填写品名');
      return;
    }
    setSaving(true);
    setError('');
    const payload = {
      name: form.name.trim(),
      sku: form.sku,
      description: form.description,
      quantity: Number(form.quantity) || 1,
      unit: form.unit,
      unitWeightKg: form.unitWeightKg ? Number(form.unitWeightKg) : null,
      totalWeightKg: form.totalWeightKg ? Number(form.totalWeightKg) : null,
      volumeCbm: form.volumeCbm ? Number(form.volumeCbm) : null,
      packageCount: form.packageCount ? Number(form.packageCount) : null,
      declaredValue: form.declaredValue ? Number(form.declaredValue) : null,
      currency: form.currency,
      hsCode: form.hsCode,
      remark: form.remark,
      imageUrl
    };
    try {
      if (initial) {
        await patchJson(`/api/items/${initial.id}`, payload);
        toast.success('货物信息已更新');
      } else {
        await postJson(`/api/orders/${orderId}/items`, payload);
        toast.success('货物已添加');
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
      title={initial ? `编辑货物 ${initial.name}` : '新增货物明细'}
      size="lg"
      footer={<ModalActions onCancel={onClose} onSubmit={submit} saving={saving} />}
    >
      <div className="space-y-3">
        <InlineError message={error} />
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="品名" required className="sm:col-span-2">
            <input className="input" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} />
          </Field>
          <Field label="SKU">
            <input className="input" value={form.sku} onChange={(event) => setForm((current) => ({ ...current, sku: event.target.value }))} />
          </Field>
          <Field label="规格描述" className="sm:col-span-3">
            <input className="input" value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} placeholder="材质、尺寸、颜色…" />
          </Field>
          <Field label="数量">
            <input className="input" inputMode="decimal" value={form.quantity} onChange={(event) => setForm((current) => ({ ...current, quantity: event.target.value }))} />
          </Field>
          <Field label="单位">
            <input className="input" value={form.unit} onChange={(event) => setForm((current) => ({ ...current, unit: event.target.value }))} />
          </Field>
          <Field label="件数">
            <input className="input" inputMode="numeric" value={form.packageCount} onChange={(event) => setForm((current) => ({ ...current, packageCount: event.target.value }))} />
          </Field>
          <Field label="单件重量 kg">
            <input className="input" inputMode="decimal" value={form.unitWeightKg} onChange={(event) => setForm((current) => ({ ...current, unitWeightKg: event.target.value }))} />
          </Field>
          <Field label="总重量 kg">
            <input className="input" inputMode="decimal" value={form.totalWeightKg} onChange={(event) => setForm((current) => ({ ...current, totalWeightKg: event.target.value }))} />
          </Field>
          <Field label="体积 CBM">
            <input className="input" inputMode="decimal" value={form.volumeCbm} onChange={(event) => setForm((current) => ({ ...current, volumeCbm: event.target.value }))} />
          </Field>
          <Field label="货值">
            <input className="input" inputMode="decimal" value={form.declaredValue} onChange={(event) => setForm((current) => ({ ...current, declaredValue: event.target.value }))} />
          </Field>
          <Field label="币种">
            <select className="input" value={form.currency} onChange={(event) => setForm((current) => ({ ...current, currency: event.target.value }))}>
              {['USD', 'CNY', 'AUD', 'EUR', 'GBP'].map((currency) => (
                <option key={currency} value={currency}>
                  {currency}
                </option>
              ))}
            </select>
          </Field>
          <Field label="HS 编码">
            <input className="input" value={form.hsCode} onChange={(event) => setForm((current) => ({ ...current, hsCode: event.target.value }))} />
          </Field>
          <Field label="货物图片" hint="JPG/PNG/WEBP，≤10MB；同步展示在客户 PDF 缩略图" className="sm:col-span-3">
            <ImageUploader
              customerId={customerId}
              orderMasterId={orderId}
              orderItemId={initial?.id}
              currentUrl={imageUrl}
              onUploaded={(url) => setImageUrl(url)}
            />
          </Field>
          <Field label="备注" className="sm:col-span-3">
            <textarea className="input min-h-[60px]" value={form.remark} onChange={(event) => setForm((current) => ({ ...current, remark: event.target.value }))} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------- image upload

export function ImageUploader({
  customerId,
  orderMasterId,
  orderItemId,
  currentUrl,
  onUploaded
}: {
  customerId?: string;
  orderMasterId?: string;
  orderItemId?: string;
  currentUrl?: string;
  onUploaded: (url: string) => void;
}) {
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(currentUrl ?? '');

  useEffect(() => setPreview(currentUrl ?? ''), [currentUrl]);

  async function onChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      toast.error('仅支持 JPG / PNG / WEBP / GIF 图片');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('图片超过 10MB 限制');
      return;
    }
    setBusy(true);
    try {
      const form = new FormData();
      form.append('file', file);
      if (customerId) form.append('customerId', customerId);
      if (orderMasterId) form.append('orderMasterId', orderMasterId);
      if (orderItemId) form.append('orderItemId', orderItemId);
      const created = await uploadFile<{ url: string }>('/api/uploads', form);
      setPreview(created.url);
      onUploaded(created.url);
      toast.success('图片已上传', '已写入附件库并记录审计日志');
    } catch (error) {
      toast.error('上传失败', (error as Error).message);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <div className="flex items-center gap-3">
      <div className="flex h-16 w-20 items-center justify-center overflow-hidden rounded-lg border border-stone-200 bg-stone-50">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="货物图片" className="h-full w-full object-cover" />
        ) : (
          <Icon name="image" size={20} className="text-navy-300" />
        )}
      </div>
      <div>
        <button type="button" className="btn-ghost btn-xs" onClick={() => inputRef.current?.click()} disabled={busy}>
          {busy ? <Spinner size={12} /> : <Icon name="upload" size={13} />}
          {busy ? '上传中…' : preview ? '替换图片' : '上传图片'}
        </button>
        <p className="mt-1 text-[10.5px] text-navy-400">图片缺失时 PDF 显示占位图</p>
      </div>
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={onChange} />
    </div>
  );
}

// -------------------------------------------------------------------- link

export function LinkFormModal({
  open,
  orderId,
  purchaseOrders,
  logisticsOrders,
  onClose,
  onSaved
}: {
  open: boolean;
  orderId: string;
  purchaseOrders: PurchaseOrderDTO[];
  logisticsOrders: LogisticsOrderDTO[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [purchaseId, setPurchaseId] = useState('');
  const [logisticsId, setLogisticsId] = useState('');
  const [relationType, setRelationType] = useState('FULFILLMENT');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPurchaseId(purchaseOrders[0]?.id ?? '');
    setLogisticsId(logisticsOrders[0]?.id ?? '');
    setRelationType('FULFILLMENT');
    setNote('');
    setError('');
  }, [open, purchaseOrders, logisticsOrders]);

  async function submit() {
    if (!purchaseId || !logisticsId) {
      setError('请同时选择采购订单与物流订单');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const purchase = purchaseOrders.find((row) => row.id === purchaseId);
      await postJson(`/api/orders/${orderId}/links`, {
        customerId: purchase?.customerId,
        fromType: 'PURCHASE',
        fromId: purchaseId,
        toType: 'LOGISTICS',
        toId: logisticsId,
        relationType,
        note
      });
      toast.success('采购与物流订单已关联', '两边状态从此自动互通');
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
      title="关联采购订单与物流订单"
      description="关联后两条记录共享同一统一订单的主状态，任一板块更新都会同步展示。"
      footer={<ModalActions onCancel={onClose} onSubmit={submit} saving={saving} />}
    >
      <div className="space-y-3">
        <InlineError message={error} />
        <Field label="采购订单">
          <select className="input" value={purchaseId} onChange={(event) => setPurchaseId(event.target.value)}>
            <option value="">请选择</option>
            {purchaseOrders.map((row) => (
              <option key={row.id} value={row.id}>
                {row.poNo} · {row.productSummary.slice(0, 28)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="物流订单">
          <select className="input" value={logisticsId} onChange={(event) => setLogisticsId(event.target.value)}>
            <option value="">请选择</option>
            {logisticsOrders.map((row) => (
              <option key={row.id} value={row.id}>
                {row.loNo} · {row.origin} → {row.destination}
              </option>
            ))}
          </select>
        </Field>
        <Field label="关联类型">
          <select className="input" value={relationType} onChange={(event) => setRelationType(event.target.value)}>
            <option value="FULFILLMENT">整单履约</option>
            <option value="PARTIAL">部分出运</option>
            <option value="SPLIT">分批发运</option>
            <option value="REFERENCE">仅参考</option>
          </select>
        </Field>
        <Field label="说明">
          <textarea className="input min-h-[60px]" value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>
        {purchaseOrders.length === 0 || logisticsOrders.length === 0 ? (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-[11.5px] text-amber-800">需要至少一条采购订单与一条物流订单才能建立关联。</p>
        ) : null}
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------- order

export function OrderFormModal({
  open,
  order,
  onClose,
  onSaved
}: {
  open: boolean;
  order: OrderMasterDTO;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState({ title: '', status: 'CONFIRMED', totalAmount: '', currency: 'USD', orderDate: '', promisedDate: '', remark: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setForm({
      title: order.title,
      status: order.status,
      totalAmount: order.totalAmount != null ? String(order.totalAmount) : '',
      currency: order.currency,
      orderDate: dateOnly(order.orderDate),
      promisedDate: dateOnly(order.promisedDate),
      remark: order.remark ?? ''
    });
    setError('');
  }, [open, order]);

  async function submit() {
    setSaving(true);
    setError('');
    try {
      await patchJson(`/api/orders/${order.id}`, {
        ...form,
        totalAmount: form.totalAmount ? Number(form.totalAmount) : null,
        orderDate: form.orderDate || null,
        promisedDate: form.promisedDate || null
      });
      toast.success('统一订单已更新');
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={`编辑统一订单 ${order.orderNo}`} footer={<ModalActions onCancel={onClose} onSubmit={submit} saving={saving} />}>
      <div className="space-y-3">
        <InlineError message={error} />
        <Field label="订单标题">
          <input className="input" value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="状态">
            <select className="input" value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value }))}>
              {ORDER_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {ORDER_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="金额">
            <input className="input" inputMode="decimal" value={form.totalAmount} onChange={(event) => setForm((current) => ({ ...current, totalAmount: event.target.value }))} />
          </Field>
          <Field label="币种">
            <select className="input" value={form.currency} onChange={(event) => setForm((current) => ({ ...current, currency: event.target.value }))}>
              {['USD', 'CNY', 'AUD', 'EUR', 'GBP'].map((currency) => (
                <option key={currency} value={currency}>
                  {currency}
                </option>
              ))}
            </select>
          </Field>
          <Field label="下单日期">
            <input type="date" className="input" value={form.orderDate} onChange={(event) => setForm((current) => ({ ...current, orderDate: event.target.value }))} />
          </Field>
          <Field label="承诺交期">
            <input type="date" className="input" value={form.promisedDate} onChange={(event) => setForm((current) => ({ ...current, promisedDate: event.target.value }))} />
          </Field>
        </div>
        <Field label="备注">
          <textarea className="input min-h-[64px]" value={form.remark} onChange={(event) => setForm((current) => ({ ...current, remark: event.target.value }))} />
        </Field>
      </div>
    </Modal>
  );
}
