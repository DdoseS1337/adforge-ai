import clsx from 'clsx';
import type { Metadata } from 'next';
import { moneyIn } from '@/domain/money';
import {
  addPeriods,
  addUp,
  blindSpot,
  type Creative,
  costOf,
  GROUPS,
  type Group,
  groupOf,
  isAsleep,
  type Measure,
  MONTH,
  mainMeasure,
  soldLabel,
  type Totals,
  UNSEEN_SHARE,
  WEEK,
  wordsOf,
} from '@/domain/results';
import { dateLabel, plural } from '@/domain/time';
import { ideaNoOf } from '@/domain/trial';
import { knownUntil, listAccounts, loadCreatives, loadDays } from '@/server/creatives';
import { crmOf } from '@/server/crm';
import { listIdeas } from '@/server/ideas';
import type { AdAccount, Crm } from '@/server/schema';
import { currentWorkspace } from '../workspace';
import { AccountSelect } from './account-select';
import { Connect } from './connect';
import { CreativeGrid, GroupIcon } from './creative-grid';
import { CreativePanel } from './creative-panel';
import { Sources } from './sources';
import { SyncHeader } from './sync-header';
import { AskTarget, Target } from './target';

export const metadata: Metadata = { title: 'Креативи' };

export default async function CreativesPage({
  params,
  searchParams,
}: PageProps<'/[workspace]/creatives'>) {
  const workspace = await currentWorkspace((await params).workspace);
  const query = await searchParams;
  const accounts = await listAccounts(workspace.id);
  const account = accounts.find(({ id }) => id === query.account) ?? accounts[0];
  if (!account) {
    return (
      <main className="w-full max-w-3xl px-4 py-5 md:px-6">
        <h1 className="text-xl font-semibold tracking-tight">Креативи</h1>
        {workspace.isDemo ? (
          <p className="mt-1 text-muted">
            У цьому демо цифр ще немає. Їх додасть команда{' '}
            <code className="code text-ink">npm run db:seed</code>.
          </p>
        ) : (
          <Connect workspace={workspace.slug} linked={[]} />
        )}
      </main>
    );
  }

  const crm = await crmOf(workspace.id);
  const creatives = await loadCreatives(workspace.id, account);
  const by = mainMeasure(creatives);
  const target = account.targetCost;
  const until = knownUntil(account, crm);
  const money = moneyIn(account.currency);
  const groups = Map.groupBy(
    creatives.filter((creative) => !isAsleep(creative, until)),
    (creative) => groupOf(creative, target) ?? 'none',
  );
  const asleep = creatives.filter((creative) => isAsleep(creative, until));
  const sections = ([...Object.keys(GROUPS), 'none'] as (Group | 'none')[]).flatMap((name) => {
    const list = groups.get(name);
    return list ? [{ name, list }] : [];
  });

  const address = (creative: number | null) => {
    const next = new URLSearchParams({
      ...(accounts.length > 1 && { account: account.id }),
      ...(creative && { creative: String(creative) }),
    });
    return `/${workspace.slug}/creatives${next.size ? `?${next}` : ''}`;
  };
  const order = [...sections.flatMap(({ list }) => list), ...asleep];
  const place = order.findIndex(({ card }) => card.no === Number(query.creative));
  const selected = order[place] ?? null;
  const code = selected && ideaNoOf(selected);
  const idea = code ? (await listIdeas(workspace.id)).find(({ no }) => no === code) : null;
  const step = (offset: number) => {
    const next = selected && order[place + offset];
    return next ? address(next.card.no) : null;
  };

  const totals = addPeriods(creatives.map(({ periods }) => periods));
  const usual = costOf(totals.month, by) ?? costOf(totals.life, by);
  const notes = [
    account.unseenSpend > totals.life.spend * UNSEEN_SHARE &&
      `Ще ${money(account.unseenSpend)} Meta показує в кабінеті, але не в жодному з оголошень. Тут цих витрат немає.`,
    crm?.syncedAt && blindSpot(creatives, money),
    crm?.warning && `CRM попереджає: ${crm.warning}`,
  ].filter((note) => typeof note === 'string');
  const grid = (list: Creative[]) => (
    <CreativeGrid
      workspace={workspace.slug}
      creatives={list}
      by={by}
      target={target}
      money={money}
      selected={selected?.card.no ?? null}
      hrefFor={address}
    />
  );

  return (
    <div className="flex flex-1 items-start">
      <main className="min-w-0 flex-1 px-4 py-5 md:px-6">
        <SyncHeader workspace={workspace.slug} demo={workspace.isDemo} note={noteOf(account, crm)}>
          {accounts.length > 1 && (
            <AccountSelect
              accounts={accounts.map(({ id, name }) => ({ id, name }))}
              current={account.id}
            />
          )}
        </SyncHeader>

        {creatives.length > 0 && (
          <>
            {target === null && (
              <AskTarget
                workspace={workspace.slug}
                account={account.id}
                currency={account.currency}
                usual={usual === null ? null : money(usual)}
                by={by}
              />
            )}
            <div className="@container mt-5">
              {/* Просвіти між клітинками це лінії: вони лишаються на місці за будь-якої ширини. */}
              <dl
                className={clsx(
                  'grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line *:bg-surface *:px-4 *:py-3',
                  target === null
                    ? '*:last:col-span-2 @md:grid-cols-3 @md:*:last:col-span-1'
                    : '@2xl:grid-cols-4',
                )}
              >
                <Sum label={`За ${WEEK} днів`} totals={totals.week} by={by} money={money} />
                <Sum label={`За ${MONTH} днів`} totals={totals.month} by={by} money={money} />
                <Sum label="За весь час" totals={totals.life} by={by} money={money} />
                {target !== null && (
                  <Target
                    workspace={workspace.slug}
                    account={account.id}
                    value={target}
                    currency={account.currency}
                    by={by}
                  />
                )}
              </dl>
            </div>
            {notes.map((note) => (
              <p key={note} className="mt-2 max-w-2xl text-sm text-muted">
                {note}
              </p>
            ))}

            {sections.map(({ name, list }) => (
              <section key={name} className="mt-9">
                <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
                  {name !== 'none' && <GroupIcon group={name} />}
                  {name === 'none' ? `За останні ${MONTH} днів` : GROUPS[name].title}
                  <span className="text-sm font-normal text-muted">{summary(list, money)}</span>
                </h2>
                {name !== 'none' && (
                  <p className="mt-0.5 max-w-2xl text-sm text-muted">{GROUPS[name].note}</p>
                )}
                <div className="mt-4">{grid(list)}</div>
              </section>
            ))}

            {asleep.length > 0 && (
              <details
                className="group mt-9"
                open={asleep.length === creatives.length || asleep.some((c) => c === selected)}
              >
                <summary className="text-lg font-semibold tracking-tight">
                  Давно вимкнені{' '}
                  <span className="text-sm font-normal text-muted">{summary(asleep, money)}</span>
                </summary>
                <p className="mt-0.5 max-w-2xl text-sm text-muted">
                  Останні {MONTH} днів на них не витратили нічого.
                </p>
                <div className="mt-4">{grid(asleep)}</div>
              </details>
            )}
          </>
        )}

        <Sources
          workspace={workspace}
          accounts={accounts}
          account={account}
          creatives={creatives}
          crm={crm}
          by={by}
        />
      </main>
      {selected && (
        <CreativePanel
          key={selected.card.no}
          workspace={workspace.slug}
          creative={selected}
          idea={idea ?? null}
          by={by}
          days={(await loadDays(workspace.id, selected.card.no)).filter(({ day }) => day <= until)}
          target={target}
          currency={account.currency}
          crmCurrency={crm?.currency ?? null}
          links={{ close: address(null), previous: step(-1), next: step(1) }}
        />
      )}
    </div>
  );
}

function noteOf(account: AdAccount, crm: Crm | null): string {
  if (!account.syncedAt) return 'Кабінет підключено, але ще не прочитано. Натисни «Оновити».';
  if (!account.readUntil) {
    return `Кабінет «${account.name}» прочитано не весь. Натисни «Оновити» ще раз.`;
  }
  const until = knownUntil(account, crm);
  const known = `Кабінет «${account.name}», дані до ${dateLabel(until)} включно.`;
  if (crm && !crm.syncedAt) return `${known} Замовлень із CRM ще не прочитано. Натисни «Оновити».`;
  return until < account.readUntil
    ? `${known} Новіших днів поки немає: CRM ще не віддала за них замовлень.`
    : known;
}

function summary(list: Creative[], money: (value: number) => string): string {
  const { spend } = addUp(list.map(({ periods }) => periods.life));
  return `${list.length} ${plural(list.length, 'креатив', 'креативи', 'креативів')}, ${money(spend)}`;
}

function Sum({
  label,
  totals,
  by,
  money,
}: {
  label: string;
  totals: Totals;
  by: Measure;
  money: (value: number) => string;
}) {
  const cost = costOf(totals, by);
  const { each, many } = wordsOf(by);
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd>
        <span className="flex flex-wrap items-baseline gap-x-1.5">
          <strong className="text-lg font-semibold">
            {cost === null ? `Без ${many}` : money(cost)}
          </strong>
          {cost !== null && <span className="text-sm">за {each}</span>}
        </span>
        <span className="flex flex-wrap gap-x-1 text-sm text-muted">
          <span>{money(totals.spend)},</span>
          {/* Поділене між файлами разом знову ціле. */}
          <span>{soldLabel({ ...totals, split: 0 }, by)}</span>
        </span>
      </dd>
    </div>
  );
}
