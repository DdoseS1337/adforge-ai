'use client';

import { Plus } from 'lucide-react';
import { adoptAdvertisersAction } from '@/app/actions';
import { Button } from '@/ui/controls';
import { useAction } from '@/ui/use-action';

/** Рекламодавці зі збережених знімків, яких ще немає серед брендів. */
export function NewFaces({
  workspace,
  advertisers,
}: {
  workspace: string;
  advertisers: { name: string; ads: number }[];
}) {
  const { run, busy } = useAction();
  const adopt = (names: string[]) => run(() => adoptAdvertisersAction(workspace, names));

  return (
    <section className="mt-8">
      <h2 className="text-sm font-semibold">Є на дошці, але не в списку</h2>
      <p className="mt-0.5 text-sm text-muted">
        Їхні назви Claude прочитав на знімках. Без бренду реклама не потрапляє в порівняння.
      </p>
      <ul className="mt-2.5 flex flex-wrap gap-1.5">
        {advertisers.map(({ name, ads }) => (
          <li key={name}>
            <Button disabled={busy} onClick={() => adopt([name])}>
              <Plus aria-hidden />
              {name}
              <span className="text-muted">{ads}</span>
            </Button>
          </li>
        ))}
        {advertisers.length > 1 && (
          <li>
            <Button
              tone="primary"
              disabled={busy}
              onClick={() => adopt(advertisers.map(({ name }) => name))}
            >
              Додати всіх
            </Button>
          </li>
        )}
      </ul>
    </section>
  );
}
