'use client';

import { setOwnTargetAction, setTargetAction } from '@/app/actions';
import { type Measure, wordsOf } from '@/domain/results';
import { Button, Form, Input } from '@/ui/controls';
import { EditableLine } from '@/ui/editable';
import { useAction } from '@/ui/use-action';

/** Без цілі висновків немає: лише людина знає, скільки готова платити за продаж. */
export function AskTarget({
  workspace,
  account,
  currency,
  usual,
  by,
}: {
  workspace: string;
  account: string;
  currency: string;
  usual: string | null;
  by: Measure;
}) {
  const { run, busy } = useAction();
  const { one, single } = wordsOf(by);
  return (
    <Form
      onData={(form) =>
        run(() => setTargetAction(workspace, account, String(form.get('target') ?? '')))
      }
      className="mt-5 flex flex-wrap items-end gap-x-3 gap-y-2 rounded-lg border border-accent bg-accent-soft px-4 py-3"
    >
      <label htmlFor="target" className="min-w-60 flex-1">
        <span className="block font-medium">Скільки готові платити за {single}?</span>
        <span className="block text-sm text-muted">
          Тоді тут буде видно, що працює, а що варто зупинити.
          {usual && ` Зараз ${one} коштує в середньому ${usual}.`}
          {by === 'orders' && ' Скасовані сюди не входять.'}
        </span>
      </label>
      <span className="flex items-center gap-2">
        <Input
          id="target"
          name="target"
          inputMode="decimal"
          autoComplete="off"
          required
          className="w-24!"
        />
        <span className="text-sm">{currency}</span>
        <Button type="submit" tone="primary" disabled={busy}>
          Зберегти
        </Button>
      </span>
    </Form>
  );
}

const shown = (value: number | null) => (value === null ? '' : String(value).replace('.', ','));

export function Target({
  workspace,
  account,
  value,
  currency,
  by,
}: {
  workspace: string;
  account: string;
  value: number;
  currency: string;
  by: Measure;
}) {
  const { run } = useAction();
  const { each } = wordsOf(by);
  return (
    <div>
      <dt className="text-sm text-muted">Ціль за {each}</dt>
      <dd className="flex items-center gap-2 text-sm">
        <EditableLine
          value={shown(value)}
          onSave={(text) => run(() => setTargetAction(workspace, account, text))}
          inputMode="decimal"
          autoComplete="off"
          aria-label={`Скільки готові платити за ${each}`}
          className="-ml-2 h-7! w-20! px-2! text-base! font-semibold"
        />
        {currency}
      </dd>
    </div>
  );
}

/** Дорогий товар може окупатися й за дорожчого продажу, тож у файла буває своя ціль. */
export function OwnTarget({
  workspace,
  no,
  value,
  usual,
  currency,
  by,
}: {
  workspace: string;
  no: number;
  value: number | null;
  usual: number | null;
  currency: string;
  by: Measure;
}) {
  const { run } = useAction();
  return (
    <span className="flex items-center gap-2">
      <EditableLine
        value={shown(value)}
        onSave={(text) => run(() => setOwnTargetAction(workspace, no, text))}
        placeholder={usual === null ? undefined : shown(usual)}
        inputMode="decimal"
        autoComplete="off"
        aria-label="Своя ціль для цього креативу"
        className="h-7! w-20! px-2!"
      />
      {currency} за {wordsOf(by).each}
    </span>
  );
}
