import { asc, eq } from 'drizzle-orm';
import { labelOf } from '@/domain/labels';
import { SAMPLE_QUERY } from '@/domain/order-query';
import { addDays, daysBetween, type IsoDate, today } from '@/domain/time';
import { linkAccount } from '@/server/account';
import { listAds } from '@/server/ads';
import { listAccounts } from '@/server/creatives';
import { crmOf, linkCrm } from '@/server/crm';
import { inWorkspace } from '@/server/db';
import { replaceOrders } from '@/server/orders';
import { accountAds, adAccounts, adDays, creatives, crms } from '@/server/schema';
import { DEMO, type DemoResult } from './demo';

const IMPRESSIONS_PER_HRYVNIA = 7;
const CHECK = 890;
/** Кожне девʼяте замовлення скасовано. */
const CANCELLED = 9;

/** День за днем без випадковості: висновки в демо щоразу ті самі. */
function fictionalDays(result: DemoResult, since: IsoDate, until: IsoDate) {
  const [from, to] = result.clickShare;
  const last = Math.max(1, daysBetween(since, until));
  let owed = 0;
  return Array.from({ length: daysBetween(since, until) + 1 }, (_, index) => {
    const spend = Math.round(result.perDay * (1 + 0.3 * Math.sin(index * 1.7)) * 100) / 100;
    const impressions = Math.round(spend * IMPRESSIONS_PER_HRYVNIA);
    owed += spend / result.cost;
    const purchases = Math.floor(owed);
    owed -= purchases;
    return {
      day: addDays(since, index),
      spend,
      impressions,
      clicks: Math.round(impressions * (from + ((to - from) * index) / last)),
      purchases,
      revenue: purchases * CHECK,
      plays: 0,
      thruplays: 0,
    };
  });
}

/** Додає в демо вигаданий кабінет. Повертає false, якщо він там уже є. */
export async function addResults(workspaceId: string): Promise<boolean> {
  if ((await listAccounts(workspaceId)).length > 0) return false;
  await linkAccount(workspaceId, DEMO.account);
  const [account] = await listAccounts(workspaceId);
  if (!account) throw new Error('Кабінет демо не зберігся');

  const until = addDays(today(), -1);
  const cards = await listAds(workspaceId);
  await inWorkspace(workspaceId, async (tx) => {
    for (const result of DEMO.account.results) {
      // Номер картки залежить від того, що ще додали в демо, а підсумок розбору в кожної свій.
      const { analysis } = DEMO.ads.find(({ file }) => file === result.file) ?? {};
      const card = cards.find(({ summary }) => summary !== null && summary === analysis?.summary);
      const since = card?.startedAt;
      if (!card || !since || since > until) continue;

      const [creative] = await tx
        .insert(creatives)
        .values({
          workspaceId,
          accountId: account.id,
          adId: card.id,
          fileKey: `image:${result.file}`,
          coverSettled: true,
        })
        .returning({ id: creatives.id });
      const [ad] = await tx
        .insert(accountAds)
        .values({
          workspaceId,
          creativeId: creative?.id ?? '',
          externalId: `10000000000${card.no}`,
          metaCreativeId: `20000000000${card.no}`,
          name: result.name,
          campaign: result.campaign,
          objective: result.objective,
          status: result.status,
          landingUrl: 'https://lisova-kruzhka.example/',
          urlTags: `utm_source=facebook&utm_campaign=${result.tag}`,
        })
        .returning({ id: accountAds.id });
      const end = card.endedAt && card.endedAt < until ? card.endedAt : until;
      await tx.insert(adDays).values(
        fictionalDays(result, since, end).map((day) => ({
          workspaceId,
          accountAdId: ad?.id ?? '',
          ...day,
        })),
      );
    }
    await tx
      .update(adAccounts)
      .set({ targetCost: DEMO.account.targetCost, readUntil: until, syncedAt: new Date() })
      .where(eq(adAccounts.id, account.id));
  });
  return true;
}

/** Додає в демо вигадані замовлення: ті самі покупки, частину скасовано, і ще дві чужі мітки. */
export async function addOrders(workspaceId: string): Promise<boolean> {
  if (await crmOf(workspaceId)) return false;
  await linkCrm(workspaceId, { connector: 'Вигадана CRM', tool: 'run_sql', query: SAMPLE_QUERY });
  await inWorkspace(workspaceId, async (tx) => {
    const rows = await tx
      .select({
        ad: adDays.accountAdId,
        day: adDays.day,
        purchases: adDays.purchases,
        landingUrl: accountAds.landingUrl,
        urlTags: accountAds.urlTags,
      })
      .from(adDays)
      .innerJoin(accountAds, eq(accountAds.id, adDays.accountAdId))
      .orderBy(asc(adDays.day));
    const own = [...Map.groupBy(rows, ({ ad }) => ad).values()].flatMap((days) => {
      let bought = 0;
      return days.flatMap(({ day, purchases, ...ad }) => {
        const label = labelOf(ad);
        if (!label || purchases === 0) return [];
        const before = Math.floor(bought / CANCELLED);
        bought += purchases;
        const cancelled = Math.floor(bought / CANCELLED) - before;
        const orders = purchases - cancelled;
        return [{ ...label, day, orders, cancelled, revenue: orders * CHECK }];
      });
    });
    const yesterday = addDays(today(), -1);
    const others = DEMO.otherOrders.map(({ daysAgo, orders, ...other }) => ({
      ...other,
      day: addDays(yesterday, -daysAgo),
      orders,
      revenue: orders * CHECK,
    }));
    await replaceOrders(tx, workspaceId, [...own, ...others]);
    await tx
      .update(crms)
      .set({ currency: 'UAH', syncedAt: new Date() })
      .where(eq(crms.workspaceId, workspaceId));
  });
  return true;
}
