'use client';

import clsx from 'clsx';
import { useState } from 'react';
import { type Measure, wordsOf } from '@/domain/results';

type Column = {
  label: string;
  spend: number;
  /** Замовлення або покупки, дивлячись чим міряємо. */
  sold: number;
  spendLabel: string;
  soldCount: string;
  soldLabel: string;
  costLabel: string | null;
};

/** Скільки стовпчиків ще мають помітно заокруглений верх. */
const WIDE = 20;

/**
 * Витрати й продажі одне під одним на спільній осі часу. Дві шкали на одному графіку показали б
 * звʼязок, якого немає, тому це два графіки. Числа видно під курсором, стрілками або в таблиці.
 */
export function DaysChart({
  spans,
  ends,
  by,
}: {
  spans: Column[];
  ends: [string, string];
  by: Measure;
}) {
  const { few, each, none } = wordsOf(by);
  const title = few.charAt(0).toUpperCase() + few.slice(1);
  const [active, setActive] = useState<number | null>(null);
  const chosen = active === null ? null : spans[active];
  const highest = (name: 'spend' | 'sold') =>
    spans.reduce((best, span) => (span[name] > best[name] ? span : best));
  const [dearest, busiest] = [highest('spend'), highest('sold')];
  const last = spans.length - 1;
  const step = (offset: number) =>
    setActive((now) => (now === null ? last : Math.min(last, Math.max(0, now + offset))));

  return (
    <div>
      {/* biome-ignore lint/a11y/useSemanticElements: це графік, а не набір полів */}
      <div
        role="group"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: стрілками гортають стовпчики
        tabIndex={0}
        aria-label={`Витрати й ${few} в часі. Стрілки перемикають стовпчики, ті самі цифри є в таблиці.`}
        onPointerLeave={() => setActive(null)}
        onBlur={() => setActive(null)}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          // Без цього та сама стрілка перегорнула б креатив.
          event.stopPropagation();
          event.preventDefault();
          step(event.key === 'ArrowLeft' ? -1 : 1);
        }}
        className="relative rounded-[3px]"
      >
        <Plot
          title="Витрати"
          value={chosen?.spendLabel ?? `найбільше ${dearest.spendLabel}`}
          bars={spans.map(({ label, spend }) => ({ label, share: spend / dearest.spend || 0 }))}
          active={active}
          height="h-24"
        />
        <Plot
          title={title}
          value={chosen?.soldCount ?? (busiest.sold > 0 ? `найбільше ${busiest.soldCount}` : none)}
          bars={spans.map(({ label, sold }) => ({ label, share: sold / busiest.sold || 0 }))}
          active={active}
          height="h-12"
        />
        <p className="mt-1.5 flex justify-between text-xs text-muted">
          {chosen ? (
            <>
              <span className="text-ink">{chosen.label}</span>
              {chosen.costLabel && (
                <span>
                  {chosen.costLabel} за {each}
                </span>
              )}
            </>
          ) : (
            <>
              <span>{ends[0]}</span>
              <span>{ends[1]}</span>
            </>
          )}
        </p>
        <p role="status" className="sr-only">
          {chosen && `${chosen.label}: ${chosen.spendLabel}, ${chosen.soldLabel}`}
        </p>
        <span className="absolute inset-0 flex">
          {spans.map(({ label }, index) => (
            <span key={label} onPointerEnter={() => setActive(index)} className="flex-1" />
          ))}
        </span>
      </div>
      <details className="mt-2 text-xs">
        <summary className="text-muted">Таблицею</summary>
        <table className="mt-1 w-full tabular-nums">
          <thead>
            <tr className="text-right text-muted">
              <th scope="col" className="py-1 text-left font-normal">
                Коли
              </th>
              <th scope="col" className="py-1 pl-2 font-normal">
                Витрати
              </th>
              <th scope="col" className="py-1 pl-2 font-normal">
                {title}
              </th>
            </tr>
          </thead>
          <tbody>
            {spans.toReversed().map((span) => (
              <tr key={span.label} className="border-t border-line text-right">
                <th scope="row" className="py-1 text-left font-normal">
                  {span.label}
                </th>
                <td className="py-1 pl-2">{span.spendLabel}</td>
                <td className="py-1 pl-2">{span.soldCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

function Plot({
  title,
  value,
  bars,
  active,
  height,
}: {
  title: string;
  value: string;
  bars: { label: string; share: number }[];
  active: number | null;
  height: string;
}) {
  return (
    <div className="mt-3 first:mt-0">
      <p className="flex justify-between text-xs">
        <span className="text-muted">{title}</span>
        <span className="tabular-nums">{value}</span>
      </p>
      <div className={clsx('mt-1 flex items-end border-b border-line-strong', height)}>
        {bars.map(({ label, share }, index) => (
          <span key={label} className="flex h-full min-w-0 flex-1 items-end px-px">
            <span
              className={clsx(
                'mx-auto w-full max-w-6 bg-accent transition-opacity',
                bars.length > WIDE ? 'rounded-t-xs' : 'rounded-t',
                active !== null && active !== index && 'opacity-40',
              )}
              style={{ height: share > 0 ? `max(2px, ${share * 100}%)` : 0 }}
            />
          </span>
        ))}
      </div>
    </div>
  );
}
