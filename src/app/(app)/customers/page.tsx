import { getSessionUser } from '@/lib/auth';
import { CustomerListView } from '@/components/customers/customer-list-view';

export const dynamic = 'force-dynamic';
export const metadata = { title: '客户' };

export default async function CustomersPage() {
  const user = await getSessionUser();
  return <CustomerListView canCreate={Boolean(user?.permissions.includes('customer.write'))} />;
}
