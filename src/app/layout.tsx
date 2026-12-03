import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import './globals.css';
import { ToastProvider } from '@/components/toast';
import { I18nProvider } from '@/components/i18n-provider';
import { ServiceWorkerRegister } from '@/components/service-worker-register';
import { LOCALE_COOKIE, normalizeLocale } from '@/i18n/config';

const APP_NAME = process.env.APP_NAME || 'Global Vertical';

export const metadata: Metadata = {
  title: {
    default: `${APP_NAME} · 客户询盘与订单跟踪`,
    template: `%s · ${APP_NAME}`
  },
  description: '替代共享表格的客户询盘、采购订单与物流跟踪协作平台：双板块互通、版本快照、审计日志、PDF 导出与跟进提醒。',
  applicationName: APP_NAME,
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [{ url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
    apple: [{ url: '/icons/icon-192.png' }]
  },
  appleWebApp: {
    capable: true,
    title: APP_NAME,
    statusBarStyle: 'default'
  },
  formatDetection: { telephone: false }
};

export const viewport: Viewport = {
  themeColor: '#122A44',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = normalizeLocale(cookies().get(LOCALE_COOKIE)?.value);

  return (
    <html lang={locale === 'en' ? 'en' : 'zh-CN'} data-locale={locale} suppressHydrationWarning>
      <body>
        <I18nProvider initialLocale={locale}>
          <ToastProvider>{children}</ToastProvider>
        </I18nProvider>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
