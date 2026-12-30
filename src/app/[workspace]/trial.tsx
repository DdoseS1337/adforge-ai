'use client';

import clsx from 'clsx';
import {
  CircleCheck,
  CircleHelp,
  CircleSlash,
  Hourglass,
  type LucideIcon,
  Pencil,
  Undo2,
} from 'lucide-react';
import Link from 'next/link';
import { Fragment, type ReactNode, useState } from 'react';
import { decideTrialAction, saveTermsAction } from '@/app/actions';
import { adCode, ideaCode } from '@/domain/codes';
import { moneyIn, moneyText, parseMoney } from '@/domain/money';
import {
  costOf,
  disputeOf,
  isRunning,
  type Measure,
  otherGoal,
  soldLabel,
  type Totals,
  wordsOf,
} from '@/domain/results';
import { dateLabel, today } from '@/domain/time';
import {
  type Airing,
  type Baseline,
  fairBudget,
  hasNews,
  isLate,
  lockOf,
  newOpinionOf,
  OUTCOMES,
  type Outcome,
  proposalOf,
  stageOf,
  stopAfter,
  type Terms,
  type Trial,
  whyOf,
} from '@/domain/trial';
import { Button, Chip, Form, Input, Select, Textarea } from '@/ui/controls';
import { CopyButton } from '@/ui/copy-button';
import { creativesUrl } from '@/ui/urls';
import { useAction } from '@/ui/use-action';

type Money = (value: number) => string;

const LOOKS: Record<Outcome, { icon: LucideIcon; tone?: string }> = {
  works: { icon: CircleCheck, tone: 'text-accent' },
  fails: { icon: CircleSlash, tone: 'text-danger' },
  unclear: { icon: CircleHelp },
};

/** Тест ідеї в кабінеті: умови до запуску, цифри під час показу й висновок. */
export function TrialBlock({
  workspace,
  ideaNo,
  trial,
  baselines,
  question,
  adName,
}: {
  workspace: string;
  ideaNo: number;
  trial: Trial;
  baselines: Baseline[];
  /** Що перевіряємо, доки людина не напише по-своєму. */
  question: string;
  /** Назва, за якою застосунок упізнає оголошення. null: файла, готового до запуску, немає. */
  adName: string | null;
}) {
  const [editing, setEditing] = useState(false);
  const { terms, airing, elsewhere, decision } = trial;
  const stage = stageOf(trial);
  const [first] = baselines;
  if (!terms && !first) {
    return (
      <p className="max-w-xl">
        Щоб бачити тут витрати, замовлення й висновок, підключи рекламний кабінет на сторінці{' '}
        <CreativesLink workspace={workspace} />.
      </p>
    );
  }
  const currency = terms?.currency ?? airing?.currency ?? first?.currency ?? '';
  const by = airing?.by ?? baselines.find((item) => item.currency === currency)?.by ?? 'orders';
  const money = moneyIn(currency);

  return (
    <div className="grid gap-3">
      {decision && (
        <DecisionMade
          workspace={workspace}
          ideaNo={ideaNo}
          decision={decision}
          now={newOpinionOf(trial)}
          money={money}
        />
      )}
      {airing && <Numbers workspace={workspace} trial={trial} airing={airing} money={money} />}
      {elsewhere.length > 0 &&
        (airing ? (
          <p className="max-w-xl text-sm text-muted">
            Це оголошення показували ще й у кабінеті з іншою валютою ({elsewhere.join(', ')}). Ті
            витрати в тест не входять.
          </p>
        ) : (
          <p className="max-w-xl">
            Оголошення вже показують, але в кабінеті з іншою валютою ({elsewhere.join(', ')}). Якщо
            тест саме там, зміни валюту в умовах.
          </p>
        ))}
      {stage === 'proposed' && airing && terms && (
        <DecisionForm
          workspace={workspace}
          ideaNo={ideaNo}
          proposal={proposalOf(airing, terms) ?? 'unclear'}
        />
      )}
      {stage === 'waiting' && elsewhere.length === 0 && adName && !editing && (
        <LaunchHint workspace={workspace} ideaNo={ideaNo} adName={adName} />
      )}

      {!terms && (
        <p className="max-w-xl">
          {airing
            ? 'Умов тесту ще немає, тому й висновку теж. Запиши їх зараз, а застосунок позначить, що це було вже після запуску.'
            : 'Запиши умови до запуску. Коли цифри вже видно, легко вирішити, що так і було задумано.'}
        </p>
      )}
      {terms && !editing ? (
        <TermsSummary
          terms={terms}
          by={by}
          money={money}
          onEdit={lockOf(trial, today()) ? null : () => setEditing(true)}
        />
      ) : (
        <TermsForm
          workspace={workspace}
          ideaNo={ideaNo}
          trial={trial}
          baselines={baselines}
          question={question}
          onClose={editing ? () => setEditing(false) : null}
        />
      )}
    </div>
  );
}

const CreativesLink = ({ workspace }: { workspace: string }) => (
  <Link href={creativesUrl(workspace)} className="text-accent hover:underline">
    «Креативи»
  </Link>
);

/** Як назвати оголошення, щоб застосунок його впізнав, і коли чекати на цифри. */
function LaunchHint({
  workspace,
  ideaNo,
  adName,
}: {
  workspace: string;
  ideaNo: number;
  adName: string;
}) {
  return (
    <div className="grid gap-1.5">
      <p className="max-w-xl">
        Запусти оголошення в Ads Manager із цією назвою: за кодом{' '}
        <span className="code">{ideaCode(ideaNo)}</span> застосунок його впізнає. Перші цифри
        зʼявляться наступного дня, коли натиснеш «Оновити» на сторінці{' '}
        <CreativesLink workspace={workspace} />.
      </p>
      <p className="flex flex-wrap items-center gap-2">
        <span className="code rounded-md bg-raised px-2 py-1 wrap-anywhere">{adName}</span>
        <CopyButton compact text={adName}>
          Скопіювати назву
        </CopyButton>
      </p>
    </div>
  );
}

/** «62 $, 5 замовлень по 12,40 $». */
function Sum({ totals, by, money }: { totals: Totals; by: Measure; money: Money }) {
  const cost = costOf(totals, by);
  const { few, none } = wordsOf(by);
  return (
    <>
      <strong className="font-semibold">{money(totals.spend)}</strong>,{' '}
      {cost === null ? `${none} ${few}` : `${soldLabel(totals, by)} по ${money(cost)}`}
    </>
  );
}

/** Що вийшло на сьогодні. */
function Numbers({
  workspace,
  trial,
  airing,
  money,
}: {
  workspace: string;
  trial: Trial;
  airing: Airing;
  money: Money;
}) {
  const { terms, decision } = trial;
  const { cards, periods, by, until } = airing;
  const { life } = periods;
  const running = isRunning(airing);
  const verdict = decision?.outcome ?? (terms && proposalOf(airing, terms));
  const goal = otherGoal(airing);
  const remarks = [
    terms && !decision && whyOf(airing, terms, money),
    // Сам застосунок у кабінеті нічого не міняє, тож невдале оголошення крутилося б далі.
    running &&
      (verdict === 'fails' || verdict === 'unclear') &&
      'Оголошення ще витрачає гроші: вимкни його в Ads Manager.',
    disputeOf(airing),
    goal && `Кампанія збирала ${goal}, а не покупки, тож річ може бути в ній, а не в рекламі.`,
    isLate(trial) && 'Умови записано вже після запуску, тому такому висновку варто вірити менше.',
  ].filter((remark) => typeof remark === 'string');
  return (
    <div className="grid gap-1">
      {stageOf(trial) === 'running' && <Headline icon={Hourglass}>Тест триває</Headline>}
      <p>
        {hasNews(trial) && (
          <>
            {decision ? 'Тепер' : 'Витрачено'} <Sum totals={life} by={by} money={money} />.{' '}
          </>
        )}
        <span className="text-muted">
          Дані до {dateLabel(until)} включно, оголошення {running ? 'крутиться' : 'вимкнено'}.
        </span>
      </p>
      {remarks.map((remark) => (
        <p key={remark} className="max-w-xl">
          {remark}
        </p>
      ))}
      <p className="text-sm text-muted">
        Цифри по днях:{' '}
        {cards.map(({ no, accountId }, index) => (
          <Fragment key={no}>
            {index > 0 && ', '}
            <Link
              href={creativesUrl(workspace, { account: accountId, creative: no })}
              className="code text-accent hover:underline"
            >
              {adCode(no)}
            </Link>
          </Fragment>
        ))}
      </p>
    </div>
  );
}

function Headline({
  icon: Icon,
  tone = 'text-muted',
  children,
}: {
  icon: LucideIcon;
  tone?: string;
  children: ReactNode;
}) {
  return (
    <p className="flex items-center gap-2 text-lg font-semibold">
      <Icon aria-hidden className={clsx('size-4.5 shrink-0', tone)} />
      {children}
    </p>
  );
}

/** Висновок пропонує правило, а записує людина. */
function DecisionForm({
  workspace,
  ideaNo,
  proposal,
}: {
  workspace: string;
  ideaNo: number;
  proposal: Outcome;
}) {
  const { run, busy } = useAction();
  const [own, setOwn] = useState<Outcome | null>(null);
  const choice = own ?? proposal;
  return (
    <Form
      onData={() => run(() => decideTrialAction(workspace, ideaNo, choice))}
      className="grid gap-3 rounded-lg border border-accent bg-accent-soft px-4 py-3"
    >
      <Headline {...LOOKS[proposal]}>Схоже, {OUTCOMES[proposal].toLowerCase()}</Headline>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="mb-1.5 text-sm text-muted">Твій висновок</legend>
        {(Object.entries(OUTCOMES) as [Outcome, string][]).map(([key, label]) => (
          <Chip
            key={key}
            type="radio"
            name={`outcome-${ideaNo}`}
            checked={choice === key}
            onChange={() => setOwn(key)}
          >
            {label}
          </Chip>
        ))}
      </fieldset>
      <Button type="submit" tone="primary" disabled={busy} className="justify-self-start">
        Записати висновок
      </Button>
    </Form>
  );
}

function DecisionMade({
  workspace,
  ideaNo,
  decision: { outcome, decidedOn, facts },
  now,
  money,
}: {
  workspace: string;
  ideaNo: number;
  decision: NonNullable<Trial['decision']>;
  /** Що правило каже за новішими цифрами, якщо вже щось інше. */
  now: Outcome | null;
  money: Money;
}) {
  const { run, busy } = useAction();
  return (
    <div className="grid gap-1">
      <Headline {...LOOKS[outcome]}>{OUTCOMES[outcome]}</Headline>
      <p>
        Висновок записано {dateLabel(decidedOn)}, коли було витрачено{' '}
        <Sum totals={facts.totals} by={facts.by} money={money} />.
      </p>
      {now && (
        <p className="max-w-xl">
          За новішими цифрами вже схоже на «{OUTCOMES[now]}». Скасуй записаний висновок, якщо хочеш
          його переглянути.
        </p>
      )}
      <Button
        tone="quiet"
        compact
        disabled={busy}
        onClick={() => run(() => decideTrialAction(workspace, ideaNo, null))}
        className="-ml-2 justify-self-start"
      >
        <Undo2 aria-hidden />
        Скасувати висновок
      </Button>
    </div>
  );
}

/** Записані умови. Доки реклами ніхто не бачив, їх ще можна змінити. */
function TermsSummary({
  terms: { question, target, budget },
  by,
  money,
  onEdit,
}: {
  terms: Terms;
  by: Measure;
  money: Money;
  onEdit: (() => void) | null;
}) {
  return (
    <div className="grid gap-1.5">
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted">Перевіряємо</dt>
        <dd className="whitespace-pre-line">{question}</dd>
        <dt className="text-muted">Готові платити</dt>
        <dd>
          до {money(target)} за {wordsOf(by).each}
        </dd>
        <dt className="text-muted">Бюджет тесту</dt>
        <dd>{money(budget)}</dd>
        <dt className="text-muted">Зупиняємо раніше</dt>
        <dd>{earlyStop(target, by, money)}</dd>
      </dl>
      {onEdit && (
        <Button tone="quiet" compact onClick={onEdit} className="-ml-2 justify-self-start">
          <Pencil aria-hidden />
          Змінити умови
        </Button>
      )}
    </div>
  );
}

const earlyStop = (target: number, by: Measure, money: Money) =>
  `якщо після ${money(stopAfter(target))} не буде ${wordsOf(by).none} ${wordsOf(by).few}`;

/** Чого чекати від такого бюджету. */
function budgetHint(target: number, budget: number, by: Measure, money: Money): string {
  const fair = money(fairBudget(target));
  if (budget < stopAfter(target)) {
    return `За таку суму висновку, найімовірніше, не буде: навіть без ${wordsOf(by).none} ${wordsOf(by).few} це ще може бути випадковість. Радимо ${fair}.`;
  }
  return budget < fairBudget(target)
    ? `Радимо ${fair}: за меншу суму висновок частіше виходить «${OUTCOMES.unclear.toLowerCase()}».`
    : `Зупиняємо раніше, ${earlyStop(target, by, money)}.`;
}

function TermsForm({
  workspace,
  ideaNo,
  trial: { terms, airing },
  baselines,
  question,
  onClose,
}: {
  workspace: string;
  ideaNo: number;
  trial: Trial;
  baselines: Baseline[];
  question: string;
  /** null: умов ще немає, тож закривати нічого. */
  onClose: (() => void) | null;
}) {
  const { run, busy } = useAction();
  const [currency, setCurrency] = useState(
    terms?.currency ?? airing?.currency ?? baselines[0]?.currency ?? '',
  );
  /** null: доки людина не впише своїх сум, стоять ті, які радимо. */
  const [ownTarget, setOwnTarget] = useState(terms && moneyText(terms.target));
  const [ownBudget, setOwnBudget] = useState(terms && moneyText(terms.budget));

  const baseline = baselines.find((item) => item.currency === currency);
  const by = airing?.by ?? baseline?.by ?? 'orders';
  const { single, one } = wordsOf(by);
  const money = moneyIn(currency);
  const target = ownTarget ?? moneyText(baseline?.target ?? null);
  const price = parseMoney(target);
  const budget = ownBudget ?? moneyText(price && fairBudget(price));
  const sum = parseMoney(budget);
  return (
    <Form
      onData={(form) => {
        const input = { question: String(form.get('question') ?? ''), target, budget, currency };
        run(
          () => saveTermsAction(workspace, ideaNo, input),
          () => onClose?.(),
        );
      }}
      className="grid gap-3 rounded-lg border border-accent bg-accent-soft px-4 py-3"
    >
      <label className="grid gap-1">
        <span className="font-medium">Що перевіряємо</span>
        <Textarea
          name="question"
          rows={1}
          required
          maxLength={300}
          defaultValue={terms?.question ?? question}
          placeholder="Наприклад: чи продає крупний план краще за чотири кольори"
          className="min-h-0!"
        />
      </label>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <MoneyField
          label={`Готові платити за ${single}`}
          value={target}
          currency={currency}
          onChange={setOwnTarget}
        />
        <MoneyField
          label="Бюджет тесту"
          value={budget}
          currency={currency}
          onChange={setOwnBudget}
        />
        {baselines.length > 1 && (
          <label className="grid gap-1">
            <span className="font-medium">Валюта кабінету</span>
            <Select value={currency} onChange={(event) => setCurrency(event.target.value)}>
              {baselines.map((item) => (
                <option key={item.currency}>{item.currency}</option>
              ))}
            </Select>
          </label>
        )}
      </div>
      <div className="grid max-w-xl gap-1 text-sm text-muted">
        {baseline?.usual && (
          <p>
            Зараз {one} коштує в середньому {money(baseline.usual)}.
          </p>
        )}
        {price && sum ? <p>{budgetHint(price, sum, by, money)}</p> : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" tone="primary" disabled={busy}>
          Записати умови
        </Button>
        {onClose && (
          <Button tone="quiet" onClick={onClose}>
            Скасувати
          </Button>
        )}
      </div>
    </Form>
  );
}

function MoneyField({
  label,
  value,
  currency,
  onChange,
}: {
  label: string;
  value: string;
  currency: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="grid gap-1">
      <span className="font-medium">{label}</span>
      <span className="flex items-center gap-2">
        <Input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          inputMode="decimal"
          autoComplete="off"
          required
          className="w-24!"
        />
        <span className="text-sm">{currency}</span>
      </span>
    </label>
  );
}
