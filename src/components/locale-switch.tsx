'use client';

import { useI18n } from './i18n-provider';
import { cn } from '@/lib/utils';

/**
 * Segmented Chinese / English switch. The active language is remembered in a
 * cookie so server components (and the PDF exporter) pick the same locale.
 */
export function LocaleSwitch({ compact = false, className }: { compact?: boolean; className?: string }) {
  const { locale, setLocale } = useI18n();

  return (
    <div
      role="group"
      aria-label="Language / 语言"
      className={cn('inline-flex items-center rounded-lg border border-stone-200 bg-white p-0.5', className)}
    >
      <button
        type="button"
        onClick={() => setLocale('zh')}
        aria-pressed={locale === 'zh'}
        className={cn(
          'rounded-md font-medium transition',
          compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-1 text-[11px]',
          locale === 'zh' ? 'bg-copper-700 text-white' : 'text-navy-500 hover:bg-stone-100'
        )}
      >
        中文
      </button>
      <button
        type="button"
        onClick={() => setLocale('en')}
        aria-pressed={locale === 'en'}
        className={cn(
          'rounded-md font-medium transition',
          compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-1 text-[11px]',
          locale === 'en' ? 'bg-copper-700 text-white' : 'text-navy-500 hover:bg-stone-100'
        )}
      >
        EN
      </button>
    </div>
  );
}
