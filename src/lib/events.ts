/**
 * Tiny in-process pub/sub used for realtime collaboration.
 *
 * The browser connects to GET /api/realtime (SSE). Every mutation route calls
 * `publishEvent(...)`, which appends to a bounded ring buffer so clients that
 * reconnect (or fall back to polling with `?since=`) can catch up.
 *
 * Limitation (documented in README): the hub is per Node process. With several
 * replicas use the polling fallback or swap this module for Redis pub/sub.
 */

export type RealtimeEventType =
  | 'customer.created'
  | 'customer.updated'
  | 'customer.deleted'
  | 'inquiry.created'
  | 'inquiry.updated'
  | 'inquiry.deleted'
  | 'purchase.created'
  | 'purchase.updated'
  | 'purchase.deleted'
  | 'logistics.created'
  | 'logistics.updated'
  | 'logistics.deleted'
  | 'order.updated'
  | 'order.linked'
  | 'item.created'
  | 'item.updated'
  | 'item.deleted'
  | 'tracking.created'
  | 'tracking.updated'
  | 'tracking.deleted'
  | 'note.created'
  | 'note.updated'
  | 'note.deleted'
  | 'note.draft'
  | 'attachment.created'
  | 'task.updated'
  | 'version.restored';

export interface RealtimeEvent {
  id: number;
  type: RealtimeEventType;
  at: string;
  actor: string;
  customerId?: string | null;
  entityType: string;
  entityId: string;
  payload?: Record<string, unknown>;
}

interface HubState {
  seq: number;
  buffer: RealtimeEvent[];
  subscribers: Set<(event: RealtimeEvent) => void>;
}

const globalForHub = globalThis as unknown as { __gvHub?: HubState };

const hub: HubState =
  globalForHub.__gvHub ??
  (globalForHub.__gvHub = {
    seq: 0,
    buffer: [],
    subscribers: new Set()
  });

const MAX_BUFFER = 300;

export function publishEvent(input: Omit<RealtimeEvent, 'id' | 'at'>): RealtimeEvent {
  const event: RealtimeEvent = {
    ...input,
    id: hub.seq + 1,
    at: new Date().toISOString()
  };
  hub.seq = event.id;
  hub.buffer.push(event);
  if (hub.buffer.length > MAX_BUFFER) hub.buffer.splice(0, hub.buffer.length - MAX_BUFFER);
  for (const subscriber of hub.subscribers) {
    try {
      subscriber(event);
    } catch {
      /* a broken subscriber must never break the mutation */
    }
  }
  return event;
}

export function subscribe(fn: (event: RealtimeEvent) => void): () => void {
  hub.subscribers.add(fn);
  return () => hub.subscribers.delete(fn);
}

export function eventsSince(seq: number): RealtimeEvent[] {
  return hub.buffer.filter((event) => event.id > seq);
}

export function currentSeq(): number {
  return hub.seq;
}

export function subscriberCount(): number {
  return hub.subscribers.size;
}
