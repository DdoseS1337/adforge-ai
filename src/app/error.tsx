'use client';

import { Button } from '@/ui/controls';
import { Mark } from '@/ui/rail';

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-12">
      <title>Помилка · AdForge</title>
      <Mark />
      <h1 className="mt-5 text-xl font-semibold tracking-tight">Сторінка не відкрилася</h1>
      <p className="mt-1.5 text-muted">
        Найчастіше це означає, що не запущено базу. Відкрий Docker Desktop, виконай у папці проєкту{' '}
        <code className="code text-ink">npm run db:up</code> і спробуй ще раз.
      </p>
      <p className="mt-3 text-muted">
        Якщо не допомогло, причину видно в терміналі, де запущено застосунок.
      </p>
      <Button tone="primary" onClick={retry} className="mt-6 self-start">
        Спробувати ще раз
      </Button>
    </main>
  );
}
