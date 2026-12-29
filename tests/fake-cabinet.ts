import { addDays, type IsoDate, today } from '@/domain/time';
import type { Call } from './fake-connectors';

/**
 * Вигаданий рекламний кабінет і CRM при ньому. Відповідають так само, як справжні, разом з їхніми
 * незручностями.
 */

export const ago = (days: number) => addDays(today(), -days);

type Numbers = { spend?: number; impressions?: number; purchases?: number; revenue?: number };
type FakeAd = {
  id: string;
  creative: string;
  name?: string;
  campaign?: string;
  status?: string;
  /** Скільки днів тому створено й що було в кожен день показу: ключ теж «днів тому». */
  created?: number;
  days: Record<number, Numbers>;
};

type Cabinet = {
  ads: FakeAd[];
  creatives: Record<string, object>;
  /** Обкладинки відео за номером наповнення. */
  covers: Record<string, string | null>;
  images: string[];
  /** Витрати, яких не видно в жодному оголошенні. */
  hidden: number;
  pageSize: number;
  /** Заміни наповнення: якого дня, рахуючи назад, і яке було до того. */
  swaps: { ad: string; days: number; from: string }[];
  /** Що поверне запит до CRM. */
  orders: object[];
};

export const cabinet = {} as Cabinet;

export const resetCabinet = () =>
  Object.assign(cabinet, {
    ads: [
      {
        id: '70001',
        name: 'Кружка на столі',
        creative: '80001',
        days: { 40: { spend: 30 }, 3: { spend: 20, purchases: 2, revenue: 60 }, 1: { spend: 10 } },
      },
      {
        id: '70002',
        name: 'Кружка для подорожей',
        creative: '80002',
        status: 'PAUSED',
        days: { 60: { spend: 5 }, 50: { spend: 3, purchases: 1, revenue: 25 } },
      },
      // Сьогоднішній день ще триває, тож до бази він не потрапляє.
      { id: '70003', creative: '80003', days: { 0: { spend: 1 } } },
    ],
    creatives: {
      80001: image('aaa'),
      80002: image('aaa', { asset_feed_spec: { images: [{ hash: 'aaa' }] }, title: 'Інша назва' }),
      80003: image('ccc'),
    },
    covers: {},
    images: ['aaa', 'bbb', 'ccc'],
    hidden: 0,
    pageSize: 500,
    swaps: [],
    orders: [],
  } satisfies Cabinet);

export const image = (hash: string, more = {}) => ({
  asset_feed_spec: {
    images: [{ hash }, { hash: `${hash}-story` }],
    titles: [{ text: 'Термокружка −20%' }],
    bodies: [{ text: 'Тримає тепло 8 годин' }],
    link_urls: [{ website_url: 'https://shop.example/kruzhka' }],
  },
  url_tags: 'utm_campaign=kruzhka',
  ...more,
});

const money = (value: number) =>
  value ? { value: value.toFixed(2), unit: 'USD', formatted: `$${value}` } : null;
const text = (value = 0) => (value ? String(value) : null);
const entities = (rows: object[], next?: string) =>
  JSON.stringify({ ad_entities: JSON.stringify(rows), pagination: { next_cursor: next ?? null } });

const spendOf = (ad: FakeAd, since: IsoDate, until: IsoDate) =>
  Object.entries(ad.days)
    .filter(([days]) => ago(Number(days)) >= since && ago(Number(days)) <= until)
    .reduce((sum, [, { spend = 0 }]) => sum + spend, 0);

function entitiesFor(input: Record<string, unknown>): string {
  const range = typeof input.time_range === 'string' ? JSON.parse(input.time_range) : null;
  const { since, until } = range ?? { since: '2000-01-01', until: today() };
  if (input.level === 'ad_account') {
    const spent = cabinet.ads.reduce((sum, ad) => sum + spendOf(ad, since, until), cabinet.hidden);
    return entities([{ id: input.ad_account_id, amount_spent: money(spent) }]);
  }
  if (Array.isArray(input.object_ids)) {
    const ids = input.object_ids;
    const rows = cabinet.ads
      .filter((ad) => ids.includes(ad.id))
      .flatMap((ad) =>
        Object.entries(ad.days).map(([days, numbers]) => ({
          id: ad.id,
          date_start: ago(Number(days)),
          amount_spent: money(numbers.spend ?? 0),
          impressions: text(numbers.impressions ?? (numbers.spend ?? 0) * 100),
          link_click: text(numbers.spend),
          omni_purchase: text(numbers.purchases),
          omni_purchase_values: money(numbers.revenue ?? 0),
          video_play_actions: null,
          video_thruplay_watched_actions: null,
        })),
      )
      .filter((row) => row.date_start >= since && row.date_start <= until);
    // Так і в справжньої Meta: зайві рядки зникають без жодної згадки.
    return entities(rows.slice(0, Number(input.limit ?? 200)));
  }
  const listed = cabinet.ads
    .map((ad) => ({ ad, spent: spendOf(ad, since, until) }))
    .filter(({ spent }) => spent > 0)
    .sort((a, b) => b.spent - a.spent);
  const start = Number(input.cursor ?? 0);
  const end = start + cabinet.pageSize;
  return entities(
    listed.slice(start, end).map(({ ad, spent }) => ({
      id: ad.id,
      name: ad.name ?? `Оголошення ${ad.id}`,
      campaign_name: ad.campaign ?? 'Кружки',
      objective: 'OUTCOME_SALES',
      effective_status: ad.status ?? 'ACTIVE',
      creative_id: ad.creative,
      created_time: `${ago(ad.created ?? Math.max(...Object.keys(ad.days).map(Number)))}T09:00:00+0200`,
      amount_spent: money(spent),
    })),
    end < listed.length ? String(end) : undefined,
  );
}

/** «12/23/2026 at 10:38 AM»: так Meta пише час у журналі. */
const logTime = (day: IsoDate) => {
  const [year, month, date] = day.split('-').map(Number);
  return `${month}/${date}/${year} at 10:38\u202fAM`;
};

function logFor(input: Record<string, unknown>): string {
  const entry = { event_type: 'Ad updated', actor_name: 'Хтось', application_name: 'Ads Manager' };
  const status = { old_value: 'Active', new_value: 'Inactive' };
  const rows = cabinet.swaps
    .filter(({ days }) => ago(days) >= String(input.start_time).slice(0, 10))
    .flatMap(({ ad, days, from }) => {
      const swap = { old_value: [from], new_value: ['80999'] };
      return [swap, status].map((change) => ({
        ...entry,
        object_id: ad,
        datetime: logTime(ago(days)),
        extra_data: JSON.stringify(change),
      }));
    });
  return JSON.stringify({ result: JSON.stringify(rows) });
}

export function answer({ server, tool, input }: Call): string {
  if (server !== 'meta-ads') return JSON.stringify({ columns: ['t'], rows: [[cabinet.orders]] });
  if (tool === 'ads_account_get_activity_logs') return logFor(input);
  if (tool === 'ads_get_ad_entities') return entitiesFor(input);
  if (tool === 'ads_get_creatives') {
    const ids = input.creative_ids as string[];
    return JSON.stringify({ ad_creatives: ids.map((id) => ({ id, ...cabinet.creatives[id] })) });
  }
  if (tool === 'ads_get_ad_preview') {
    const hash = cabinet.covers[String(input.creative_id)];
    return JSON.stringify({
      creative: { id: input.creative_id, ...(hash && { image_hash: hash }) },
    });
  }
  if (tool === 'ads_get_ad_images') {
    const hashes = (input.hashes as string[]).filter((hash) => cabinet.images.includes(hash));
    return JSON.stringify({ ad_images: hashes.map((hash) => ({ hash, url: `https://${hash}` })) });
  }
  throw new Error(`Неочікуваний виклик ${tool}`);
}
