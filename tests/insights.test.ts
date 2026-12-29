import { describe, expect, it } from 'vitest';
import { buildMatrix, findGaps, summarize } from '@/domain/insights';
import { sampleAd } from './helpers';

const own = { id: 'own', name: 'Наш', kind: 'own' } as const;
const first = { id: 'a', name: 'Перший', kind: 'competitor' } as const;
const second = { id: 'b', name: 'Другий', kind: 'competitor' } as const;
const ownAds = [1, 2, 3].map(() => sampleAd({ brand: own, tags: { proof: 'none' } }));

describe('чого немає в нас', () => {
  const review = (brand: typeof first | typeof second, days: number | null = null) =>
    sampleAd({ brand, days, tags: { proof: 'review' } });

  it('прогалина це прийом двох конкурентів, якого в нас не було', () => {
    const gaps = findGaps([...ownAds, review(first, 45), review(second)]);
    expect(gaps).toMatchObject([
      { dimension: 'proof', value: 'review', brands: ['Перший', 'Другий'], ads: 2, long: 1 },
    ]);
  });

  it('одного конкурента замало', () => {
    expect(findGaps([...ownAds, review(first), review(first)])).toEqual([]);
  });

  it('якщо прийом у нас уже є, це не прогалина', () => {
    const ours = sampleAd({ brand: own, tags: { proof: 'review' } });
    expect(findGaps([...ownAds, ours, review(first), review(second)])).toEqual([]);
  });

  it('мовчить, поки нашої реклами замало для порівняння', () => {
    expect(findGaps([...ownAds.slice(0, 2), review(first), review(second)])).toEqual([]);
  });

  it('відсутність доказу не радить як прийом', () => {
    const plain = [1, 2, 3].map(() => sampleAd({ brand: own, tags: { proof: 'test' } }));
    const none = [first, second].map((brand) => sampleAd({ brand, tags: { proof: 'none' } }));
    expect(findGaps([...plain, ...none])).toEqual([]);
  });
});

it('таблиця ставить наш бренд першим і рахує довгі покази', () => {
  const matrix = buildMatrix(
    [
      sampleAd({ brand: first, days: 40, tags: { angle: 'money' } }),
      sampleAd({ brand: first, days: 5, tags: { angle: 'money' } }),
      sampleAd({ brand: own, days: null, tags: { angle: 'comfort' } }),
      sampleAd({ brand: null, days: 90, tags: { angle: 'time' } }),
    ],
    [first, second, own],
    'angle',
  );
  expect(matrix.columns.map((column) => [column.name, column.ads])).toEqual([
    ['Наш', 1],
    ['Перший', 2],
  ]);
  expect(matrix.rows.map((row) => row.value)).toEqual(['money', 'comfort']);
  expect(matrix.rows[0]?.cells).toEqual({ a: { ads: 2, long: 1 } });
});

it('зведення не змішує нашу рекламу з чужою', () => {
  const now = '2026-12-28';
  const theirsLong = sampleAd({ brand: first, days: 45, offer: '−10 %' });
  const theirsFresh = sampleAd({ brand: second, startedAt: '2026-12-25', days: 3 });
  const theirsGone = sampleAd({ brand: second, endedAt: '2026-12-01', days: 12, offer: '−50 %' });
  const oursLong = sampleAd({ brand: own, days: 80, offer: '−15 %' });
  const unread = sampleAd({ brand: first, analyzed: false });

  const result = summarize(
    [theirsLong, theirsFresh, theirsGone, oursLong, unread],
    [own, first, second],
    now,
  );
  expect(result).toMatchObject({ total: 5, analyzed: 4, dated: 4, own: 1 });
  expect(result.longest).toEqual([theirsLong]);
  expect(result.fresh).toEqual([theirsFresh]);
  expect(result.offers).toEqual([theirsLong]);
});
