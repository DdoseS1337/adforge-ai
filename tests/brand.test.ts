import { describe, expect, it } from 'vitest';
import { matchBrand, unknownAdvertisers } from '@/domain/brand';

const brand = (name: string, domain: string | null = null, socials = {}) => ({
  name,
  domain,
  socials,
});

describe('чия це реклама', () => {
  const known = [
    brand('ТермоПік', 'termopik.example', { instagram: 'https://instagram.com/termo.pik.ua' }),
    brand('Північ'),
  ];

  it.each([
    ['термопік', 'ТермоПік'],
    ['Termopik', 'ТермоПік'],
    ['termo.pik.ua', 'ТермоПік'],
    ['ПІВНІЧ', 'Північ'],
  ])('«%s» це %s', (advertiser, name) =>
    expect(matchBrand(known, advertiser)).toMatchObject({ name }),
  );

  it.each(['ТермоПік Плюс', 'Півн', '…', ''])('«%s» не вгадує', (advertiser) =>
    expect(matchBrand(known, advertiser)).toBeNull(),
  );

  it('збирає рекламодавців, яких немає в списку', () => {
    const own = { id: '1', name: 'Північ', kind: 'competitor' as const };
    expect(
      unknownAdvertisers([
        { brand: null, advertiser: 'Ковток' },
        { brand: null, advertiser: 'Тепла Чашка' },
        { brand: null, advertiser: 'ТЕПЛА ЧАШКА!' },
        { brand: null, advertiser: null },
        { brand: null, advertiser: '***' },
        { brand: own, advertiser: 'Інша назва' },
      ]),
    ).toEqual([
      { name: 'Тепла Чашка', ads: 2 },
      { name: 'Ковток', ads: 1 },
    ]);
  });
});
