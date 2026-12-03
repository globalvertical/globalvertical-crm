'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Icon } from './ui/icon';

export type ToastTone = 'success' | 'error' | 'info' | 'warning';

interface ToastItem {
  id: number;
  title: string;
  description?: string;
  tone: ToastTone;
}

interface ToastContextValue {
  push: (toast: { title: string; description?: string; tone?: ToastTone }) => void;
  success: (title: string, description?: string) => void;
  error: (title: string, description?: string) => void;
  info: (title: string, description?: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TONE_STYLES: Record<ToastTone, { box: string; icon: 'check' | 'alert' | 'clock' | 'bell'; iconColor: string }> = {
  success: { box: 'border-emerald-200 bg-white', icon: 'check', iconColor: 'text-emerald-600' },
  error: { box: 'border-red-200 bg-white', icon: 'alert', iconColor: 'text-red-600' },
  info: { box: 'border-navy-200 bg-white', icon: 'bell', iconColor: 'text-navy-600' },
  warning: { box: 'border-amber-200 bg-white', icon: 'clock', iconColor: 'text-amber-600' }
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const push = useCallback((toast: { title: string; description?: string; tone?: ToastTone }) => {
    const id = Date.now() + Math.random();
    const item: ToastItem = { id, title: toast.title, description: toast.description, tone: toast.tone ?? 'info' };
    setToasts((current) => [...current.slice(-3), item]);
    window.setTimeout(() => {
      setToasts((current) => current.filter((entry) => entry.id !== id));
    }, 4200);
  }, []);

  const value = useMemo<ToastContextValue>(
    () => ({
      push,
      success: (title, description) => push({ title, description, tone: 'success' }),
      error: (title, description) => push({ title, description, tone: 'error' }),
      info: (title, description) => push({ title, description, tone: 'info' })
    }),
    [push]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed right-4 top-4 z-[60] flex w-[min(92vw,360px)] flex-col gap-2">
        {toasts.map((toast) => {
          const style = TONE_STYLES[toast.tone];
          return (
            <div key={toast.id} className={cn('pointer-events-auto flex animate-fade-in items-start gap-2.5 rounded-xl border px-4 py-3 shadow-card', style.box)}>
              <Icon name={style.icon} size={16} className={cn('mt-0.5 shrink-0', style.iconColor)} />
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-navy-900">{toast.title}</p>
                {toast.description ? <p className="mt-0.5 text-[12px] leading-relaxed text-navy-500">{toast.description}</p> : null}
              </div>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    return {
      push: () => undefined,
      success: () => undefined,
      error: () => undefined,
      info: () => undefined
    };
  }
  return context;
}
