import { addDays, type IsoDate } from './time';

/**
 * Яке оголошення привело замовлення. Оголошення веде на сайт із мітками utm, сайт передає їх у CRM,
 * і за ними замовлення повертається до свого креативу.
 */

export type Label = { source: string; medium: string; campaign: string; content: string };

const FIELDS = ['source', 'medium', 'campaign', 'content'] as const satisfies (keyof Label)[];

export type Tagged = { urlTags: string | null; landingUrl: string | null };
type Named = { id: string; name: string; campaign: string };

/** null, якщо оголошення веде на сайт без міток: його замовлень CRM не впізнає. */
export function labelOf({ urlTags, landingUrl }: Tagged): Label | null {
  // Параметри оголошення Meta дописує до адреси, тож вони важливіші за ті, що вже в ній.
  const query = landingUrl?.split('#')[0]?.split('?')[1];
  const tags = [urlTags, query].map((text) => new URLSearchParams(text ?? ''));
  const value = (field: keyof Label) =>
    tags.map((params) => params.get(`utm_${field}`)?.trim()).find(Boolean) ?? '';
  const label = {
    source: value('source'),
    medium: value('medium'),
    campaign: value('campaign'),
    content: value('content'),
  };
  return FIELDS.some((field) => label[field]) ? label : null;
}

/** Назви, які Meta підставляє в мітку сама. Решти {{…}} наперед не знаємо. */
const namesOf = ({ id, name, campaign }: Named) =>
  new Map([
    ['ad.id', id],
    ['ad.name', name],
    ['campaign.name', campaign],
  ]);

/** Мітка кампанії, як її побачить CRM. null, якщо її немає або її знає лише Meta. */
export function campaignTag(ad: Tagged & Named): string | null {
  const names = namesOf(ad);
  const tag = labelOf(ad)?.campaign.replace(
    /\{\{(.+?)\}\}/g,
    (whole, name: string) => names.get(name) ?? whole,
  );
  return tag && !tag.includes('{{') ? tag : null;
}

/** Регістр і пробіли по краях дорогою до CRM губляться. */
const plain = (text: string) => text.normalize().trim().toLowerCase();
const literal = (text: string) => text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
const lineOf = (label: Label) => FIELDS.map((field) => plain(label[field])).join('\n');

/** Які мітки замовлень підходять оголошенню. Невідома підстановка може бути будь-чим. */
function patternOf(label: Label, ad: Named): RegExp {
  const names = namesOf(ad);
  const pieces = lineOf(label).split(/\{\{(.+?)\}\}/);
  const pattern = pieces.map((piece, index) => {
    if (index % 2 === 0) return literal(piece);
    const name = names.get(piece);
    return name === undefined ? '.*' : literal(plain(name));
  });
  return new RegExp(`^${pattern.join('')}$`);
}

export type Carrier = Named &
  Tagged & {
    /** Наш номер оголошення та його файла. */
    key: string;
    creativeId: string;
    /** Попередні мітки, від найдавнішої: до якого дня включно оголошення крутилося з ними. */
    past: (Tagged & { until: IsoDate })[];
    days: { day: IsoDate; purchases: number; clicks: number }[];
  };

const FOREVER: IsoDate = '9999-12-31';

/** Коли з якою міткою крутилося оголошення. День заміни належить обом міткам. */
function runsOf(ad: Carrier) {
  const all = [...ad.past, { urlTags: ad.urlTags, landingUrl: ad.landingUrl, until: FOREVER }];
  return all.flatMap((run) => {
    const label = labelOf(run);
    const since = all.findLast(({ until }) => until < run.until)?.until ?? '';
    return label ? [{ pattern: patternOf(label, ad), since, until: run.until }] : [];
  });
}

/** За тиждень видно, хто приводить покупців зараз, а замовити можуть і за місяць після кліку. */
const SPANS = [7, 28];

export type Share = {
  order: string;
  ad: string;
  share: number;
  /** Мітку мають різні файли, тож частка порахована, а не відома. */
  split: boolean;
};

/**
 * Знаходить, які оголошення привели замовлення. Замовлення без пари не повертаємо: його привела
 * інша реклама.
 */
export function shareOrders(
  ads: Carrier[],
  orders: (Label & { id: string; day: IsoDate })[],
): Share[] {
  const carriers = ads.map((ad) => ({ ad, runs: runsOf(ad) }));
  return [...Map.groupBy(orders, lineOf)].flatMap(([label, group]) => {
    const own = carriers.flatMap(({ ad, runs }) => {
      const fitting = runs.filter(({ pattern }) => pattern.test(label));
      const days = ad.days.filter(({ day }) =>
        fitting.some(({ since, until }) => since <= day && day <= until),
      );
      return days.length > 0 ? [{ ad, days }] : [];
    });
    return group.flatMap(({ id, day }) => {
      const weighed = weigh(own, day);
      const split = new Set(weighed.map(({ ad }) => ad.creativeId)).size > 1;
      return weighed.map(({ ad, share }) => ({ order: id, ad: ad.key, share, split }));
    });
  });
}

/**
 * Одну мітку часто мають кілька оголошень. Замовлення ділимо між ними так, як покупки рахує Meta.
 * Доки покупок мало, зважаємо й на кліки: усі разом вони важать як одна покупка.
 */
function weigh(carriers: { ad: Carrier; days: Carrier['days'] }[], until: IsoDate) {
  for (const span of SPANS) {
    const since = addDays(until, 1 - span);
    const active = carriers.flatMap(({ ad, days }) => {
      const recent = days.filter(({ day }) => since <= day && day <= until);
      const sum = (name: 'purchases' | 'clicks') =>
        recent.reduce((total, day) => total + day[name], 0);
      return recent.length > 0 ? [{ ad, purchases: sum('purchases'), clicks: sum('clicks') }] : [];
    });
    if (active.length === 0) continue;
    const clicks = active.reduce((sum, one) => sum + one.clicks, 0);
    const purchases = active.reduce((sum, one) => sum + one.purchases, 0);
    return active
      .map(({ ad, ...own }) => ({
        ad,
        share:
          (own.purchases + (clicks > 0 ? own.clicks / clicks : 1 / active.length)) /
          (purchases + 1),
      }))
      .filter(({ share }) => share > 0);
  }
  return [];
}
