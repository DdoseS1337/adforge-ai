import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import { type Label, shareOrders } from '@/domain/labels';
import type { OrderDay } from '@/domain/orders';
import { inParts } from '@/domain/parts';
import type { IsoDate } from '@/domain/time';
import { inWorkspace, type Tx } from './db';
import { accountAds, adDays, orderDays, orderShares, pastLabels } from './schema';

/** Замовлення, прочитані з CRM, і оголошення, які їх привели. */

/** За один запит база приймає обмежену кількість значень. */
const ROWS_AT_ONCE = 1000;

/**
 * Замінює всі замовлення простору: скасувати могли й давнє, тож частинами їх не оновити. Повертає
 * лише ті, для яких знайшлося оголошення.
 */
export async function replaceOrders(tx: Tx, workspaceId: string, days: OrderDay[]) {
  await tx.delete(orderDays).where(eq(orderDays.workspaceId, workspaceId));
  const rows = days.map((day) => ({ id: randomUUID(), workspaceId, ...day }));
  for (const part of inParts(rows, ROWS_AT_ONCE)) await tx.insert(orderDays).values(part);
  const matched = await matchOrders(tx, workspaceId);
  return rows.filter(({ id }) => matched.has(id));
}

/** Наново розкладає збережені замовлення по оголошеннях. Повертає номери тих, що знайшли своє. */
export async function matchOrders(tx: Tx, workspaceId: string): Promise<Set<string>> {
  const orders = await tx.select().from(orderDays);
  const ads = await tx.select().from(accountAds);
  const past = Map.groupBy(
    await tx.select().from(pastLabels).orderBy(asc(pastLabels.until)),
    (label) => label.accountAdId,
  );
  const days = Map.groupBy(
    await tx
      .select({
        ad: adDays.accountAdId,
        day: adDays.day,
        purchases: adDays.purchases,
        clicks: adDays.clicks,
      })
      .from(adDays),
    ({ ad }) => ad,
  );

  const shares = shareOrders(
    ads.map((ad) => ({
      key: ad.id,
      creativeId: ad.creativeId,
      id: ad.externalId,
      name: ad.name,
      campaign: ad.campaign,
      landingUrl: ad.landingUrl,
      urlTags: ad.urlTags,
      past: past.get(ad.id) ?? [],
      days: days.get(ad.id) ?? [],
    })),
    orders,
  );
  await tx.delete(orderShares).where(eq(orderShares.workspaceId, workspaceId));
  for (const part of inParts(shares, ROWS_AT_ONCE)) {
    await tx.insert(orderShares).values(
      part.map(({ order, ad, share, split }) => ({
        workspaceId,
        orderDayId: order,
        accountAdId: ad,
        share,
        split,
      })),
    );
  }
  return new Set(shares.map(({ order }) => order));
}

export type OtherOrders = Label & { orders: number; cancelled: number; last: IsoDate };

/** Замовлення з мітками, яких у підключених кабінетах немає: їх привела інша реклама. */
export function listOtherOrders(workspaceId: string): Promise<OtherOrders[]> {
  const { source, medium, campaign, content } = orderDays;
  const sum = sql<number>`sum(${orderDays.orders})::float8`;
  return inWorkspace(workspaceId, (tx) =>
    tx
      .select({
        source,
        medium,
        campaign,
        content,
        orders: sum,
        cancelled: sql<number>`sum(${orderDays.cancelled})::float8`,
        last: sql<IsoDate>`max(${orderDays.day})::text`,
      })
      .from(orderDays)
      .leftJoin(
        orderShares,
        and(
          eq(orderShares.workspaceId, orderDays.workspaceId),
          eq(orderShares.orderDayId, orderDays.id),
        ),
      )
      .where(isNull(orderShares.orderDayId))
      .groupBy(source, medium, campaign, content)
      .orderBy(desc(sum), asc(campaign)),
  );
}
