'use client';

import clsx from 'clsx';
import type { ReactNode } from 'react';

/** Плитка з картинкою, одна з кількох. Усередині звичайний перемикач, тож працюють і стрілки. */
export function Tile({
  group,
  label,
  checked,
  onSelect,
  children,
}: {
  group: string;
  label: string;
  checked: boolean;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <label className="group w-22 cursor-pointer">
      <input
        type="radio"
        name={group}
        checked={checked}
        onChange={onSelect}
        className="peer sr-only"
      />
      <span
        className={clsx(
          'relative block overflow-hidden rounded-md transition-shadow peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-accent',
          checked ? 'ring-2 ring-accent' : 'ring-1 ring-line group-hover:ring-ink',
        )}
      >
        {children}
      </span>
      <TileName strong={checked}>{label}</TileName>
    </label>
  );
}

export function TileName({ strong, children }: { strong?: boolean; children: ReactNode }) {
  return (
    <span
      className={clsx(
        'mt-1.5 line-clamp-2 text-xs wrap-break-word',
        strong ? 'font-medium' : 'text-muted',
      )}
    >
      {children}
    </span>
  );
}

/** Остання плитка ряду: додати своє. */
export const addTileClass =
  'grid w-full place-items-center rounded-md border border-dashed border-line-strong text-muted transition-colors hover:border-ink hover:text-ink [&_svg]:size-5';
