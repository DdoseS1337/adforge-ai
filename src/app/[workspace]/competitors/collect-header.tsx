'use client';

import clsx from 'clsx';
import { RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { startJobAction } from '@/app/actions';
import { Button } from '@/ui/controls';
import { useJob } from '@/ui/pulse';
import { useAction } from '@/ui/use-action';

/** Заголовок сторінки з кнопкою, яка питає в Meta, що зараз крутиться. */
export function CollectHeader({
  workspace,
  brands,
  withPage,
}: {
  workspace: string;
  brands: number;
  withPage: number;
}) {
  const job = useJob();
  const { run, busy } = useAction();
  const mine = job?.task === 'collect' ? job : null;
  const running = mine?.status === 'running';

  return (
    <header>
      <div className="flex flex-wrap items-start gap-2 [&>button]:-mt-0.75">
        <h1 className="mr-auto text-xl font-semibold tracking-tight">Конкуренти</h1>
        <Button
          tone="primary"
          disabled={busy || job?.status === 'running' || withPage === 0}
          title={withPage === 0 ? 'Спершу вкажи сторінку Meta хоча б одному бренду' : undefined}
          onClick={() => run(() => startJobAction(workspace, 'collect'))}
        >
          <RefreshCw aria-hidden className={clsx(running && 'animate-spin')} />
          {running ? 'Питаю Meta…' : 'Знайти нове'}
        </Button>
      </div>
      <div aria-live="polite" className="mt-1 max-w-2xl text-muted">
        {running ? (
          <p>
            Перевірено {mine.done} із {mine.total}. Перші відповіді будуть за пів хвилини, можна
            працювати далі.
          </p>
        ) : mine?.message ? (
          <p>
            <span className="text-ink">{mine.message}</span>{' '}
            {mine.status === 'done' && (
              <Link
                href={`/${workspace}`}
                className="font-medium text-accent whitespace-nowrap hover:underline"
              >
                Відкрити дошку
              </Link>
            )}
          </p>
        ) : (
          <p>
            «Знайти нове» питає в Meta, що крутиться зараз: нове додає на дошку, зникле позначає.
            Картинок Meta не віддає, тож цікаве доповни знімком.
          </p>
        )}
        {brands > withPage && (
          <p className="mt-1 text-sm">
            Сторінку Meta вказано в {withPage} із {brands}. Інші бренди «Знайти нове» пропускає.
          </p>
        )}
      </div>
    </header>
  );
}
