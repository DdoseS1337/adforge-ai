'use client';

import { Check, Undo2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { judgeScriptAction } from '@/app/actions';
import type { ScriptCard } from '@/server/scripts';
import { Button } from '@/ui/controls';
import { useAction } from '@/ui/use-action';
import { Evidence } from './evidence';
import { Reject } from './reject';
import { Meta, Strip } from './strip';

/** Сценарій, який ще не обрано: про що він, який матиме вигляд і чому це може спрацювати. */
export function Variant({
  workspace,
  script,
  openHref,
}: {
  workspace: string;
  script: ScriptCard;
  /** Куди перейти, коли його оберуть. */
  openHref: string;
}) {
  const router = useRouter();
  const { run, busy } = useAction();
  const { id, words, problems } = script;

  return (
    <article
      aria-labelledby={`script-${id}`}
      className="rounded-lg border border-line bg-surface px-4 py-4"
    >
      <div className="grid gap-x-8 gap-y-4 @4xl:grid-cols-[20rem_minmax(0,1fr)]">
        <div>
          <h3 id={`script-${id}`} className="text-lg leading-snug font-semibold tracking-tight">
            {words.title}
          </h3>
          <Meta script={script} />
          <p className="mt-2">{words.idea}</p>
          <p className="mt-2 text-sm text-muted">{words.why}</p>
          {problems.length > 0 && (
            <p className="mt-2 text-sm text-danger">
              Опис товару змінився, і сценарій уже не проходить перевірку: {problems.join('; ')}.
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              tone="primary"
              disabled={busy}
              onClick={() =>
                run(
                  () => judgeScriptAction(workspace, id, { verdict: 'chosen', reason: null }),
                  () => router.push(openHref),
                )
              }
            >
              <Check aria-hidden />
              Обрати
            </Button>
            <Reject workspace={workspace} id={id} />
          </div>
        </div>
        <Strip workspace={workspace} script={script} explain />
      </div>
      <Evidence workspace={workspace} script={script} />
    </article>
  );
}

/** Повертає відхилений сценарій до варіантів. */
export function Restore({ workspace, id }: { workspace: string; id: string }) {
  const { run, busy } = useAction();
  return (
    <Button
      tone="quiet"
      compact
      disabled={busy}
      onClick={() => run(() => judgeScriptAction(workspace, id, { verdict: null, reason: null }))}
    >
      <Undo2 aria-hidden />
      Повернути
    </Button>
  );
}
