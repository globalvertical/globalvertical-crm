import { notFound } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { OrderDetailView } from '@/components/orders/order-detail-view';

export const dynamic = 'force-dynamic';
export const metadata = { title: '订单详情' };

export default async function OrderDetailPage({ params }: { params: { id: string } }) {
  const user = await getSessionUser();
  const exists = await prisma.orderMaster.findFirst({ where: { id: params.id, deletedAt: null }, select: { id: true } });
  if (!exists) notFound();

  return <OrderDetailView orderId={params.id} permissions={user?.permissions ?? []} currentUserName={user?.name ?? ''} />;
}
