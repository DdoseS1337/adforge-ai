import { describe, expect, it } from 'vitest';
import { awaitsAnalysis, EMPTY_FILTER, filterAds, isFiltered, parseFilter } from '@/domain/ad';
import { sampleAd } from './helpers';

const north = { id: 'n', name: 'Північ', kind: 'competitor' } as const;
const mug = sampleAd({ no: 7, brand: north, days: 40, headline: 'Кава чи чай?' });
const flask = sampleAd({ no: 12, days: 3, starred: true, tags: { angle: 'money' } });
const unread = sampleAd({ no: 13, analyzed: false, copyText: 'Знижка на термос' });
const all = [mug, flask, unread];

const numbers = (params: Record<string, string>) =>
  filterAds(all, parseFilter(params)).map((ad) => ad.no);

describe('фільтр з адреси', () => {
  it('порожня адреса показує все, найновіше перше', () => {
    expect(parseFilter({})).toEqual(EMPTY_FILTER);
    expect(isFiltered(parseFilter({ sort: 'long' }))).toBe(false);
    expect(numbers({})).toEqual([13, 12, 7]);
  });

  it.each([
    [{ q: 'ЧАЙ' }, [7]],
    [{ q: 'к-012' }, [12]],
    [{ q: 'термос знижка' }, [13]],
    [{ brand: 'n' }, [7]],
    [{ brand: 'none' }, [13, 12]],
    [{ starred: '1' }, [12]],
    [{ long: '1' }, [7]],
    [{ unread: '1' }, [13]],
    [{ angle: 'money' }, [12]],
    [{ sort: 'long' }, [7, 12, 13]],
    [{ source: 'tiktok' }, []],
  ])('%o → %o', (params, expected) => expect(numbers(params)).toEqual(expected));

  it('незнайомі значення не ламають дошку', () => {
    expect(parseFilter({ angle: 'вигадане', source: 'radio', sort: 'x' })).toEqual(EMPTY_FILTER);
  });
});

describe('черга на розбір', () => {
  const cover = { id: 'c', width: 1, height: 1 };

  it('бере рекламу з картинкою або текстом, а саме посилання лишає людині', () => {
    expect(awaitsAnalysis(sampleAd({ analyzed: false, cover }))).toBe(true);
    expect(awaitsAnalysis(sampleAd({ analyzed: false, copyText: 'Текст' }))).toBe(true);
    expect(awaitsAnalysis(sampleAd({ analyzed: false }))).toBe(false);
    expect(awaitsAnalysis(sampleAd({ analyzed: true, cover }))).toBe(false);
  });
});
