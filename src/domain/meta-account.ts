import * as z from 'zod';
import type { AdTotals, CreativeKind } from './results';
import { daysBetween, type IsoDate, today } from './time';

/**
 * Відповіді рекламного кабінету Meta. Якщо хоч один рядок не схожий на очікуваний, вся відповідь
 * вважається непрочитаною: пропущений рядок тихо зіпсував би суми.
 */

const adNumber = z.string().regex(/^\d{5,20}$/);

/** Числа приходять рядками, а замість нуля буває null. */
const count = z
  .union([z.string(), z.number()])
  .nullish()
  .transform((value) => Number(value ?? 0))
  .pipe(z.number().nonnegative())
  .transform(Math.round);

const amount = z
  .object({ value: z.union([z.string(), z.number()]) })
  .nullish()
  .transform((money) => Number(money?.value ?? 0))
  .pipe(z.number().nonnegative());

const json = z.string().transform((text, context) => {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    context.addIssue('Це не JSON');
    return z.NEVER;
  }
});

/** null, якщо відповідь не така, як очікували: наприклад, це текст помилки. */
const reader =
  <T>(schema: z.ZodType<T>) =>
  (text: string): T | null =>
    json.pipe(schema).safeParse(text).data ?? null;

/** Рядки кабінету лежать рядком JSON усередині JSON, а довгий список розбито на сторінки. */
const page = <T>(row: z.ZodType<T>) =>
  z
    .object({
      ad_entities: json.pipe(z.array(row)),
      pagination: z.object({ next_cursor: z.string().nullish() }).nullish(),
    })
    .transform(({ ad_entities: rows, pagination }) => ({
      rows,
      next: pagination?.next_cursor || null,
    }));

export type Page<T> = { rows: T[]; next: string | null };

export type MetaAccount = {
  id: string;
  name: string;
  owner: string;
  currency: string;
  /** Чому Meta не дає його читати. null, якщо дає. */
  closed: string | null;
};

export const readAccounts = reader<Page<MetaAccount>>(
  z
    .object({
      next_cursor: z.string().nullish(),
      ad_accounts: z.array(
        z.object({
          ad_account_id: adNumber,
          ad_account_name: z.string(),
          business_name: z.string().nullish(),
          currency: z.string().regex(/^[A-Z]{3}$/),
          is_queryable: z.boolean(),
          not_queryable_reason: z.string().nullish(),
        }),
      ),
    })
    .transform(({ ad_accounts: accounts, next_cursor: next }) => ({
      rows: accounts.map((account) => ({
        id: account.ad_account_id,
        name: account.ad_account_name,
        owner: account.business_name ?? '',
        currency: account.currency,
        closed: account.is_queryable
          ? null
          : (account.not_queryable_reason ?? 'Meta не дає доступу'),
      })),
      next: next || null,
    })),
);

export type MetaAd = {
  id: string;
  name: string;
  campaign: string;
  objective: string;
  status: string;
  creativeId: string;
  createdOn: IsoDate;
  /** Витрати за весь час: за ними звіряємо, чи прочитано всю історію. */
  spend: number;
};

export const AD_FIELDS = [
  'id',
  'name',
  'campaign_name',
  'objective',
  'effective_status',
  'creative_id',
  'created_time',
  'amount_spent',
];

export const readAds = reader<Page<MetaAd>>(
  page(
    z
      .object({
        id: adNumber,
        name: z.string(),
        campaign_name: z.string().nullish(),
        objective: z.string().nullish(),
        effective_status: z.string(),
        creative_id: adNumber,
        created_time: z.string().refine((time) => !Number.isNaN(Date.parse(time))),
        amount_spent: amount,
      })
      .transform((ad) => ({
        id: ad.id,
        name: ad.name,
        campaign: ad.campaign_name ?? '',
        objective: ad.objective ?? '',
        status: ad.effective_status,
        creativeId: ad.creative_id,
        createdOn: today(new Date(ad.created_time)),
        spend: ad.amount_spent,
      })),
  ),
);

export type AdDay = AdTotals & { adId: string; day: IsoDate };

export const DAY_FIELDS = [
  'id',
  'amount_spent',
  'impressions',
  'link_click',
  'omni_purchase',
  'omni_purchase_values',
  'video_play_actions',
  'video_thruplay_watched_actions',
];

/** Продовження тут означає, що Meta віддала не всі дні: така відповідь дала б неправильні суми. */
export const readDays = reader<AdDay[]>(
  page(
    z
      .object({
        id: adNumber,
        date_start: z.iso.date(),
        amount_spent: amount,
        impressions: count,
        link_click: count,
        omni_purchase: count,
        omni_purchase_values: amount,
        video_play_actions: count,
        video_thruplay_watched_actions: count,
      })
      .transform((row) => ({
        adId: row.id,
        day: row.date_start,
        spend: row.amount_spent,
        impressions: row.impressions,
        clicks: row.link_click,
        purchases: row.omni_purchase,
        revenue: row.omni_purchase_values,
        plays: row.video_play_actions,
        thruplays: row.video_thruplay_watched_actions,
      })),
  )
    .refine(({ next }) => next === null)
    .transform(({ rows }) => rows),
);

/** Витрати всього кабінету одним числом. */
export const readSpend = reader<number>(
  page(z.object({ amount_spent: amount }))
    .refine(({ rows }) => rows.length === 1)
    .transform(({ rows }) => rows[0]?.amount_spent ?? 0),
);

const parts = z
  .array(z.object({ text: z.string() }))
  .nullish()
  .transform((list) => list?.[0]?.text ?? null);

export type MetaCreative = {
  id: string;
  /** За цим ключем оголошення з одним файлом сходяться в одну картку. */
  fileKey: string;
  title: string;
  text: string;
  landingUrl: string | null;
  urlTags: string | null;
};

export const CREATIVE_FIELDS = [
  'id',
  'title',
  'body',
  'link_url',
  'url_tags',
  'images',
  'image_hash',
  'video_id',
  'product_set_id',
  'asset_feed_spec',
];

/** У каталозі замість назви стоїть {{product.name}}: товар підставляє Meta. */
const plain = (text: string) => text.replace(/\{\{.*?\}\}/g, '').trim();

export const readCreatives = reader<MetaCreative[]>(
  z
    .object({
      ad_creatives: z.array(
        z.object({
          id: adNumber,
          title: z.string().nullish(),
          body: z.string().nullish(),
          link_url: z.string().nullish(),
          url_tags: z.string().nullish(),
          images: z.array(z.object({ image_hash: z.string() })).nullish(),
          image_hash: z.string().nullish(),
          video_id: z.string().nullish(),
          product_set_id: z.string().nullish(),
          asset_feed_spec: z
            .object({
              images: z.array(z.object({ hash: z.string() })).nullish(),
              videos: z.array(z.object({ video_id: z.string() })).nullish(),
              bodies: parts,
              titles: parts,
              link_urls: z.array(z.object({ website_url: z.string().nullish() })).nullish(),
            })
            .nullish(),
        }),
      ),
    })
    .transform(({ ad_creatives: creatives }) =>
      creatives.map((creative) => {
        const assets = creative.asset_feed_spec;
        const video = creative.video_id ?? assets?.videos?.[0]?.video_id;
        // Перша картинка стоїть у стрічці, решта це той самий макет під сторіс та інші місця.
        const imageHash =
          creative.images?.[0]?.image_hash ?? creative.image_hash ?? assets?.images?.[0]?.hash;
        return {
          id: creative.id,
          fileKey: creative.product_set_id
            ? `set:${creative.product_set_id}`
            : video
              ? `video:${video}`
              : imageHash
                ? `image:${imageHash}`
                : `post:${creative.id}`,
          title: plain(assets?.titles ?? creative.title ?? ''),
          text: plain(assets?.bodies ?? creative.body ?? ''),
          landingUrl: assets?.link_urls?.[0]?.website_url ?? creative.link_url ?? null,
          urlTags: creative.url_tags ?? null,
        };
      }),
    ),
);

/** Відбиток картинки з попереднього перегляду: у відео це обкладинка. hash: null, якщо її немає. */
export const readPreview = reader<{ hash: string | null }>(
  z
    .object({ creative: z.object({ image_hash: z.string().nullish() }) })
    .transform(({ creative }) => ({ hash: creative.image_hash || null })),
);

export const readImages = reader<Map<string, string>>(
  z
    .object({ ad_images: z.array(z.object({ hash: z.string(), url: z.string() })) })
    .transform(({ ad_images: images }) => new Map(images.map(({ hash, url }) => [hash, url]))),
);

/** Наповнення, яке в оголошенні замінили іншим, і день, коли це сталося. */
export type Swap = { adId: string; creativeId: string; until: IsoDate };

/** Журнал пише день за часом кабінету й по-американськи: «12/23/2026 at 10:38 AM». */
const logDay = z
  .string()
  .regex(/^\d{1,2}\/\d{1,2}\/\d{4}\D/)
  .transform((text) => {
    const [month = '', day = '', year = ''] = text.split(/\D/);
    return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  })
  .pipe(z.iso.date());

/** Два номери в журналі має лише заміна наповнення. Решта змін це назви, стани й суми. */
const swapped = json.pipe(
  z.object({ old_value: z.tuple([adNumber]), new_value: z.tuple([adNumber]) }),
);

/** З журналу змін бере лише заміни. Хто їх зробив, не читаємо. */
export const readSwaps = reader<Page<Swap>>(
  z
    .object({
      next_cursor: z.string().nullish(),
      result: json.pipe(
        z.array(
          z.object({
            object_id: z.string().nullish(),
            datetime: logDay,
            extra_data: z.string().nullish(),
          }),
        ),
      ),
    })
    .transform(({ result, next_cursor: next }) => ({
      rows: result.flatMap(({ object_id: adId, datetime: until, extra_data: details }) => {
        const change = swapped.safeParse(details).data;
        return adId && change ? [{ adId, creativeId: change.old_value[0], until }] : [];
      }),
      next: next || null,
    })),
);

/** Що саме крутиться в оголошенні: видно з ключа файла. */
export const kindOf = (fileKey: string): CreativeKind =>
  fileKey.startsWith('set:') ? 'set' : fileKey.startsWith('video:') ? 'video' : 'image';

export type Wanted = { ad: Pick<MetaAd, 'id' | 'createdOn'>; since: IsoDate };

/** Стільки рядків спокійно вміщається в одну відповідь. */
const DAYS_AT_ONCE = 1000;

/**
 * Ділить оголошення на запитання про дні. Коли рядків забагато, Meta мовчки віддає лише частину,
 * тому рахуємо найбільше, скільки їх може бути: по одному на кожен день після запуску.
 */
export function splitByDays<T extends Wanted>(
  wanted: T[],
  until: IsoDate,
): { since: IsoDate; ads: T[] }[] {
  const groups: { since: IsoDate; ads: T[]; days: number }[] = [];
  for (const item of wanted.toSorted((a, b) => a.since.localeCompare(b.since))) {
    const group = groups.at(-1);
    const daysFrom = (since: IsoDate) =>
      daysBetween(since > item.ad.createdOn ? since : item.ad.createdOn, until) + 1;
    if (group && group.days + daysFrom(group.since) <= DAYS_AT_ONCE) {
      group.ads.push(item);
      group.days += daysFrom(group.since);
    } else {
      groups.push({ since: item.since, ads: [item], days: daysFrom(item.since) });
    }
  }
  return groups.map(({ since, ads }) => ({ since, ads }));
}
