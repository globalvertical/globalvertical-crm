import { api } from '@/lib/http';
import { currentSeq, eventsSince, subscribe, type RealtimeEvent } from '@/lib/events';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Realtime channel.
 *  - `GET /api/realtime`            → Server-Sent Events stream (live)
 *  - `GET /api/realtime?poll=1&since=N` → catch-up JSON (fallback when SSE is blocked)
 *
 * Every mutate route publishes an event with a monotonic id; the client resumes
 * from `?since=` after reconnects, so nothing is lost on a dropped connection.
 */
export const GET = api(
  async ({ req }) => {
    const since = Number(req.nextUrl.searchParams.get('since') ?? 0);
    const safeSince = Number.isFinite(since) ? since : 0;

    if (req.nextUrl.searchParams.get('poll') === '1') {
      return { events: eventsSince(safeSince), seq: currentSeq() };
    }

    const encoder = new TextEncoder();
    let unsubscribe: () => void = () => undefined;
    let heartbeat: ReturnType<typeof setInterval> | null = null;

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const send = (event: RealtimeEvent | { type: string; at: string; id: number }) => {
          try {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
          } catch {
            /* controller already closed */
          }
        };

        send({ id: currentSeq(), type: 'hello', at: new Date().toISOString() });
        for (const event of eventsSince(safeSince)) send(event);

        unsubscribe = subscribe(send);
        heartbeat = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(': ping\n\n'));
          } catch {
            /* ignore */
          }
        }, 25_000);

        req.signal.addEventListener('abort', () => {
          unsubscribe();
          if (heartbeat) clearInterval(heartbeat);
          try {
            controller.close();
          } catch {
            /* already closed */
          }
        });
      },
      cancel() {
        unsubscribe();
        if (heartbeat) clearInterval(heartbeat);
      }
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no'
      }
    });
  },
  { permission: 'customer.read' }
);
