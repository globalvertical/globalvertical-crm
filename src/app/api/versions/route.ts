import { api } from '@/lib/http';
import { listVersions } from '@/lib/versions';

export const dynamic = 'force-dynamic';

export const GET = api(async ({ req }) => {
  const search = req.nextUrl.searchParams;
  const items = await listVersions({
    customerId: search.get('customerId') ?? undefined,
    entityType: search.get('entityType') ?? undefined,
    entityId: search.get('entityId') ?? undefined,
    take: Number(search.get('take') ?? 50)
  });
  return { items };
}, { permission: 'version.read' });
