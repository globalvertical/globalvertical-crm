import { describe, expect, it } from 'vitest';
import {
  ROLE_MATRIX,
  canEditLogistics,
  canEditPurchasing,
  hasPermission,
  permissionsForRole,
  type Permission
} from '@/lib/permissions';

describe('角色权限矩阵', () => {
  it('管理员拥有全部权限', () => {
    const admin = permissionsForRole('ADMIN');
    expect(admin).toContain('customer.write');
    expect(admin).toContain('user.manage');
    expect(admin).toContain('backup.manage');
    expect(admin.length).toBeGreaterThan(25);
  });

  it('采购可以维护采购板块并关联订单，但不能改用户', () => {
    const purchasing = permissionsForRole('PURCHASING');
    expect(purchasing).toContain('inquiry.write');
    expect(purchasing).toContain('purchase.write');
    expect(purchasing).toContain('order.link');
    expect(purchasing).not.toContain('user.manage');
    expect(purchasing).not.toContain('backup.manage');
    expect(canEditPurchasing(purchasing)).toBe(true);
    expect(canEditLogistics(purchasing)).toBe(false);
  });

  it('物流可以维护物流与轨迹，但不能改采购订单', () => {
    const logistics = permissionsForRole('LOGISTICS');
    expect(logistics).toContain('logistics.write');
    expect(logistics).toContain('tracking.write');
    expect(logistics).not.toContain('purchase.write');
    expect(canEditLogistics(logistics)).toBe(true);
    expect(canEditPurchasing(logistics)).toBe(false);
  });

  it('只读访客没有任何写权限', () => {
    const viewer = permissionsForRole('VIEWER');
    const writePermissions = viewer.filter((permission) => permission.endsWith('.write') || permission === 'user.manage' || permission === 'backup.manage');
    expect(writePermissions).toEqual([]);
    expect(viewer).toContain('customer.read');
    expect(viewer).toContain('export.pdf');
  });

  it('支持角色级额外授权（JSON 覆盖）', () => {
    const tweaked = permissionsForRole('VIEWER', JSON.stringify(['audit.read']));
    expect(tweaked).toContain('audit.read');
    expect(tweaked).toContain('customer.read');
  });

  it('损坏的额外授权 JSON 不会破坏基础权限', () => {
    const safe = permissionsForRole('LOGISTICS', '{not-json');
    expect(safe).toEqual(ROLE_MATRIX.LOGISTICS);
  });

  it('hasPermission 处理单值、数组与空值', () => {
    const perms: Permission[] = ['customer.read', 'note.write'];
    expect(hasPermission(perms, 'customer.read')).toBe(true);
    expect(hasPermission(perms, 'customer.delete')).toBe(false);
    expect(hasPermission(perms, ['customer.delete', 'note.write'])).toBe(true);
    expect(hasPermission(perms, undefined)).toBe(true);
    expect(hasPermission(['*'], 'backup.manage')).toBe(true);
  });
});
