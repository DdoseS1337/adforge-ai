'use client';

import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { writeScriptsAction } from '@/app/actions';
import { SCRIPTS_AT_ONCE } from '@/domain/script';
import { Button } from '@/ui/controls';
import { useJob } from '@/ui/pulse';
import { useAction } from '@/ui/use-action';

/** Доручає Claude нові сценарії й показує, що він зараз робить. */
export function WriteScripts({
  workspace,
  productId,
  first,
  ready,
}: {
  workspace: string;
  productId: string;
  /** Сценаріїв ще не було. */
  first: boolean;
  /** Чи є з чого писати: ціна й опис товару. */
  ready: boolean;
}) {
  const job = useJob();
  const { run, busy } = useAction();
  const [phone, setPhone] = useState(true);
  const mine = job?.scripts?.product === productId ? job : null;
  const running = job?.status === 'running';
  const note = !ready
    ? 'Спершу впиши ціну й опис товару: лише звідти Claude бере слова.'
    : first
      ? 'Claude подивиться, що продає в нас і що довго крутять конкуренти. Перший сценарій буде за хвилину-дві.'
      : null;
  const progress =
    mine?.status === 'running' && mine.done > 0
      ? `Готово ${mine.done} із ${mine.total}. Claude пише далі.`
      : mine?.message;

  return (
    <div className="max-w-md">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button
          tone={first ? 'primary' : 'plain'}
          disabled={busy || running || !ready}
          title={running && !mine ? 'Claude зараз зайнятий іншим' : undefined}
          onClick={() => run(() => writeScriptsAction(workspace, { product: productId, phone }))}
        >
          <Sparkles aria-hidden />
          {mine?.status === 'running'
            ? 'Claude пише…'
            : `Написати ${first ? '' : 'ще '}${SCRIPTS_AT_ONCE} сценарії`}
        </Button>
        <label
          className="flex items-center gap-2 text-sm"
          title="Усі кадри намалюють застосунок і ComfyUI"
        >
          <input
            type="checkbox"
            checked={!phone}
            disabled={running || !ready}
            onChange={(event) => setPhone(!event.target.checked)}
            className="accent-(--accent)"
          />
          Без зйомки телефоном
        </label>
      </div>
      <p aria-live="polite" className="mt-1.5 text-sm text-muted">
        {progress ?? note}
      </p>
    </div>
  );
}
