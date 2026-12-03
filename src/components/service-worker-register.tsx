'use client';

import { useEffect } from 'react';

/**
 * Registers the PWA service worker (offline shell + Web Push). Rendered once in
 * the root layout; intentionally invisible — status lives in Settings.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    const register = async () => {
      try {
        await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      } catch (error) {
        console.warn('[pwa] service worker 注册失败：', (error as Error).message);
      }
    };
    void register();
  }, []);

  return null;
}
