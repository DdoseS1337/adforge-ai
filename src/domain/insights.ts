import type { AdCard } from './ad';
import { COMPARED_DIMENSIONS, type Dimension, type Tags, valueLabel } from './taxonomy';
import { daysBetween, type IsoDate, LONG_RUN_DAYS } from './time';

export type BrandKind = 'own' | 'competitor';

export type InsightAd = Pick<AdCard, 'id' | 'no' | 'brand' | 'days'> & { tags: Tags };

export type InsightBrand = { id: string; name: string; kind: BrandKind };

export type MatrixCell = { ads: number; long: number };
export type MatrixRow = {
  value: string;
  label: string;
  cells: Record<string, MatrixCell>;
  ads: number;
  long: number;
};
export type Matrix = { columns: (InsightBrand & { ads: number })[]; rows: MatrixRow[] };

export type Gap = {
  dimension: Dimension;
  value: string;
  label: string;
  brands: string[];
  ads: number;
  long: number;
  adIds: string[];
};

/** Менше оголошень не дає побачити звичку бренду, лише випадковість. */
export const MIN_OWN_ADS = 3;
export const MIN_ADS_FOR_PATTERNS = 10;

const isLong = (ad: InsightAd) => ad.days !== null && ad.days >= LONG_RUN_DAYS;

function byWeight(a: { long: number; ads: number }, b: { long: number; ads: number }) {
  return b.long - a.long || b.ads - a.ads;
}

export function buildMatrix(
  ads: InsightAd[],
  brands: InsightBrand[],
  dimension: Dimension,
): Matrix {
  const rows = new Map<string, MatrixRow>();
  const perBrand = new Map<string, number>();

  for (const ad of ads) {
    const value = ad.tags[dimension];
    if (!value || !ad.brand) continue;
    const brandId = ad.brand.id;
    perBrand.set(brandId, (perBrand.get(brandId) ?? 0) + 1);

    let row = rows.get(value);
    if (!row) {
      row = { value, label: valueLabel(dimension, value), cells: {}, ads: 0, long: 0 };
      rows.set(value, row);
    }
    let cell = row.cells[brandId];
    if (!cell) {
      cell = { ads: 0, long: 0 };
      row.cells[brandId] = cell;
    }
    const long = isLong(ad) ? 1 : 0;
    cell.ads += 1;
    cell.long += long;
    row.ads += 1;
    row.long += long;
  }

  const columns = brands
    .filter((brand) => perBrand.has(brand.id))
    .map((brand) => ({ ...brand, ads: perBrand.get(brand.id) ?? 0 }))
    .sort((a, b) => (a.kind === b.kind ? b.ads - a.ads : a.kind === 'own' ? -1 : 1));

  return { columns, rows: [...rows.values()].sort(byWeight) };
}

/**
 * Прогалина: прийом, яким користуються щонайменше два конкуренти й жодного разу ми.
 * Один конкурент може помилятися, двоє незалежних уже натяк.
 */
export function findGaps(ads: InsightAd[]): Gap[] {
  const own = ads.filter((ad) => ad.brand?.kind === 'own');
  if (own.length < MIN_OWN_ADS) return [];

  const gaps = new Map<string, Gap & { brandIds: Set<string> }>();
  for (const ad of ads) {
    const { brand } = ad;
    if (brand?.kind !== 'competitor') continue;

    for (const dimension of COMPARED_DIMENSIONS) {
      const value = ad.tags[dimension];
      if (!value || value === 'none') continue;
      if (own.some((ownAd) => ownAd.tags[dimension] === value)) continue;

      const key = `${dimension}:${value}`;
      let gap = gaps.get(key);
      if (!gap) {
        gap = {
          dimension,
          value,
          label: valueLabel(dimension, value),
          brands: [],
          brandIds: new Set(),
          ads: 0,
          long: 0,
          adIds: [],
        };
        gaps.set(key, gap);
      }
      if (!gap.brandIds.has(brand.id)) {
        gap.brandIds.add(brand.id);
        gap.brands.push(brand.name);
      }
      gap.ads += 1;
      gap.long += isLong(ad) ? 1 : 0;
      gap.adIds.push(ad.id);
    }
  }

  return [...gaps.values()]
    .filter((gap) => gap.brandIds.size >= 2)
    .sort((a, b) => b.brandIds.size - a.brandIds.size || byWeight(a, b))
    .map(({ brandIds: _, ...gap }) => gap);
}

/** За скільки днів показуємо новинки конкурентів. */
export const FRESH_DAYS = 7;

export type Insights = {
  total: number;
  analyzed: number;
  /** Реклама з відомою датою початку: без неї не видно, скільки вона тримається. */
  dated: number;
  own: number;
  longest: AdCard[];
  gaps: (Gap & { examples: AdCard[] })[];
  matrices: { dimension: Dimension; matrix: Matrix }[];
  fresh: AdCard[];
  offers: AdCard[];
};

export function summarize(ads: AdCard[], brands: InsightBrand[], now: IsoDate): Insights {
  const analyzed = ads.filter((ad) => ad.analyzed);
  const theirs = ads.filter((ad) => ad.brand?.kind !== 'own');
  const byId = new Map(ads.map((ad) => [ad.id, ad]));
  const byDays = (a: AdCard, b: AdCard) => (b.days ?? -1) - (a.days ?? -1) || b.no - a.no;

  return {
    total: ads.length,
    analyzed: analyzed.length,
    dated: ads.filter((ad) => ad.days !== null).length,
    own: analyzed.length - analyzed.filter((ad) => ad.brand?.kind !== 'own').length,
    longest: theirs.filter(isLong).sort(byDays).slice(0, 12),
    gaps: findGaps(analyzed).map((gap) => ({
      ...gap,
      examples: gap.adIds
        .flatMap((id) => byId.get(id) ?? [])
        .sort(byDays)
        .slice(0, 5),
    })),
    matrices: COMPARED_DIMENSIONS.map((dimension) => ({
      dimension,
      matrix: buildMatrix(analyzed, brands, dimension),
    })),
    fresh: theirs
      .filter((ad) => daysBetween(ad.startedAt ?? ad.addedAt, now) <= FRESH_DAYS)
      .sort((a, b) => b.no - a.no),
    offers: theirs.filter((ad) => ad.offer && ad.endedAt === null).sort(byDays),
  };
}
