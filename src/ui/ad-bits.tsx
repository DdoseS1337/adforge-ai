import clsx from 'clsx';
import type { AdCard } from '@/domain/ad';
import { adCode } from '@/domain/codes';
import { LONG_RUN_DAYS } from '@/domain/time';
import { mediaUrl } from './urls';

/** Номер кадру. Обрана реклама обведена маркером. */
export function AdCode({ no, starred = false }: { no: number; starred?: boolean }) {
  return (
    <span className="code shrink-0">
      <span className={clsx(starred && 'marker')}>{adCode(no)}</span>
      {starred && <span className="sr-only">, обрана</span>}
    </span>
  );
}

/** Скільки однакових оголошень крутиться одночасно: на що рекламодавець робить ставку. */
export function Copies({ ad }: { ad: Pick<AdCard, 'copies'> }) {
  const count = ad.copies?.length ?? 0;
  if (count < 2) return null;
  return (
    <span className="code shrink-0 text-muted" title="Стільки однакових оголошень запущено разом">
      <span aria-hidden>×{count}</span>
      <span className="sr-only">однакових оголошень: {count}</span>
    </span>
  );
}

const SCALE_DAYS = 90;

/** Скільки днів крутиться: шкала до 90 днів, риска на 30. */
export function RunBar({ days, ended }: { days: number | null; ended: boolean }) {
  if (days === null) {
    return <span className="block text-xs text-muted">Початок невідомий</span>;
  }
  const long = days >= LONG_RUN_DAYS;
  return (
    <span className="flex items-center gap-2">
      <span aria-hidden className="relative h-1 min-w-0 flex-1 rounded-full bg-line">
        <span
          className={clsx(
            'absolute inset-y-0 left-0 rounded-full',
            long ? 'bg-accent' : 'bg-line-strong',
          )}
          style={{ width: `${Math.max(3, Math.min(100, (days / SCALE_DAYS) * 100))}%` }}
        />
        <span
          className="absolute -inset-y-0.5 w-0.5 bg-canvas"
          style={{ left: `${(LONG_RUN_DAYS / SCALE_DAYS) * 100}%` }}
        />
      </span>
      <span className={clsx('code tabular-nums', long ? 'text-ink' : 'text-muted')}>
        {days} дн.{ended && ' ✕'}
        {ended && <span className="sr-only">, більше не крутиться</span>}
      </span>
    </span>
  );
}

export function Thumb({
  workspace,
  cover,
  label,
  className,
}: {
  workspace: string;
  cover: { id: string } | null;
  /** Що написати, поки картинки немає. */
  label?: string;
  className?: string;
}) {
  return (
    <span
      className={clsx(
        'block shrink-0 overflow-hidden rounded-[3px] bg-raised ring-1 ring-line',
        className,
      )}
    >
      {cover ? (
        <img
          src={mediaUrl(workspace, cover.id)}
          alt=""
          loading="lazy"
          className="size-full object-cover object-top"
        />
      ) : (
        <span className="block p-1 text-[0.625rem] leading-tight wrap-break-word text-muted">
          {label}
        </span>
      )}
    </span>
  );
}
