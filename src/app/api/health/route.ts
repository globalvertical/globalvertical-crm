import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const startedAt = Date.now();
  try {
    const [customers, orders, users] = await Promise.all([
      prisma.customer.count(),
      prisma.orderMaster.count(),
      prisma.user.count()
    ]);
    return NextResponse.json({
      ok: true,
      status: 'healthy',
      database: 'connected',
      latencyMs: Date.now() - startedAt,
      counts: { customers, orders, users },
      time: new Date().toISOString(),
      version: '1.0.0'
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        status: 'degraded',
        database: 'error',
        error: (error as Error).message,
        time: new Date().toISOString()
      },
      { status: 503 }
    );
  }
}
