import type { RoleKey } from './types';

/**
 * Fine-grained permission catalogue. The UI hides actions the role cannot
 * perform; the API *always* re-checks on the server (never trust the client).
 */
export const PERMISSION_KEYS = [
  'customer.read',
  'customer.write',
  'customer.delete',
  'inquiry.read',
  'inquiry.write',
  'purchase.read',
  'purchase.write',
  'logistics.read',
  'logistics.write',
  'tracking.write',
  'order.read',
  'order.write',
  'order.link',
  'note.read',
  'note.write',
  'attachment.upload',
  'attachment.delete',
  'export.pdf',
  'export.data',
  'version.read',
  'version.restore',
  'audit.read',
  'reminder.read',
  'reminder.write',
  'user.manage',
  'settings.read',
  'settings.write',
  'backup.read',
  'backup.manage',
  'push.subscribe'
] as const;

export type Permission = (typeof PERMISSION_KEYS)[number];

export const PERMISSION_LABELS: Record<Permission, string> = {
  'customer.read': '查看客户',
  'customer.write': '新增/编辑客户',
  'customer.delete': '删除客户',
  'inquiry.read': '查看询盘',
  'inquiry.write': '维护询盘',
  'purchase.read': '查看采购订单',
  'purchase.write': '维护采购订单',
  'logistics.read': '查看物流订单',
  'logistics.write': '维护物流订单',
  'tracking.write': '维护物流轨迹',
  'order.read': '查看统一订单',
  'order.write': '维护统一订单',
  'order.link': '关联采购/物流订单',
  'note.read': '查看备注',
  'note.write': '写备注',
  'attachment.upload': '上传附件/图片',
  'attachment.delete': '删除附件',
  'export.pdf': '导出 PDF',
  'export.data': '导出 JSON/CSV',
  'version.read': '查看版本历史',
  'version.restore': '恢复到历史版本',
  'audit.read': '查看审计日志',
  'reminder.read': '查看提醒',
  'reminder.write': '处理跟进任务',
  'user.manage': '管理用户与权限',
  'settings.read': '查看系统设置',
  'settings.write': '修改系统设置',
  'backup.read': '查看/下载备份',
  'backup.manage': '备份与恢复',
  'push.subscribe': '订阅桌面通知'
};

const READ_ONLY: Permission[] = [
  'customer.read',
  'inquiry.read',
  'purchase.read',
  'logistics.read',
  'order.read',
  'note.read',
  'export.pdf',
  'version.read',
  'reminder.read'
];

const COMMON_WRITE: Permission[] = [
  ...READ_ONLY,
  'note.write',
  'attachment.upload',
  'export.data',
  'reminder.write',
  'push.subscribe',
  'order.link'
];

export const ROLE_MATRIX: Record<RoleKey, Permission[]> = {
  ADMIN: [...PERMISSION_KEYS],
  PURCHASING: [
    ...COMMON_WRITE,
    'customer.write',
    'inquiry.write',
    'purchase.write',
    'order.write',
    'audit.read',
    'settings.read'
  ],
  LOGISTICS: [
    ...COMMON_WRITE,
    'logistics.write',
    'tracking.write',
    'order.write',
    'customer.write',
    'audit.read'
  ],
  VIEWER: [...READ_ONLY]
};

export function permissionsForRole(roleKey: string, extraJson?: string | null): Permission[] {
  const base = new Set<Permission>(ROLE_MATRIX[(roleKey as RoleKey) ?? 'VIEWER'] ?? READ_ONLY);
  if (extraJson) {
    try {
      const extra = JSON.parse(extraJson);
      if (Array.isArray(extra)) {
        for (const p of extra) if (typeof p === 'string') base.add(p as Permission);
      }
    } catch {
      /* ignore malformed overrides */
    }
  }
  return [...base];
}

export function hasPermission(
  permissions: readonly string[],
  required: Permission | Permission[] | undefined | null
): boolean {
  if (!required) return true;
  if (permissions.includes('*')) return true;
  const list = Array.isArray(required) ? required : [required];
  return list.some((p) => permissions.includes(p));
}

/**
 * Feature-level helper used by UI components: given the current user's
 * permission list, may they edit the purchasing board?
 */
export function canEditPurchasing(permissions: readonly string[]): boolean {
  return hasPermission(permissions, 'inquiry.write') || hasPermission(permissions, 'purchase.write');
}

export function canEditLogistics(permissions: readonly string[]): boolean {
  return hasPermission(permissions, 'logistics.write');
}
