'use client';

import clsx from 'clsx';
import { RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { startJobAction } from '@/app/actions';
import { Button } from '@/ui/controls';
import { useJob } from '@/ui/pulse';
import { useAction } from '@/ui/use-action';

/** Заголовок сторінки з кнопкою, яка перечитує кабінет і замовлення. */
export function SyncHeader({
  workspace,
  demo,
  note,
  children,
}: {
  workspace: string;
  demo: boolean;
  note: string;
  children: ReactNode;
}) {
  const job = useJob();
  const { run, busy } = useAction();
  const mine = job?.task === 'sync' ? job : null;
  const running = mine?.status === 'running';

  return (
    <header>
      <div className="flex flex-wrap items-start gap-2 [&>button]:-mt-0.75">
        <h1 className="mr-auto text-xl font-semibold tracking-tight">Креативи</h1>
        {children}
        {!demo && (
          <Button
            tone="primary"
            disabled={busy || job?.status === 'running'}
            onClick={() => run(() => startJobAction(workspace, 'sync'))}
          >
            <RefreshCw aria-hidden className={clsx(running && 'animate-spin')} />
            {running ? 'Читаю…' : 'Оновити'}
          </Button>
        )}
      </div>
      <p aria-live="polite" className="mt-1 max-w-2xl text-muted">
        {demo
          ? 'Кабінет і цифри тут вигадані: так виглядатиме сторінка з твоєю рекламою.'
          : running
            ? `${mine.message ?? 'Починаю'}${mine.total ? `: ${mine.done} із ${mine.total}` : ''}. Це хвилина-дві, можна працювати далі.`
            : (mine?.message ?? note)}
      </p>
    </header>
  );
}
