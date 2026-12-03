import { Prisma } from '@prisma/client';
import { prisma } from '../prisma';
import { recordAudit } from '../audit';
import { publishEvent } from '../events';
import { customerCode } from '../sequence';
import { notFound } from '../errors';
import { parseJson } from '../utils';
import type { SessionUser } from '../auth';
import { generateFollowUpTasks } from '../followup';
import type { customerCreateSchema, customerUpdateSchema } from '../validators';
import type { z } from 'zod';

type CustomerCreate = z.infer<typeof customerCreateSchema>;
type CustomerUpdate = z.infer<typeof customerUpdateSchema>;

export interface RequestMeta {
  ip?: string;
  userAgent?: string;
}

const listInclude = {
  owner: { select: { id: true, name: true } },
  _count: { select: { inquiries: true, purchaseOrders: true, logisticsOrders: true, orders: true, followUpTasks: true } }
} satisfies Prisma.CustomerInclude;

export interface ListParams {
  q: string;
  status?: 'ACTIVE' | 'ARCHIVED';
  overdue?: '1' | '0';
  ownerId?: string;
  level?: 'A' | 'B' | 'C';
  page: number;
  pageSize: number;
  sort: 'lastFollowUpAt' | 'name' | 'createdAt' | 'nextFollowUpAt';
}

export async function searchCustomers(params: ListParams) {
  const where: Prisma.CustomerWhereInput = { deletedAt: null };
  if (params.q) {
    where.OR = [
      { name: { contains: params.q } },
      { company: { contains: params.q } },
      { code: { contains: params.q } },
      { contactName: { contains: params.q } },
      { phone: { contains: params.q } },
      { email: { contains: params.q } },
      { wechat: { contains: params.q } }
    ];
  }
  if (params.status) where.status = params.status;
  if (params.overdue === '1') where.isOverdue = true;
  if (params.ownerId) where.ownerId = params.ownerId;
  if (params.level) where.level = params.level;

  const orderBy: Prisma.CustomerOrderByWithRelationInput[] = [
    { isOverdue: 'desc' },
    { overdueDays: 'desc' }
  ];
  if (params.sort === 'name') orderBy.push({ name: 'asc' });
  else if (params.sort === 'createdAt') orderBy.push({ createdAt: 'desc' });
  else if (params.sort === 'nextFollowUpAt') orderBy.push({ nextFollowUpAt: 'asc' });
  else orderBy.push({ lastFollowUpAt: 'desc' });

  const take = Math.min(params.pageSize, 100);
  const skip = (Math.max(params.page, 1) - 1) * take;

  const [total, rows] = await Promise.all([
    prisma.customer.count({ where }),
    prisma.customer.findMany({ where, include: listInclude, orderBy, skip, take })
  ]);

  const ids = rows.map((row) => row.id);
  const notes = ids.length
    ? await prisma.note.findMany({
        where: { customerId: { in: ids }, isDraft: false, deletedAt: null },
        orderBy: { createdAt: 'desc' },
        distinct: ['customerId'],
        select: {
          customerId: true,
          content: true,
          createdAt: true,
          author: { select: { name: true } }
        }
      })
    : [];
  const noteMap = new Map(notes.map((note) => [note.customerId, note]));

  const items = rows.map((row) => {
    const note = noteMap.get(row.id);
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      company: row.company,
      contactName: row.contactName,
      phone: row.phone,
      email: row.email,
      level: row.level,
      status: row.status,
      source: row.source,
      tags: parseJson<string[]>(row.tags, []),
      ownerName: row.owner?.name ?? '未分配',
      lastFollowUpAt: row.lastFollowUpAt,
      nextFollowUpAt: row.nextFollowUpAt,
      overdueDays: row.overdueDays,
      isOverdue: row.isOverdue,
      createdAt: row.createdAt,
      counts: {
        inquiries: row._count.inquiries,
        purchaseOrders: row._count.purchaseOrders,
        logisticsOrders: row._count.logisticsOrders,
        orders: row._count.orders
      },
      lastNote: note ? { content: note.content, createdAt: note.createdAt, author: note.author?.name ?? '—' } : null
    };
  });

  return { items, total, page: params.page, pageSize: take, totalPages: Math.max(1, Math.ceil(total / take)) };
}

/** Suggestions for the top search box (name / company / code / phone). */
export async function suggestCustomers(q: string, limit = 8) {
  if (!q.trim()) return [];
  const rows = await prisma.customer.findMany({
    where: {
      deletedAt: null,
      OR: [
        { name: { contains: q } },
        { company: { contains: q } },
        { code: { contains: q } },
        { contactName: { contains: q } },
        { phone: { contains: q } }
      ]
    },
    select: {
      id: true,
      code: true,
      name: true,
      company: true,
      phone: true,
      isOverdue: true,
      overdueDays: true,
      _count: { select: { purchaseOrders: true, logisticsOrders: true } }
    },
    orderBy: [{ isOverdue: 'desc' }, { updatedAt: 'desc' }],
    take: Math.min(limit, 20)
  });
  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    company: row.company,
    phone: row.phone,
    isOverdue: row.isOverdue,
    overdueDays: row.overdueDays,
    purchaseOrders: row._count.purchaseOrders,
    logisticsOrders: row._count.logisticsOrders
  }));
}

export async function getCustomerDetail(customerId: string) {
  const customer = await prisma.customer.findFirst({
    where: { id: customerId, deletedAt: null },
    include: {
      owner: { select: { id: true, name: true } },
      createdBy: { select: { id: true, name: true } }
    }
  });
  if (!customer) throw notFound('客户不存在');

  const [inquiries, purchases, logistics, orders, notes, tasks, versions, exports] = await Promise.all([
    prisma.inquiry.findMany({
      where: { customerId, deletedAt: null },
      include: {
        owner: { select: { id: true, name: true } },
        order: { select: { id: true, orderNo: true, status: true } }
      },
      orderBy: { inquiryAt: 'desc' }
    }),
    prisma.purchaseOrder.findMany({
      where: { customerId, deletedAt: null },
      include: {
        owner: { select: { id: true, name: true } },
        order: {
          select: {
            id: true,
            orderNo: true,
            status: true,
            logisticsOrders: {
              where: { deletedAt: null },
              select: {
                id: true,
                loNo: true,
                status: true,
                mode: true,
                origin: true,
                destination: true,
                forwarder: true,
                freightCost: true,
                currency: true,
                etd: true,
                eta: true,
                trackingEvents: {
                  where: { deletedAt: null },
                  orderBy: { eventAt: 'desc' },
                  take: 1,
                  select: { id: true, status: true, location: true, description: true, eventAt: true }
                }
              }
            }
          }
        },
        items: { where: { deletedAt: null }, include: { imageAttachment: true } }
      },
      orderBy: { orderedAt: 'desc' }
    }),
    prisma.logisticsOrder.findMany({
      where: { customerId, deletedAt: null },
      include: {
        owner: { select: { id: true, name: true } },
        order: {
          select: {
            id: true,
            orderNo: true,
            status: true,
            purchaseOrder: {
              select: {
                id: true,
                poNo: true,
                status: true,
                amount: true,
                currency: true,
                supplier: true
              }
            }
          }
        },
        shipments: { orderBy: { createdAt: 'desc' } },
        trackingEvents: { where: { deletedAt: null }, orderBy: { eventAt: 'desc' } }
      },
      orderBy: { createdAt: 'desc' }
    }),
    prisma.orderMaster.findMany({
      where: { customerId, deletedAt: null },
      include: {
        purchaseOrder: { select: { id: true, poNo: true, status: true } },
        logisticsOrders: { where: { deletedAt: null }, select: { id: true, loNo: true, status: true, mode: true } },
        items: { where: { deletedAt: null }, include: { imageAttachment: true } }
      },
      orderBy: { orderDate: 'desc' }
    }),
    prisma.note.findMany({
      where: { customerId, deletedAt: null },
      include: { author: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100
    }),
    prisma.followUpTask.findMany({
      where: { customerId, status: { in: ['PENDING', 'SNOOZED'] } },
      orderBy: { dueAt: 'asc' },
      take: 20
    }),
    prisma.versionSnapshot.findMany({
      where: { customerId },
      include: { createdBy: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 30
    }),
    prisma.exportLog.findMany({ where: { customerId }, orderBy: { createdAt: 'desc' }, take: 10 })
  ]);

  const draft = await prisma.note.findFirst({
    where: { customerId, isDraft: true },
    orderBy: { updatedAt: 'desc' }
  });

  const totalPurchaseAmount = purchases.reduce((sum, row) => sum + (row.amount ?? 0), 0);
  const totalFreight = logistics.reduce((sum, row) => sum + (row.freightCost ?? 0), 0);

  return {
    customer,
    inquiries,
    purchaseOrders: purchases,
    logisticsOrders: logistics,
    orders,
    notes,
    draftNote: draft,
    pendingTasks: tasks,
    versions,
    exportLogs: exports,
    stats: {
      inquiries: inquiries.length,
      purchaseOrders: purchases.length,
      logisticsOrders: logistics.length,
      orders: orders.length,
      items: orders.reduce((sum, order) => sum + order.items.length, 0),
      trackingEvents: logistics.reduce((sum, row) => sum + row.trackingEvents.length, 0),
      totalPurchaseAmount,
      purchaseCurrency: purchases[0]?.currency ?? 'USD',
      totalFreight,
      freightCurrency: logistics[0]?.currency ?? 'USD'
    }
  };
}

export async function createCustomer(input: CustomerCreate, user: SessionUser, meta: RequestMeta = {}) {
  const code = await customerCode();
  const created = await prisma.$transaction(async (tx) => {
    const customer = await tx.customer.create({
      data: {
        code,
        name: input.name,
        company: input.company ?? '',
        contactName: input.contactName ?? '',
        phone: input.phone ?? '',
        email: input.email ?? '',
        wechat: input.wechat ?? '',
        country: input.country ?? '',
        address: input.address ?? '',
        source: input.source ?? 'REFERRAL',
        tags: JSON.stringify(input.tags ?? []),
        level: input.level ?? 'B',
        status: input.status ?? 'ACTIVE',
        remark: input.remark ?? '',
        ownerId: input.ownerId ?? user.id,
        createdById: user.id,
        lastFollowUpAt: new Date(),
        lastContactAt: new Date()
      }
    });
    await recordAudit(tx, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: 'CREATE',
      entityType: 'CUSTOMER',
      entityId: customer.id,
      customerId: customer.id,
      summary: `新建客户 ${customer.name}（${customer.code}）`,
      after: customer,
      ip: meta.ip,
      userAgent: meta.userAgent
    });
    return customer;
  });

  publishEvent({
    type: 'customer.created',
    actor: user.name,
    customerId: created.id,
    entityType: 'CUSTOMER',
    entityId: created.id,
    payload: { name: created.name, code: created.code }
  });

  await generateFollowUpTasks({ customerId: created.id }).catch(() => undefined);
  return created;
}

export async function updateCustomer(
  customerId: string,
  input: CustomerUpdate,
  user: SessionUser,
  meta: RequestMeta = {}
) {
  const before = await prisma.customer.findFirst({ where: { id: customerId, deletedAt: null } });
  if (!before) throw notFound('客户不存在');

  const data: Prisma.CustomerUpdateInput = {};
  const assignable: Array<keyof CustomerUpdate> = [
    'name',
    'company',
    'contactName',
    'phone',
    'email',
    'wechat',
    'country',
    'address',
    'source',
    'level',
    'status',
    'remark',
    'ownerId'
  ];
  for (const key of assignable) {
    const value = input[key];
    if (value !== undefined) (data as Record<string, unknown>)[key] = value;
  }
  if (input.tags !== undefined) data.tags = JSON.stringify(input.tags);

  const updated = await prisma.$transaction(async (tx) => {
    const customer = await tx.customer.update({ where: { id: customerId }, data });
    await recordAudit(tx, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: 'UPDATE',
      entityType: 'CUSTOMER',
      entityId: customer.id,
      customerId: customer.id,
      summary: `编辑客户资料 ${customer.name}`,
      before,
      after: customer,
      ip: meta.ip,
      userAgent: meta.userAgent
    });
    return customer;
  });

  publishEvent({
    type: 'customer.updated',
    actor: user.name,
    customerId: updated.id,
    entityType: 'CUSTOMER',
    entityId: updated.id,
    payload: { name: updated.name }
  });
  return updated;
}

/** Soft delete keeps every relation and the full audit trail intact. */
export async function deleteCustomer(customerId: string, user: SessionUser, meta: RequestMeta = {}) {
  const before = await prisma.customer.findFirst({ where: { id: customerId, deletedAt: null } });
  if (!before) throw notFound('客户不存在');

  const deleted = await prisma.$transaction(async (tx) => {
    const customer = await tx.customer.update({ where: { id: customerId }, data: { deletedAt: new Date() } });
    await recordAudit(tx, {
      userId: user.id,
      actorName: user.name,
      actorRole: user.roleName,
      action: 'DELETE',
      entityType: 'CUSTOMER',
      entityId: customer.id,
      customerId: customer.id,
      summary: `删除客户 ${customer.name}（软删除，可恢复）`,
      before,
      after: customer,
      ip: meta.ip,
      userAgent: meta.userAgent
    });
    return customer;
  });

  publishEvent({
    type: 'customer.deleted',
    actor: user.name,
    customerId: deleted.id,
    entityType: 'CUSTOMER',
    entityId: deleted.id
  });
  return { id: deleted.id };
}

export async function dashboardStats() {
  const now = new Date();
  const startOfMonth = new Date(`${now.toISOString().slice(0, 7)}-01T00:00:00.000Z`);

  const [customers, activeCustomers, overdue, inquiries, purchases, logistics, orders, tasksToday, completedToday, pendingTasks, newThisMonth] =
    await Promise.all([
      prisma.customer.count({ where: { deletedAt: null } }),
      prisma.customer.count({ where: { deletedAt: null, status: 'ACTIVE' } }),
      prisma.customer.count({ where: { deletedAt: null, status: 'ACTIVE', isOverdue: true } }),
      prisma.inquiry.count({ where: { deletedAt: null } }),
      prisma.purchaseOrder.count({ where: { deletedAt: null } }),
      prisma.logisticsOrder.count({ where: { deletedAt: null } }),
      prisma.orderMaster.count({ where: { deletedAt: null } }),
      prisma.followUpTask.count({
        where: { status: 'PENDING', dueAt: { lte: new Date(now.getTime() + 86_400_000) } }
      }),
      prisma.followUpTask.count({ where: { status: 'DONE', completedAt: { gte: new Date(now.getTime() - 7 * 86_400_000) } } }),
      prisma.followUpTask.count({ where: { status: 'PENDING' } }),
      prisma.customer.count({ where: { deletedAt: null, createdAt: { gte: startOfMonth } } })
    ]);

  const recentCustomers = await prisma.customer.findMany({
    where: { deletedAt: null },
    orderBy: { updatedAt: 'desc' },
    take: 6,
    select: {
      id: true,
      name: true,
      code: true,
      isOverdue: true,
      overdueDays: true,
      lastFollowUpAt: true,
      nextFollowUpAt: true,
      _count: { select: { inquiries: true, purchaseOrders: true, logisticsOrders: true } }
    }
  });

  const recentEvents = await prisma.auditLog.findMany({
    orderBy: { createdAt: 'desc' },
    take: 10,
    select: {
      id: true,
      actorName: true,
      action: true,
      entityType: true,
      entityId: true,
      summary: true,
      customerId: true,
      createdAt: true
    }
  });

  const stageCounts = await prisma.orderMaster.groupBy({ by: ['status'], where: { deletedAt: null }, _count: { status: true } });

  const [purchaseTotal, freightTotal] = await Promise.all([
    prisma.purchaseOrder.aggregate({ where: { deletedAt: null }, _sum: { amount: true } }),
    prisma.logisticsOrder.aggregate({ where: { deletedAt: null }, _sum: { freightCost: true } })
  ]);

  return {
    customers,
    activeCustomers,
    overdue,
    newThisMonth,
    inquiries,
    purchases,
    logistics,
    orders,
    tasksToday,
    pendingTasks,
    completedThisWeek: completedToday,
    purchaseAmount: purchaseTotal._sum.amount ?? 0,
    freightAmount: freightTotal._sum.freightCost ?? 0,
    recentCustomers,
    recentEvents,
    stageCounts: stageCounts.map((row) => ({ status: row.status, count: row._count.status }))
  };
}
