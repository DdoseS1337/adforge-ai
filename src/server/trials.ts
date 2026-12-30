import { and, asc, eq, inArray } from 'drizzle-orm';
import { addPeriods, costOf, mainMeasure } from '@/domain/results';
import { today } from '@/domain/time';
import {
  type Airing,
  airingsIn,
  type Baseline,
  BLANK,
  type Facts,
  lockOf,
  type Outcome,
  proposalOf,
  type Terms,
  type Trial,
} from '@/domain/trial';
import { knownUntil, listAccounts, loadCreatives } from './creatives';
import { crmOf } from './crm';
import { inWorkspace } from './db';
import { UserError } from './errors';
import { ideas, trials } from './schema';

/**
 * Тести ідей. Оголошення з кодом AF-… застосунок знаходить у кабінеті сам, тож тут зберігаються
 * лише умови, які записала людина, і її висновок. Цифри щоразу беруться з днів показу.
 */

/** Що показали кабінети за кожною ідеєю і скільки продаж зараз коштує в кожній валюті. */
async function readCabinets(workspaceId: string) {
  const [accounts, crm] = await Promise.all([listAccounts(workspaceId), crmOf(workspaceId)]);
  const cabinets = await Promise.all(
    accounts.map(async (account) => ({
      currency: account.currency,
      target: account.targetCost,
      until: knownUntil(account, crm),
      files: await loadCreatives(workspaceId, account),
    })),
  );
  const byCurrency = Map.groupBy(cabinets, ({ currency }) => currency);
  const baselines = [...byCurrency].map(([currency, own]): Baseline => {
    const files = own.flatMap((cabinet) => cabinet.files);
    const by = mainMeasure(files);
    const { month, life } = addPeriods(files.map(({ periods }) => periods));
    return {
      currency,
      by,
      usual: costOf(month, by) ?? costOf(life, by),
      target: own.find(({ target }) => target !== null)?.target ?? null,
    };
  });
  return { airings: airingsIn(cabinets), baselines };
}

type Saved = Omit<typeof trials.$inferSelect, 'workspaceId' | 'ideaId'>;

function trialOf(saved: Saved | undefined, airings: Airing[]): Trial {
  // Доки умов немає, беремо кабінет, де показів більше: суми в різних валютах не порівняти.
  const [widest] = airings.toSorted(
    (a, b) => b.periods.life.impressions - a.periods.life.impressions,
  );
  const currency = saved?.currency ?? widest?.currency;
  const airing = airings.find((item) => item.currency === currency) ?? null;
  const shared = {
    airing,
    elsewhere: airings.filter((item) => item !== airing).map((item) => item.currency),
  };
  if (!saved) return { ...BLANK, ...shared };
  const { registeredAt, outcome, facts, decidedAt, ...terms } = saved;
  return {
    ...shared,
    terms: { ...terms, registeredOn: today(registeredAt) },
    decision:
      outcome && facts && decidedAt ? { outcome, facts, decidedOn: today(decidedAt) } : null,
  };
}

/**
 * Тести за номером ідеї: ті, що мають умови або вже крутяться. Ті, яким умови записали пізніше,
 * стоять далі.
 */
export async function loadTrials(
  workspaceId: string,
): Promise<{ trials: Map<number, Trial>; baselines: Baseline[] }> {
  const { airings, baselines } = await readCabinets(workspaceId);
  const rows = await inWorkspace(workspaceId, (tx) =>
    tx
      .select({ no: ideas.no, trial: trials })
      .from(trials)
      .innerJoin(ideas, eq(ideas.id, trials.ideaId))
      .orderBy(asc(trials.registeredAt)),
  );
  const saved = new Map(
    rows.map(({ no, trial: { workspaceId: _, ideaId: __, ...trial } }) => [no, trial]),
  );
  const found = [...new Set([...airings.keys(), ...saved.keys()])].map(
    (no) => [no, trialOf(saved.get(no), airings.get(no) ?? [])] as const,
  );
  return { trials: new Map(found), baselines };
}

/** Записує умови тесту. Щойно оголошення побачили люди, старі вже не змінити. */
export async function saveTerms(workspaceId: string, ideaNo: number, terms: Terms) {
  if (terms.budget < terms.target) {
    throw new UserError('На весь тест треба більше, ніж готові платити за один продаж.');
  }
  const { trials: known, baselines } = await loadTrials(workspaceId);
  if (!baselines.some(({ currency }) => currency === terms.currency)) {
    throw new UserError('Спершу підключи кабінет на сторінці «Креативи».');
  }
  const lock = lockOf(known.get(ideaNo) ?? BLANK, today());
  if (lock) throw new UserError(lock);
  await inWorkspace(workspaceId, async (tx) => {
    const [idea] = await tx.select({ id: ideas.id }).from(ideas).where(eq(ideas.no, ideaNo));
    if (!idea) throw new UserError('Такої ідеї вже немає.');
    const values = { ...terms, registeredAt: new Date() };
    await tx
      .insert(trials)
      .values({ workspaceId, ideaId: idea.id, ...values })
      .onConflictDoUpdate({ target: [trials.workspaceId, trials.ideaId], set: values });
  });
}

/** Записує висновок людини разом із цифрами, які вона бачила. null скасовує записаний. */
export async function decideTrial(workspaceId: string, ideaNo: number, outcome: Outcome | null) {
  const { terms, airing } = (await loadTrials(workspaceId)).trials.get(ideaNo) ?? BLANK;
  let facts: Facts | null = null;
  if (outcome) {
    if (!terms) throw new UserError('Спершу запиши умови тесту.');
    const proposed = airing && proposalOf(airing, terms);
    if (!proposed) throw new UserError('Тест ще триває, висновок робити рано.');
    facts = { until: airing.until, by: airing.by, totals: airing.periods.life, proposed };
  }
  await inWorkspace(workspaceId, async (tx) => {
    const own = tx.select({ id: ideas.id }).from(ideas).where(eq(ideas.no, ideaNo));
    await tx
      .update(trials)
      .set({ outcome, facts, decidedAt: outcome && new Date() })
      .where(inArray(trials.ideaId, own));
  });
}

/**
 * Ідеї, оголошення яких уже побачили люди, стають запущеними. Повертає номери нових. Те, що людина
 * відхилила, лишається відхиленим.
 */
export async function markLaunched(workspaceId: string): Promise<number[]> {
  const { airings } = await readCabinets(workspaceId);
  if (airings.size === 0) return [];
  const launched = await inWorkspace(workspaceId, (tx) =>
    tx
      .update(ideas)
      .set({ status: 'launched' })
      .where(and(inArray(ideas.no, [...airings.keys()]), inArray(ideas.status, ['new', 'making'])))
      .returning({ no: ideas.no }),
  );
  return launched.map(({ no }) => no).sort((a, b) => a - b);
}
