import Link from 'next/link';
import { type ReactNode, Suspense } from 'react';
import type { Budget } from '@/server/budget';
import type { Engine } from '@/server/comfy';
import type { Workspace } from '@/server/schema';
import { picturesUrl, studioUrl } from '@/ui/urls';
import { BudgetLine } from './budget-line';
import { EngineNote } from './engine';

const TABS = {
  scripts: { label: 'Сценарії', url: studioUrl },
  pictures: { label: 'Окремі картинки', url: picturesUrl },
};

/** Назва розділу, дві його частини, а коли ComfyUI підключено, то й хто малює та за скільки. */
export function StudioHeader({
  workspace,
  tab,
  product,
  engine,
  budget,
  children,
}: {
  workspace: Workspace;
  tab: keyof typeof TABS;
  /** Товар, який обрано: він лишається й на сусідній вкладці. */
  product: string | null;
  engine: Engine | null;
  budget: Budget;
  /** Що робить ця частина. */
  children: ReactNode;
}) {
  const { slug, isDemo } = workspace;
  return (
    <header>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <h1 className="text-xl font-semibold tracking-tight">Студія</h1>
        <nav aria-label="Частини студії" className="-ml-2.5 flex gap-1 @md:ml-0">
          {Object.entries(TABS).map(([key, { label, url }]) => (
            <Link
              key={key}
              href={url(slug, { product })}
              aria-current={key === tab ? 'page' : undefined}
              className="rounded-md px-2.5 py-1 text-sm font-medium text-muted hover:bg-ink/5 aria-[current]:bg-surface aria-[current]:text-ink"
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
      <p className="mt-1.5 max-w-2xl text-muted">
        {children}
        {isDemo && ' Товари тут вигадані.'}
      </p>
      {engine && (
        <>
          <Suspense fallback={<p className="mt-1 text-muted">Питаю ComfyUI…</p>}>
            <EngineNote engine={engine} />
          </Suspense>
          <BudgetLine workspace={slug} budget={budget} rented={engine.place === 'own'} />
        </>
      )}
    </header>
  );
}
