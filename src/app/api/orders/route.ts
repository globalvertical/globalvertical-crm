import { api } from '@/lib/http';
import { listOrders } from '@/lib/services/orders';

export const dynamic = 'force-dynamic';

export const GET = api(async ({ req }) => {
  const search = req.nextUrl.searchParams;
  return listOrders({
    q: search.get('q') ?? undefined,
    customerId: search.get('customerId') ?? undefined,
    status: search.get('status') ?? undefined,
    page: Number(search.get('page') ?? 1),
    pageSize: Number(search.get('pageSize') ?? 20)
  });
}, { permission: 'order.read' });
