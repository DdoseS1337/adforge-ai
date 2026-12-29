'use client';

import { Unplug } from 'lucide-react';
import { linkCrmAction, unlinkCrmAction } from '@/app/actions';
import { ORDER_COLUMNS, QUERY_REQUEST, SAMPLE_QUERY, SINCE } from '@/domain/order-query';
import { Confirm } from '@/ui/confirm';
import { Button, Form, Input, Textarea } from '@/ui/controls';
import { CopyButton } from '@/ui/copy-button';
import { useAction } from '@/ui/use-action';

type Settings = { connector: string; tool: string; query: string };

/** Запит до CRM складає людина або її Claude: як вона влаштована, застосунок не знає. */
export function CrmForm({ workspace, current }: { workspace: string; current: Settings | null }) {
  const { run, busy } = useAction();
  return (
    <Form
      className="mt-3 grid gap-4"
      onData={(form) =>
        run(() =>
          linkCrmAction(workspace, {
            connector: String(form.get('connector')),
            tool: String(form.get('tool')),
            query: String(form.get('query')),
          }),
        )
      }
    >
      {!current && (
        <p>
          Тоді ціна й висновки рахуватимуться за справжніми замовленнями, без скасованих. Потрібен
          конектор твоєї CRM на claude.ai, який виконує запити SQL.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid content-start gap-1.5">
          <span className="font-medium text-ink">Назва конектора</span>
          <Input
            name="connector"
            defaultValue={current?.connector}
            required
            maxLength={80}
            autoComplete="off"
          />
          <span>Точно як на claude.ai у Settings, Connectors.</span>
        </label>
        <label className="grid content-start gap-1.5">
          <span className="font-medium text-ink">Інструмент</span>
          <Input
            name="tool"
            defaultValue={current?.tool ?? 'run_sql'}
            required
            maxLength={64}
            autoComplete="off"
          />
          <span>
            Той, що приймає запит у параметрі <code className="code text-ink">sql</code>.
          </span>
        </label>
      </div>
      <div className="grid gap-1.5">
        <label htmlFor="crm-query" className="font-medium text-ink">
          Запит
        </label>
        <Textarea
          id="crm-query"
          name="query"
          defaultValue={current?.query}
          required
          spellCheck={false}
          className="max-h-96 min-h-28 overflow-auto font-mono text-xs! [font-stretch:75%]"
        />
        <p>
          Не знаєш SQL? Попроси Claude на claude.ai, де ця CRM уже підключена: він подивиться, як
          вона влаштована, і складе запит сам.
        </p>
        <CopyButton compact text={QUERY_REQUEST} className="justify-self-start">
          Скопіювати прохання для Claude
        </CopyButton>
      </div>
      <details>
        <summary className="font-medium text-ink">Що має повернути запит</summary>
        <p className="mt-1.5">
          Один рядок це всі замовлення одного дня з однаковими мітками. Імена й телефони тут не
          потрібні. Замість <code className="code text-ink">{SINCE}</code> застосунок підставить
          перший день реклами.
        </p>
        <dl className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr]">
          {ORDER_COLUMNS.map(([names, note]) => (
            <div key={names} className="contents">
              <dt className="code text-ink">{names}</dt>
              <dd>{note}</dd>
            </div>
          ))}
        </dl>
        <pre className="mt-3 overflow-x-auto rounded-lg border border-line bg-surface p-3 font-mono text-xs leading-relaxed text-ink [font-stretch:75%]">
          {SAMPLE_QUERY}
        </pre>
      </details>
      <Button type="submit" tone="primary" disabled={busy} className="justify-self-start">
        {current ? 'Зберегти й перечитати' : 'Підключити CRM'}
      </Button>
    </Form>
  );
}

export function UnlinkCrm({ workspace }: { workspace: string }) {
  const { run, busy } = useAction();
  return (
    <Confirm
      title="Відʼєднати CRM?"
      description="З AdForge зникнуть прочитані замовлення й запит, а ціну й висновки знову рахуватимемо за покупками Meta. У самій CRM нічого не зміниться."
      action="Відʼєднати"
      onConfirm={() => run(() => unlinkCrmAction(workspace))}
    >
      <Button compact disabled={busy}>
        <Unplug aria-hidden />
        Відʼєднати CRM
      </Button>
    </Confirm>
  );
}
