import { prisma } from '@/lib/prisma';
import { api } from '@/lib/http';
import { dashboardStats } from '@/lib/services/customers';
import { reminderStats } from '@/lib/followup';
import { dateKey } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export const GET = api(async () => {
  const [dashboard, reminders] = await Promise.all([dashboardStats(), reminderStats()]);

  const since = new Date(Date.now() - 180 * 86_400_000);
  const orders = await prisma.orderMaster.findMany({
    where: { deletedAt: null, orderDate: { gte: since } },
    select: { orderDate: true, totalAmount: true, status: true, currency: true }
  });

  const months: Array<{ key: string; label: string; orders: number; amount: number }> = [];
  for (let i = 5; i >= 0; i -= 1) {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - i);
    const key = dateKey(date).slice(0, 7);
    months.push({ key, label: key, orders: 0, amount: 0 });
  }
  for (const order of orders) {
    const key = dateKey(order.orderDate).slice(0, 7);
    const bucket = months.find((month) => month.key === key);
    if (bucket) {
      bucket.orders += 1;
      bucket.amount += order.totalAmount ?? 0;
    }
  }

  const purchaseTotal = await prisma.purchaseOrder.aggregate({
    where: { deletedAt: null },
    _sum: { amount: true }
  });
  const freightTotal = await prisma.logisticsOrder.aggregate({
    where: { deletedAt: null },
    _sum: { freightCost: true }
  });

  const topCustomers = await prisma.customer.findMany({
    where: { deletedAt: null },
    take: 5,
    orderBy: { purchaseOrders: { _count: 'desc' } },
    select: {
      id: true,
      name: true,
      code: true,
      isOverdue: true,
      overdueDays: true,
      _count: { select: { purchaseOrders: true, logisticsOrders: true, inquiries: true } }
    }
  });

  const statusBreakdown = await prisma.inquiry.groupBy({
    by: ['followUpStatus'],
    where: { deletedAt: null },
    _count: { followUpStatus: true }
  });

  return {
    dashboard,
    reminders,
    trends: { months },
    totals: {
      purchaseAmount: purchaseTotal._sum.amount ?? 0,
      freightAmount: freightTotal._sum.freightCost ?? 0
    },
    topCustomers,
    inquiryStatus: statusBreakdown.map((row) => ({ status: row.followUpStatus, count: row._count.followUpStatus }))
  };
}, { permission: 'customer.read' });
