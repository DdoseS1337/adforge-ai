'use client';

import { Sparkles } from 'lucide-react';
import Link from 'next/link';
import { startJobAction } from '@/app/actions';
import { plural } from '@/domain/time';
import { Button } from '@/ui/controls';
import { useJob } from '@/ui/pulse';
import { useAction } from '@/ui/use-action';

/** Смуга над дошкою: скільки реклами чекає на розбір і як він просувається. */
export function AnalyzeStrip({
  workspace,
  unread,
  ours,
}: {
  workspace: string;
  unread: number;
  /** Скільки з них узято з нашого кабінету: на дошці їх одразу не видно. */
  ours: number;
}) {
  const job = useJob();
  const { run, busy } = useAction();
  const running = job?.status === 'running' && job.task === 'analyze';
  const failed = job?.status === 'failed' && job.task === 'analyze' ? job.message : null;
  if (!running && unread === 0) return null;

  const total = job?.total ?? 0;
  const onlyOurs = ours === unread;
  return (
    <section
      aria-label="Розбір реклами"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-line bg-surface px-4 py-2.5"
    >
      {running ? (
        <>
          <p className="font-medium">
            Claude розбирає рекламу: {job.done} із {total}
          </p>
          <span className="h-1.5 min-w-32 flex-1 overflow-hidden rounded-full bg-line">
            <span
              className="block h-full rounded-full bg-accent transition-[width] duration-500"
              style={{ width: `${total ? Math.max(4, (job.done / total) * 100) : 4}%` }}
            />
          </span>
          <p className="text-sm text-muted">Можна працювати далі, мітки зʼявлятимуться самі.</p>
        </>
      ) : (
        <>
          <p className="min-w-60 flex-1">
            <span className="font-medium">
              {unread} {plural(unread, 'реклама', 'реклами', 'реклам')}{' '}
              {onlyOurs && 'з нашого кабінету '}
              {plural(unread, 'чекає', 'чекають', 'чекають')} на розбір
              {ours > 0 && !onlyOurs && `, з нашого кабінету: ${ours}`}.
            </span>{' '}
            <span className="text-muted">
              {failed ??
                `Claude поставить мітки${onlyOurs ? '' : ', а бренд і дату візьме зі знімка'}.`}
            </span>
          </p>
          <span className="flex items-center gap-1.5">
            {failed && (
              <Link
                href={`/${workspace}/claude`}
                className="px-2 text-sm font-medium text-accent hover:underline"
              >
                Як підключити
              </Link>
            )}
            <Button
              tone="primary"
              disabled={busy || job?.status === 'running'}
              onClick={() => run(() => startJobAction(workspace, 'analyze'))}
            >
              <Sparkles aria-hidden />
              Розібрати через Claude
            </Button>
          </span>
        </>
      )}
    </section>
  );
}
