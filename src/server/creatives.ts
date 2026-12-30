import { asc, eq, sql } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { kindOf } from '@/domain/meta-account';
import {
  addPeriods,
  addUp,
  type Creative,
  type CreativeAd,
  type Day,
  isLabelled,
  measureOf,
  NOTHING,
  PERIODS,
  type Periods,
  windowsUntil,
} from '@/domain/results';
import { addDays, daysBetween, type IsoDate, today } from '@/domain/time';
import { ideaNoOf } from '@/domain/trial';
import { listAds } from './ads';
import { inWorkspace, type Tx } from './db';
import { UserError } from './errors';
import {
  type AdAccount,
  accountAds,
  adAccounts,
  adDays,
  ads,
  type Crm,
  creatives,
  crms,
  ideas,
  orderDays,
  orderShares,
  trials,
} from './schema';

/**
 * Результати власної реклами. Усі підсумки рахує база з днів: показ, гроші й покупки прочитав
 * account.ts, а замовлення crm.ts.
 */

export function listAccounts(workspaceId: string): Promise<AdAccount[]> {
  return inWorkspace(workspaceId, (tx) =>
    tx.select().from(adAccounts).orderBy(asc(adAccounts.createdAt)),
  );
}

/** Останній день, за який прочитано витрати. Сьогоднішній ще триває, тож його не показуємо. */
export const spentUntil = (account: AdAccount): IsoDate =>
  account.readUntil ?? addDays(today(), -1);

/**
 * Останній день, про який знаємо все. CRM читаємо після кабінету, а часом вона й не відповідає: за
 * новіші дні видно було б самі витрати, і вдала реклама здавалася б невдалою.
 */
export function knownUntil(account: AdAccount, crm: Pick<Crm, 'syncedAt'> | null): IsoDate {
  const spent = spentUntil(account);
  if (!crm?.syncedAt) return spent;
  const sold = addDays(today(crm.syncedAt), -1);
  return daysBetween(sold, spent) > 0 ? sold : spent;
}

const totals = {
  spend: sql<number>`sum(${adDays.spend})::float8`,
  impressions: sql<number>`sum(${adDays.impressions})::float8`,
  clicks: sql<number>`sum(${adDays.clicks})::float8`,
  purchases: sql<number>`sum(${adDays.purchases})::float8`,
  revenue: sql<number>`sum(${adDays.revenue})::float8`,
  plays: sql<number>`sum(${adDays.plays})::float8`,
  thruplays: sql<number>`sum(${adDays.thruplays})::float8`,
};

const partOf = (column: AnyPgColumn) => sql`sum(${column} * ${orderShares.share})`;

const orderTotals = {
  orders: sql<number>`${partOf(orderDays.orders)}::float8`,
  cancelled: sql<number>`${partOf(orderDays.cancelled)}::float8`,
  income: sql<number>`${partOf(orderDays.revenue)}::float8`,
  split: sql<number>`coalesce(${partOf(orderDays.orders)} filter (where ${orderShares.split}), 0)::float8`,
};

const period = sql<keyof Periods>`period.name`;

/** Таблиця відрізків: кожен день потрапляє в усі, яких стосується. */
function periodsUntil(until: IsoDate) {
  const windows = windowsUntil(until);
  const list = sql.join(
    PERIODS.map((name) => sql`(${name}, ${windows[name][0]}::date, ${windows[name][1]}::date)`),
    sql`, `,
  );
  return sql`(values ${list}) as period(name, since, until)`;
}

function sumOrders(tx: Tx, accountId: string, until: IsoDate) {
  return tx
    .select({ id: orderShares.accountAdId, period, ...orderTotals })
    .from(orderShares)
    .innerJoin(orderDays, eq(orderDays.id, orderShares.orderDayId))
    .innerJoin(accountAds, eq(accountAds.id, orderShares.accountAdId))
    .innerJoin(creatives, eq(creatives.id, accountAds.creativeId))
    .innerJoin(periodsUntil(until), sql`${orderDays.day} between period.since and period.until`)
    .where(eq(creatives.accountId, accountId))
    .groupBy(orderShares.accountAdId, period);
}

function sumPeriods(tx: Tx, accountId: string, until: IsoDate) {
  return tx
    .select({
      id: adDays.accountAdId,
      period,
      // Покупки ще дописуються в дні, коли показів уже не було.
      first: sql<IsoDate>`coalesce(min(${adDays.day}) filter (where ${adDays.impressions} > 0), min(${adDays.day}))::text`,
      last: sql<IsoDate>`coalesce(max(${adDays.day}) filter (where ${adDays.impressions} > 0), max(${adDays.day}))::text`,
      ...totals,
    })
    .from(adDays)
    .innerJoin(accountAds, eq(accountAds.id, adDays.accountAdId))
    .innerJoin(creatives, eq(creatives.id, accountAds.creativeId))
    .innerJoin(periodsUntil(until), sql`${adDays.day} between period.since and period.until`)
    .where(eq(creatives.accountId, accountId))
    .groupBy(adDays.accountAdId, period);
}

/** Файли кабінету, від найдорожчого. Цифри до останнього дня, про який знаємо все, або до `day`. */
export async function loadCreatives(
  workspaceId: string,
  account: AdAccount,
  day?: IsoDate,
): Promise<Creative[]> {
  const { crm, until, rows, sums, sold, goals } = await inWorkspace(workspaceId, async (tx) => {
    const [crm = null] = await tx.select({ syncedAt: crms.syncedAt }).from(crms);
    const until = day ?? knownUntil(account, crm);
    return {
      ...{ crm, until },
      rows: await tx
        .select({ creative: creatives, ad: accountAds })
        .from(accountAds)
        .innerJoin(creatives, eq(creatives.id, accountAds.creativeId))
        .where(eq(creatives.accountId, account.id)),
      sums: await sumPeriods(tx, account.id, until),
      sold: await sumOrders(tx, account.id, until),
      goals: await tx
        .select({ no: ideas.no, target: trials.target })
        .from(trials)
        .innerJoin(ideas, eq(ideas.id, trials.ideaId))
        .where(eq(trials.currency, account.currency)),
    };
  });
  const cards = new Map((await listAds(workspaceId)).map((card) => [card.id, card]));
  const afterAll = addDays(until, 1);
  const sumsByAd = Map.groupBy(sums, (sum) => sum.id);
  const soldByAd = Map.groupBy(sold, (sum) => sum.id);
  const goalOf = new Map(goals.map(({ no, target }) => [no, target]));

  const found = [...Map.groupBy(rows, (row) => row.creative.id).values()].flatMap((group) => {
    const file = group[0]?.creative;
    const card = file && cards.get(file.adId);
    if (!card) return [];
    const own = group.map(({ ad }): CreativeAd => {
      const periods: Periods = { week: NOTHING, before: NOTHING, month: NOTHING, life: NOTHING };
      let days = { first: afterAll, last: afterAll };
      for (const { id: _, period, first, last, ...sum } of sumsByAd.get(ad.id) ?? []) {
        periods[period] = addUp([sum]);
        if (period === 'life') days = { first, last };
      }
      for (const { id: _, period, ...sum } of soldByAd.get(ad.id) ?? []) {
        periods[period] = addUp([periods[period], sum]);
      }
      return {
        id: ad.externalId,
        name: ad.name,
        campaign: ad.campaign,
        objective: ad.objective,
        status: ad.status,
        landingUrl: ad.landingUrl,
        urlTags: ad.urlTags,
        ...days,
        periods,
      };
    });
    const listed = own.sort((a, b) => b.periods.life.spend - a.periods.life.spend);
    return [
      {
        card,
        kind: kindOf(file.fileKey),
        coverPending: !file.coverSettled,
        ownTarget: file.targetCost,
        trialTarget: goalOf.get(ideaNoOf({ ads: listed }) ?? 0) ?? null,
        ads: listed,
        periods: addPeriods(listed.map((ad) => ad.periods)),
      },
    ];
  });
  const measure = crm?.syncedAt ? measureOf(found) : 'purchases';
  return found
    .map((file): Creative => ({ ...file, by: isLabelled(file) ? measure : 'purchases' }))
    .sort((a, b) => b.periods.life.spend - a.periods.life.spend);
}

/** Дні одного файла, разом з усіх його оголошень. Замовити можуть і тоді, коли показів уже немає. */
export async function loadDays(workspaceId: string, no: number): Promise<Day[]> {
  const { shown, sold } = await inWorkspace(workspaceId, async (tx) => ({
    shown: await tx
      .select({ day: adDays.day, ...totals })
      .from(adDays)
      .innerJoin(accountAds, eq(accountAds.id, adDays.accountAdId))
      .innerJoin(creatives, eq(creatives.id, accountAds.creativeId))
      .innerJoin(ads, eq(ads.id, creatives.adId))
      .where(eq(ads.no, no))
      .groupBy(adDays.day),
    sold: await tx
      .select({ day: orderDays.day, ...orderTotals })
      .from(orderShares)
      .innerJoin(orderDays, eq(orderDays.id, orderShares.orderDayId))
      .innerJoin(accountAds, eq(accountAds.id, orderShares.accountAdId))
      .innerJoin(creatives, eq(creatives.id, accountAds.creativeId))
      .innerJoin(ads, eq(ads.id, creatives.adId))
      .where(eq(ads.no, no))
      .groupBy(orderDays.day),
  }));
  return [...Map.groupBy([...shown, ...sold], ({ day }) => day)]
    .map(([day, parts]) => ({ day, ...addUp(parts) }))
    .sort((a, b) => a.day.localeCompare(b.day));
}

/** Скільки готові платити за продаж. null прибирає ціль, а з нею й висновки. */
export async function setTarget(workspaceId: string, accountId: string, cost: number | null) {
  await inWorkspace(workspaceId, (tx) =>
    tx.update(adAccounts).set({ targetCost: cost }).where(eq(adAccounts.id, accountId)),
  );
}

/** Своя ціль одного файла: дорогий товар може окупатися й за дорожчої покупки. */
export async function setOwnTarget(workspaceId: string, no: number, cost: number | null) {
  await inWorkspace(workspaceId, async (tx) => {
    const [ad] = await tx.select({ id: ads.id }).from(ads).where(eq(ads.no, no)).limit(1);
    if (!ad) throw new UserError('Такої реклами вже немає.');
    await tx.update(creatives).set({ targetCost: cost }).where(eq(creatives.adId, ad.id));
  });
}
