import { OrdersView } from '@/components/orders/orders-view';

export const dynamic = 'force-dynamic';
export const metadata = { title: '订单中心' };

export default function OrdersPage() {
  return <OrdersView />;
}
