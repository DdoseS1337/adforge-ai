'use client';

import { TriangleAlert } from 'lucide-react';
import { setStudioLimitAction } from '@/app/actions';
import { costLabel, leftLabel } from '@/domain/studio';
import type { Budget } from '@/server/budget';
import { EditableLine } from '@/ui/editable';
import { useAction } from '@/ui/use-action';

/** Скільки витрачено й скільки дозволено. Ліміт міняється тут-таки. */
export function BudgetLine({
  workspace,
  budget,
  rented,
}: {
  workspace: string;
  budget: Budget;
  /** Сервер свій або орендований: за нього платять і тоді, коли він нічого не малює. */
  rented: boolean;
}) {
  const { run } = useAction();
  const { usdPerHour, spent, reserved, limit } = budget;
  if (usdPerHour === null) {
    return (
      <p className="mt-1 max-w-2xl text-muted">
        Щоб бачити витрати й тримати ліміт, впиши у файл <span className="code">.env</span> ціну
        години: <span className="code">COMFY_USD_PER_HOUR</span>.
      </p>
    );
  }
  return (
    <div className="mt-1 flex max-w-3xl flex-wrap items-center gap-x-1.5 text-muted">
      <span>
        За 30 днів витрачено {costLabel(spent)}
        {reserved > 0 && ` і ще ≈${costLabel(reserved)} піде на замовлене`}.
      </span>
      <label className="flex items-center gap-1.5">
        Ліміт
        <EditableLine
          value={limit === null ? '' : String(limit / 1_000_000).replace('.', ',')}
          onSave={(text) => run(() => setStudioLimitAction(workspace, text))}
          placeholder="немає"
          inputMode="decimal"
          autoComplete="off"
          className="h-7! w-18! px-2! text-ink"
        />
        $.
      </label>
      <Left budget={budget} />
      {rented && <span>Час, коли сервер увімкнений без роботи, сюди не входить.</span>}
    </div>
  );
}

/** Нагадуємо, коли пішла половина ліміту, і попереджаємо, коли лишилася пʼята частина. */
function Left({ budget: { limit, left } }: { budget: Budget }) {
  if (limit === null || left === null || left > limit * 0.5) return null;
  if (left > limit * 0.2) {
    return <span className="text-ink">Лишилося менше половини: {leftLabel(left)}.</span>;
  }
  return (
    <span className="flex items-center gap-1 text-danger">
      <TriangleAlert aria-hidden className="size-4 shrink-0" />
      {left > 0
        ? `Лишилося лише ${leftLabel(left)}.`
        : 'Вичерпано. Збільш його, щоб малювати далі.'}
    </span>
  );
}
