import { eq, sql } from 'drizzle-orm';
import { readSwaps } from '@/domain/meta-account';
import { inParts } from '@/domain/parts';
import { addDays, type IsoDate } from '@/domain/time';
import { FILES_AT_ONCE, filesOf } from './account';
import { inWorkspace } from './db';
import { askAllPages, askMeta } from './meta';
import { type AdAccount, accountAds, adAccounts, adDays, creatives, pastLabels } from './schema';

const CHANGES_PER_PAGE = 1000;
/** Кілька останніх днів перечитуємо: день у журналі рахується за часом кабінету, а не за нашим. */
const OVERLAP_DAYS = 2;

/**
 * Дізнається, з якими мітками оголошення крутилося раніше. Разом із наповненням в оголошенні
 * міняють і мітку, а в CRM старі замовлення лежать під старою. День заміни є лише в журналі кабінету.
 */
export async function readPastLabels(workspaceId: string, account: AdAccount) {
  const { ads, known } = await inWorkspace(workspaceId, async (tx) => ({
    ads: await tx
      .select({
        id: accountAds.id,
        externalId: accountAds.externalId,
        first: sql<IsoDate | null>`min(${adDays.day})::text`,
      })
      .from(accountAds)
      .innerJoin(creatives, eq(creatives.id, accountAds.creativeId))
      .leftJoin(adDays, eq(adDays.accountAdId, accountAds.id))
      .where(eq(creatives.accountId, account.id))
      .groupBy(accountAds.id),
    known: await tx.select().from(pastLabels),
  }));
  const first = ads
    .flatMap((ad) => ad.first ?? [])
    .sort()
    .at(0);
  if (!first) return;

  const swaps = await askAllPages((next) => ({
    tool: 'ads_account_get_activity_logs',
    input: {
      ad_account_id: account.externalId,
      event_category: 'ad',
      start_time: `${addDays(account.labelsReadUntil ?? first, -OVERLAP_DAYS)}T00:00:00Z`,
      limit: CHANGES_PER_PAGE,
      ...next,
    },
    read: readSwaps,
  }));
  const ids = new Map(ads.map(({ id, externalId }) => [externalId, id]));
  const fresh = swaps.flatMap(({ adId, until, creativeId }) => {
    const accountAdId = ids.get(adId);
    const isKnown = known.some(
      (label) =>
        label.accountAdId === accountAdId &&
        label.until === until &&
        label.metaCreativeId === creativeId,
    );
    return accountAdId && !isKnown ? [{ accountAdId, until, metaCreativeId: creativeId }] : [];
  });

  const wanted = [...new Set(fresh.map(({ metaCreativeId }) => metaCreativeId))];
  const answers = await askMeta(inParts(wanted, FILES_AT_ONCE).map(filesOf));
  // Наповнення, якого Meta вже не має, у відповіді просто немає: тоді вважаємо, що мітка не мінялась.
  const files = new Map(answers.flatMap((list) => list ?? []).map((file) => [file.id, file]));
  const labels = fresh.flatMap((swap) => {
    const file = files.get(swap.metaCreativeId);
    return file
      ? [{ workspaceId, ...swap, landingUrl: file.landingUrl, urlTags: file.urlTags }]
      : [];
  });

  await inWorkspace(workspaceId, async (tx) => {
    if (labels.length > 0) await tx.insert(pastLabels).values(labels).onConflictDoNothing();
    if (answers.includes(null)) return;
    await tx
      .update(adAccounts)
      .set({ labelsReadUntil: account.readUntil })
      .where(eq(adAccounts.id, account.id));
  });
  if (answers.includes(null)) throw new Error('Meta не віддала всіх старих міток.');
}
