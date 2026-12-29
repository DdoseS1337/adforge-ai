import '@fontsource-variable/onest/wght.css';
import '@fontsource-variable/martian-mono/standard.css';
import './globals.css';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ToastProvider } from '@/ui/toast';

export const metadata: Metadata = {
  title: { default: 'AdForge', template: '%s · AdForge' },
  description: 'Дошка реклами конкурентів, її розбір та ідеї для своєї',
};

// Дані змінюються щохвилини й належать простору, тож готових сторінок на сервері не тримаємо.
export const dynamic = 'force-dynamic';

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="uk">
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
