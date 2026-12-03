import { notFound } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { CustomerDetail } from '@/components/customers/customer-detail';

export const dynamic = 'force-dynamic';
export const metadata = { title: '客户详情' };

export default async function CustomerDetailPage({ params }: { params: { id: string } }) {
  const user = await getSessionUser();
  const exists = await prisma.customer.findFirst({ where: { id: params.id, deletedAt: null }, select: { id: true } });
  if (!exists) notFound();

  return <CustomerDetail customerId={params.id} permissions={user?.permissions ?? []} currentUserName={user?.name ?? ''} />;
}
