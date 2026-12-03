'use client';

import { useEffect, useRef, useState } from 'react';
import type { RealtimeEvent } from '@/lib/events';

export function useDebounced<T>(value: T, delay = 280): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export function useInterval(callback: () => void, delay: number | null) {
  const saved = useRef(callback);
  useEffect(() => {
    saved.current = callback;
  }, [callback]);
  useEffect(() => {
    if (delay === null) return;
    const timer = window.setInterval(() => saved.current(), delay);
    return () => window.clearInterval(timer);
  }, [delay]);
}

/**
 * Live collaboration channel.
 *
 * Preferred transport is SSE (`/api/realtime`). If the connection cannot be
 * established (proxy blocks streaming), the hook transparently degrades to
 * polling `/api/realtime?poll=1&since=` every 6s — the requirement allows either.
 */
export function useRealtime(
  handler: (event: RealtimeEvent) => void,
  options: { enabled?: boolean } = {}
): { connected: boolean; mode: 'sse' | 'poll' | 'off' } {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;
  const [connected, setConnected] = useState(false);
  const [mode, setMode] = useState<'sse' | 'poll' | 'off'>('off');

  useEffect(() => {
    if (options.enabled === false) {
      setMode('off');
      return;
    }
    let stopped = false;
    let source: EventSource | null = null;
    let pollTimer: number | null = null;
    let since = 0;
    let sseFailed = false;

    const dispatch = (event: RealtimeEvent) => {
      if (typeof event.id === 'number') since = Math.max(since, event.id);
      if ((event.type as string) === 'hello') return;
      handlerRef.current(event);
    };

    const startPolling = () => {
      if (pollTimer !== null || stopped) return;
      setMode('poll');
      pollTimer = window.setInterval(async () => {
        try {
          const response = await fetch(`/api/realtime?poll=1&since=${since}`, { credentials: 'same-origin' });
          if (!response.ok) return;
          const payload = (await response.json()) as { data?: { events?: RealtimeEvent[]; seq?: number } };
          for (const event of payload.data?.events ?? []) dispatch(event);
          setConnected(true);
        } catch {
          setConnected(false);
        }
      }, 6000);
    };

    try {
      source = new EventSource('/api/realtime');
      source.onopen = () => {
        setConnected(true);
        setMode('sse');
      };
      source.onmessage = (message) => {
        try {
          dispatch(JSON.parse(message.data) as RealtimeEvent);
        } catch {
          /* ignore malformed frame */
        }
      };
      source.onerror = () => {
        if (stopped) return;
        sseFailed = true;
        setConnected(false);
        source?.close();
        startPolling();
      };
    } catch {
      startPolling();
    }

    return () => {
      stopped = true;
      source?.close();
      if (pollTimer !== null) window.clearInterval(pollTimer);
      setConnected(false);
    };
  }, [options.enabled]);

  return { connected, mode };
}

/** Convenience wrapper: run `callback` whenever a realtime event arrives. */
export function useLiveRefresh(callback: (event: RealtimeEvent) => void, enabled = true) {
  return useRealtime(callback, { enabled });
}

export function useClickOutside<T extends HTMLElement>(onOutside: () => void) {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    const handler = (event: MouseEvent | TouchEvent) => {
      const element = ref.current;
      if (element && event.target instanceof Node && !element.contains(event.target)) onOutside();
    };
    document.addEventListener('mousedown', handler);
    document.addEventListener('touchstart', handler);
    return () => {
      document.removeEventListener('mousedown', handler);
      document.removeEventListener('touchstart', handler);
    };
  }, [onOutside]);
  return ref;
}
