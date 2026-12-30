'use client';

import { Plus, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { createIdeaAction, startJobAction } from '@/app/actions';
import { Button } from '@/ui/controls';
import { useJob } from '@/ui/pulse';
import { ideaUrl } from '@/ui/urls';
import { useAction } from '@/ui/use-action';

export function IdeasHeader({ workspace, canSuggest }: { workspace: string; canSuggest: boolean }) {
  const router = useRouter();
  const job = useJob();
  const { run, busy } = useAction();
  const mine = job?.task === 'ideas' ? job : null;
  const running = job?.status === 'running';

  return (
    <header className="@container">
      {/* Кнопки вищі за заголовок: підіймаємо їх, щоб він стояв там само, де на інших сторінках. */}
      <div className="flex flex-wrap items-start gap-x-2 gap-y-2.75 [&>button]:-mt-0.75">
        <h1 className="mr-auto text-xl font-semibold tracking-tight">Ідеї</h1>
        <Button
          disabled={busy}
          onClick={() =>
            run(
              () => createIdeaAction(workspace, { title: 'Нова ідея' }, []),
              (no) => router.push(ideaUrl(workspace, no)),
            )
          }
        >
          <Plus aria-hidden />
          Нова ідея
        </Button>
        <Button
          tone="primary"
          disabled={busy || running || !canSuggest}
          title={canSuggest ? undefined : 'Спершу розбери кілька реклам на дошці'}
          onClick={() => run(() => startJobAction(workspace, 'ideas'))}
        >
          <Sparkles aria-hidden />
          {mine?.status === 'running' ? 'Claude думає…' : 'Запропонувати через Claude'}
        </Button>
      </div>
      <p aria-live="polite" className="mt-2 max-w-2xl text-muted @lg:mt-px">
        {mine?.message ??
          'Беремо прийом, а не чужу картинку. Кожна ідея має показати, на що вона спирається.'}
      </p>
    </header>
  );
}
