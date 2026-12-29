import type { AdCard } from './ad';
import type { Socials } from './socials';

const simplify = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

type Known = { name: string; domain: string | null; socials: Socials };

/** Шукає бренд за назвою рекламодавця зі знімка: «Shop.UA» і «shop ua» те саме. */
export function matchBrand<T extends Known>(candidates: T[], advertiser: string): T | null {
  const wanted = simplify(advertiser);
  if (!wanted) return null;
  return (
    candidates.find((brand) => {
      const names = [
        brand.name,
        brand.domain,
        brand.domain?.split('.')[0],
        ...Object.values(brand.socials).map((url) => url.split('/').at(-1)),
      ];
      return names.some((name) => name && simplify(name) === wanted);
    }) ?? null
  );
}

/** Рекламодавці, чию рекламу вже збережено, але в списку брендів їх немає. */
export function unknownAdvertisers(
  ads: Pick<AdCard, 'brand' | 'advertiser'>[],
): { name: string; ads: number }[] {
  const found = new Map<string, { name: string; ads: number }>();
  for (const { brand, advertiser } of ads) {
    if (brand || !advertiser) continue;
    const key = simplify(advertiser);
    const known = found.get(key);
    if (known) known.ads += 1;
    else if (key) found.set(key, { name: advertiser, ads: 1 });
  }
  return [...found.values()].sort((a, b) => b.ads - a.ads);
}
