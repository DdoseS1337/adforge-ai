import { describe, expect, it } from 'vitest';
import { type Carrier, campaignTag, labelOf, shareOrders } from '@/domain/labels';

const TAGS = 'utm_source=facebook&utm_medium=cpc&utm_campaign=zyma_1&utm_content=banner';

const carrier = (key: string, changes: Partial<Carrier> = {}): Carrier => ({
  key,
  creativeId: `file-${key}`,
  id: `7000${key}`,
  name: 'Термокружка',
  campaign: 'Зима',
  urlTags: TAGS,
  landingUrl: null,
  past: [],
  days: [{ day: '2026-12-20', purchases: 0, clicks: 10 }],
  ...changes,
});

const order = (day = '2026-12-21', changes = {}) => ({
  id: 'o1',
  day,
  source: 'facebook',
  medium: 'cpc',
  campaign: 'zyma_1',
  content: 'banner',
  ...changes,
});

/** Кому й скільки дісталося: «a 0,75». */
const given = (ads: Carrier[], ...orders: ReturnType<typeof order>[]) =>
  shareOrders(ads, orders).map(({ ad, share }) => [ad, Number(share.toFixed(3))]);

describe('Мітка оголошення', () => {
  const tag = (urlTags: string | null, landingUrl: string | null = null) =>
    campaignTag({ id: '70001', name: 'Термокружка', campaign: 'Зима', urlTags, landingUrl });

  it('береться з параметрів оголошення, а чого там немає, те з адреси', () => {
    expect(tag('utm_source=fb&utm_campaign=zyma_1')).toBe('zyma_1');
    expect(tag(null, 'https://shop.example/?utm_campaign=zyma_2#top')).toBe('zyma_2');
    expect(tag('utm_source=fb', 'https://shop.example/?utm_campaign=zyma_2')).toBe('zyma_2');
    expect(tag('utm_campaign=zyma_1', 'https://shop.example/?utm_campaign=zyma_2')).toBe('zyma_1');
    expect(tag(null, 'https://shop.example/')).toBeNull();
  });

  it('назву кампанії підставляє, а чого не знає, того не показує', () => {
    expect(tag('utm_campaign={{campaign.name}}_{{ad.id}}')).toBe('Зима_70001');
    expect(tag('utm_campaign={{adset.name}}')).toBeNull();
  });

  it('без жодного utm її немає', () => {
    expect(labelOf({ urlTags: 'ref=1', landingUrl: 'https://shop.example/?id=5' })).toBeNull();
    expect(labelOf({ urlTags: null, landingUrl: null })).toBeNull();
    expect(labelOf({ urlTags: 'utm_source=facebook', landingUrl: null })).toMatchObject({
      source: 'facebook',
      campaign: '',
    });
  });
});

describe('Яке оголошення привело замовлення', () => {
  it('те, що крутилося з такою самою міткою', () => {
    const other = carrier('b', { urlTags: TAGS.replace('zyma_1', 'zyma_2') });
    expect(shareOrders([carrier('a'), other], [order()])).toEqual([
      { order: 'o1', ad: 'a', share: 1, split: false },
    ]);
  });

  it('збігатися мають усі чотири частини, а регістр і пробіли не важать', () => {
    expect(given([carrier('a')], order(undefined, { campaign: ' ZYMA_1 ' }))).toEqual([['a', 1]]);
    expect(given([carrier('a')], order(undefined, { content: 'video' }))).toEqual([]);
    expect(given([carrier('a')], order(undefined, { medium: '' }))).toEqual([]);
  });

  it('невідому підстановку приймає будь-яку, а крапку в назві лише за крапку', () => {
    const ad = carrier('a', {
      campaign: 'Зима 1.0',
      urlTags: 'utm_source={{site_source_name}}&utm_medium=cpc&utm_campaign={{campaign.name}}',
    });
    const named = (campaign: string) => order(undefined, { source: 'ig', content: '', campaign });
    expect(given([ad], named('зима 1.0'))).toEqual([['a', 1]]);
    expect(given([ad], named('зима 1x0'))).toEqual([]);
    // Підстановка не залазить у сусідню частину мітки.
    expect(given([ad], order(undefined, { campaign: 'cpc\nзима 1.0' }))).toEqual([]);
  });

  it('замовлення з нічиєю міткою лишається без пари', () => {
    expect(given([carrier('a')], order(undefined, { campaign: 'inshe' }))).toEqual([]);
    expect(given([carrier('a', { urlTags: null })], order())).toEqual([]);
  });

  it('пізнє замовлення знаходить своє оголошення ще 28 днів', () => {
    expect(given([carrier('a')], order('2027-01-16'))).toEqual([['a', 1]]);
    expect(given([carrier('a')], order('2027-01-17'))).toEqual([]);
    // А до першого показу його привів хтось інший.
    expect(given([carrier('a')], order('2026-12-19'))).toEqual([]);
  });

  it('хто крутиться зараз, той важливіший за давно вимкнене', () => {
    const old = carrier('b', { days: [{ day: '2026-12-10', purchases: 9, clicks: 900 }] });
    expect(given([carrier('a'), old], order())).toEqual([['a', 1]]);
    // Коли цього тижня не крутився ніхто, згадуємо й давніших.
    expect(given([carrier('a'), old], order('2026-12-30')).map(([ad]) => ad)).toEqual(['a', 'b']);
  });
});

describe('Одна мітка на кілька файлів', () => {
  const sold = (key: string, purchases: number, clicks: number, creativeId = `file-${key}`) =>
    carrier(key, { creativeId, days: [{ day: '2026-12-20', purchases, clicks }] });

  it('замовлення ділиться так, як покупки рахує Meta', () => {
    expect(given([sold('a', 6, 50), sold('b', 2, 50)], order())).toEqual([
      ['a', 0.722],
      ['b', 0.278],
    ]);
  });

  it('без покупок ділиться за кліками, а без кліків порівну', () => {
    expect(given([sold('a', 0, 30), sold('b', 0, 10)], order())).toEqual([
      ['a', 0.75],
      ['b', 0.25],
    ]);
    expect(given([sold('a', 0, 0), sold('b', 0, 0)], order())).toEqual([
      ['a', 0.5],
      ['b', 0.5],
    ]);
  });

  it('на кого не клікали, той замовлення не привів', () => {
    expect(given([sold('a', 0, 30), sold('b', 0, 0)], order())).toEqual([['a', 1]]);
  });

  it('частки завжди складаються в ціле замовлення', () => {
    const ads = [sold('a', 1, 7), sold('b', 0, 3), sold('c', 5, 11)];
    const shares = shareOrders(ads, [order()]);
    expect(shares.reduce((sum, { share }) => sum + share, 0)).toBeCloseTo(1, 12);
    expect(shares.every(({ split }) => split)).toBe(true);
  });

  it('кілька оголошень з одним файлом нічого не ділять', () => {
    const shares = shareOrders([sold('a', 1, 9, 'file'), sold('b', 1, 1, 'file')], [order()]);
    expect(shares).toHaveLength(2);
    expect(shares.some(({ split }) => split)).toBe(false);
  });
});

describe('Мітку замінили', () => {
  const changed = carrier('a', {
    past: [
      { until: '2026-12-10', landingUrl: null, urlTags: TAGS.replace('zyma_1', 'osin') },
      { until: '2026-12-20', landingUrl: null, urlTags: TAGS.replace('zyma_1', 'lystopad') },
    ],
    days: Array.from({ length: 25 }, (_, index) => ({
      day: `2026-12-${String(index + 1).padStart(2, '0')}`,
      purchases: 1,
      clicks: 10,
    })),
  });
  const found = (campaign: string, day: string) =>
    given([changed], order(day, { campaign })).length > 0;

  it('старі замовлення знаходить за старою міткою, нові за новою', () => {
    expect(found('osin', '2026-12-05')).toBe(true);
    expect(found('lystopad', '2026-12-05')).toBe(false);
    expect(found('lystopad', '2026-12-15')).toBe(true);
    expect(found('zyma_1', '2026-12-15')).toBe(false);
    expect(found('zyma_1', '2026-12-25')).toBe(true);
  });

  it('день заміни належить обом', () => {
    expect(found('lystopad', '2026-12-20')).toBe(true);
    expect(found('zyma_1', '2026-12-20')).toBe(true);
  });

  it('за старою міткою можуть замовити й після заміни', () => {
    expect(found('osin', '2026-12-25')).toBe(true);
  });

  it('ділить за днями, коли мітка справді була на оголошенні', () => {
    // Доки обидва мали одну мітку, перше продало вдвічі більше. Свої пізніші продажі йому не рахуємо.
    const first = carrier('a', {
      past: [{ until: '2026-12-20', landingUrl: null, urlTags: TAGS }],
      urlTags: TAGS.replace('zyma_1', 'lyuty'),
      days: [
        { day: '2026-12-20', purchases: 4, clicks: 10 },
        { day: '2026-12-21', purchases: 90, clicks: 900 },
      ],
    });
    const second = carrier('b', { days: [{ day: '2026-12-20', purchases: 2, clicks: 10 }] });
    expect(given([first, second], order('2026-12-22'))).toEqual([
      ['a', 0.643],
      ['b', 0.357],
    ]);
  });
});
