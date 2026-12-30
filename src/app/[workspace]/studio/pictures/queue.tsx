'use client';

import { CircleStop, LoaderCircle, RotateCw, TriangleAlert, X } from 'lucide-react';
import { dropBrokenAction, retryShotsAction, stopShotsAction } from '@/app/actions';
import { plural } from '@/domain/time';
import { Button } from '@/ui/controls';
import { useAction } from '@/ui/use-action';

const filesLabel = (count: number) => `${count} ${plural(count, 'файл', 'файли', 'файлів')}`;

/** Скільки ще малювати і кнопка, яка все це спиняє. */
export function Progress({
  workspace,
  count,
  estimate,
}: {
  workspace: string;
  /** Скільки файлів малюється. 0: лише вирізається тло. */
  count: number;
  estimate: string;
}) {
  const { run, busy } = useAction();
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-line bg-surface py-2 pr-2 pl-4">
      <LoaderCircle aria-hidden className="size-4 shrink-0 animate-spin text-accent" />
      <p role="status" className="mr-auto">
        {count > 0 ? `Малюю ${filesLabel(count)}.` : 'Вирізаю тло товару.'}{' '}
        <span className="text-muted">Лишилося ≈{estimate}. Сторінку можна закрити.</span>
      </p>
      <Button compact disabled={busy} onClick={() => run(() => stopShotsAction(workspace))}>
        <CircleStop aria-hidden />
        Зупинити
      </Button>
    </div>
  );
}

/** Те, що не вийшло. Однакові причини збираємо разом: коли сервер вимкнено, вона одна на всіх. */
export function Broken({
  workspace,
  error,
  ids,
  canRetry,
}: {
  workspace: string;
  error: string;
  ids: string[];
  canRetry: boolean;
}) {
  const { run, busy } = useAction();
  return (
    <div className="mt-3 flex flex-wrap items-start gap-x-3 gap-y-2 rounded-lg border border-line bg-surface py-2 pr-2 pl-4">
      <TriangleAlert aria-hidden className="mt-1.5 size-4 shrink-0 text-danger" />
      <p className="mt-0.75 mr-auto min-w-52 flex-1">
        Не вийшло: {filesLabel(ids.length)}. <span className="text-muted">{error}</span>
      </p>
      <span className="flex gap-1">
        {canRetry && (
          <Button
            compact
            disabled={busy}
            onClick={() => run(() => retryShotsAction(workspace, ids))}
          >
            <RotateCw aria-hidden />
            Спробувати ще раз
          </Button>
        )}
        <Button
          tone="quiet"
          compact
          disabled={busy}
          onClick={() => run(() => dropBrokenAction(workspace, ids))}
        >
          <X aria-hidden />
          Прибрати
        </Button>
      </span>
    </div>
  );
}
