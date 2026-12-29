'use client';

import { Search } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { linkAccountAction, listMetaAccountsAction } from '@/app/actions';
import type { MetaAccount } from '@/domain/meta-account';
import { Button } from '@/ui/controls';
import { useAction } from '@/ui/use-action';

/** Вибір кабінету. Читаємо лише той, який людина підключила сама. */
export function Connect({ workspace, linked }: { workspace: string; linked: string[] }) {
  const [accounts, setAccounts] = useState<MetaAccount[] | null>(null);
  const { run, busy } = useAction();
  const free = accounts?.filter(({ id }) => !linked.includes(id));

  return (
    <div className="mt-1 text-muted">
      {linked.length === 0 && (
        <>
          <p>
            Тут видно, яка з твоїх картинок приносить покупки, а яка лише витрачає гроші. Витрати й
            картинки AdForge візьме з рекламного кабінету Meta.
          </p>
          <p className="mt-2">
            Він лише читає: запустити чи змінити рекламу звідси не можна. Дані лежатимуть на цьому
            компʼютері, але проходитимуть через твій Claude.{' '}
            <Link
              href={`/${workspace}/claude`}
              className="font-medium text-accent whitespace-nowrap hover:underline"
            >
              Як підключити Meta
            </Link>
          </p>
        </>
      )}
      {free ? (
        free.length > 0 ? (
          <ul className="mt-4 divide-y divide-line rounded-lg border border-line bg-surface">
            {free.map((account) => (
              <li
                key={account.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
              >
                <span className="min-w-48 flex-1">
                  <span className="font-medium text-ink">{account.name}</span>
                  <span className="block text-sm">
                    {[account.owner, account.currency, `№ ${account.id}`]
                      .filter(Boolean)
                      .join(', ')}
                  </span>
                  {account.closed && <span className="block text-sm">{account.closed}</span>}
                </span>
                <Button
                  disabled={busy || account.closed !== null}
                  aria-label={`Підключити ${account.name}`}
                  onClick={() =>
                    run(() =>
                      linkAccountAction(workspace, {
                        id: account.id,
                        name: account.name,
                        currency: account.currency,
                      }),
                    )
                  }
                >
                  Підключити
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3">Інших кабінетів Meta тобі не показує.</p>
        )
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button
            tone={linked.length === 0 ? 'primary' : 'plain'}
            disabled={busy}
            onClick={() => run(() => listMetaAccountsAction(workspace), setAccounts)}
          >
            <Search aria-hidden />
            {busy ? 'Питаю Meta…' : 'Показати мої кабінети'}
          </Button>
          {busy && <span role="status">Відповідь буде за пів хвилини.</span>}
        </div>
      )}
    </div>
  );
}
