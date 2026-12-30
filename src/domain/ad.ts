import type { Analysis } from './analysis';
import type { BrandKind } from './insights';
import type { Source } from './links';
import { DIMENSIONS, type Dimension, isValue, type Tags } from './taxonomy';
import { type IsoDate, LONG_RUN_DAYS } from './time';

export type AdCard = {
  id: string;
  no: number;
  brand: { id: string; name: string; kind: BrandKind } | null;
  source: Source;
  link: string | null;
  externalId: string | null;
  /** Заголовок із бібліотеки реклами. */
  title: string;
  /** Номери однакових оголошень, запущених разом. null: рекламу додали вручну. */
  copies: string[] | null;
  startedAt: IsoDate | null;
  lastSeenAt: IsoDate;
  endedAt: IsoDate | null;
  /** Скільки днів рекламу бачили активною. null, поки невідома дата початку. */
  days: number | null;
  starred: boolean;
  addedAt: IsoDate;
  /** Підключений кабінет, з якого взято нашу рекламу: її дати й витрати знає Meta. */
  accountId: string | null;
  copyText: string;
  note: string;
  cover: { id: string; width: number; height: number } | null;
  hasVideo: boolean;
  tags: Tags;
  analyzed: boolean;
  summary: string | null;
  headline: string | null;
  offer: string | null;
  /** Рекламодавець, якого Claude прочитав на знімку. Може ще не бути серед брендів. */
  advertiser: string | null;
};

/** Чия реклама: бренд зі списку або хоча б назва зі знімка. */
export const ownerName = (ad: Pick<AdCard, 'brand' | 'advertiser'>) =>
  ad.brand?.name ?? ad.advertiser ?? 'Без бренду';

/** Наша реклама: з підключеного кабінету або додана вручну під нашим брендом. */
export const isOurs = ({ accountId, brand }: Pick<AdCard, 'accountId' | 'brand'>) =>
  accountId !== null || brand?.kind === 'own';

/** Чи це реклама з таким номером у бібліотеці: власним або однієї з копій. */
export const hasNumber = (ad: Pick<AdCard, 'externalId' | 'copies'>, number: string) =>
  ad.externalId === number || (ad.copies?.includes(number) ?? false);

/** Розбору ще немає, а розглядати є що: саме посилання Claude нічого не покаже. */
export const awaitsAnalysis = (ad: Pick<AdCard, 'analyzed' | 'cover' | 'copyText'>) =>
  !ad.analyzed && (ad.cover !== null || ad.copyText !== '');

/** Підпис під рекламою: про що вона, а поки не розібрано, то чого бракує. */
export function captionOf(ad: AdCard): string {
  if (ad.analyzed) return ad.headline ?? ad.summary ?? '';
  return awaitsAnalysis(ad) ? 'Ще не розібрано' : 'Чекає на знімок';
}

export type AdMedia = {
  id: string;
  kind: 'image' | 'video' | 'frame';
  timeMs: number | null;
  width: number | null;
  height: number | null;
};

export type AdTag = {
  dimension: Dimension;
  value: string | null;
  evidence: string;
  /** Людина змінила мітку моделі. */
  corrected: boolean;
  modelValue: string | null;
};

export type AdDetail = AdCard & {
  media: AdMedia[];
  tagDetails: AdTag[];
  analysis: Analysis | null;
  analyzedAt: IsoDate | null;
  ideas: { no: number; title: string }[];
};

export type AdFilter = {
  text: string;
  /** Ідентифікатор бренду або 'none' для реклами без бренду. */
  brand: string | null;
  source: Source | null;
  tags: Tags;
  starred: boolean;
  long: boolean;
  unread: boolean;
  sort: 'new' | 'long';
};

export const EMPTY_FILTER: AdFilter = {
  text: '',
  brand: null,
  source: null,
  tags: {},
  starred: false,
  long: false,
  unread: false,
  sort: 'new',
};

type Params = Record<string, string | string[] | undefined>;

/** Фільтр живе в адресі сторінки: її можна надіслати колезі або повернути кнопкою «Назад». */
export function parseFilter(params: Params): AdFilter {
  const one = (name: string) => {
    const value = params[name];
    return (Array.isArray(value) ? value[0] : value)?.trim() || null;
  };
  const source = one('source');
  const tags: Tags = {};
  for (const dimension of DIMENSIONS) {
    const value = one(dimension);
    if (value && isValue(dimension, value)) tags[dimension] = value;
  }
  return {
    text: one('q') ?? '',
    brand: one('brand'),
    source:
      source === 'meta' || source === 'google' || source === 'tiktok' || source === 'other'
        ? source
        : null,
    tags,
    starred: one('starred') === '1',
    long: one('long') === '1',
    unread: one('unread') === '1',
    sort: one('sort') === 'long' ? 'long' : 'new',
  };
}

export function isFiltered(filter: AdFilter): boolean {
  return Boolean(
    filter.text ||
      filter.brand ||
      filter.source ||
      filter.starred ||
      filter.long ||
      filter.unread ||
      Object.keys(filter.tags).length,
  );
}

function matchesText(ad: AdCard, text: string): boolean {
  if (!text) return true;
  const haystack = [
    `к-${String(ad.no).padStart(3, '0')}`,
    ad.brand?.name,
    ad.advertiser,
    ad.title,
    ad.copyText,
    ad.note,
    ad.summary,
    ad.headline,
    ad.offer,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return text
    .toLowerCase()
    .split(/\s+/)
    .every((word) => haystack.includes(word));
}

export function filterAds(ads: AdCard[], filter: AdFilter): AdCard[] {
  const chosen = ads.filter(
    (ad) =>
      (!filter.brand ||
        (filter.brand === 'none' ? ad.brand === null : ad.brand?.id === filter.brand)) &&
      (!filter.source || ad.source === filter.source) &&
      (!filter.starred || ad.starred) &&
      (!filter.unread || !ad.analyzed) &&
      (!filter.long || (ad.days ?? 0) >= LONG_RUN_DAYS) &&
      Object.entries(filter.tags).every(
        ([dimension, value]) => ad.tags[dimension as Dimension] === value,
      ) &&
      matchesText(ad, filter.text),
  );
  return filter.sort === 'long'
    ? chosen.sort((a, b) => (b.days ?? -1) - (a.days ?? -1) || b.no - a.no)
    : chosen.sort((a, b) => b.no - a.no);
}
