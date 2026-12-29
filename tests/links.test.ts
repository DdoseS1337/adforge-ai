import { describe, expect, it } from 'vitest';
import {
  googleLibraryUrl,
  isMetaMedia,
  metaLibraryUrl,
  normalizeDomain,
  pageLabel,
  parseAdLink,
  parseSite,
  parseSites,
} from '@/domain/links';

describe('посилання на рекламу', () => {
  it('бере номер і сторінку з бібліотеки Meta', () => {
    expect(parseAdLink('https://www.facebook.com/ads/library/?id=731905528416')).toMatchObject({
      source: 'meta',
      externalId: '731905528416',
      pageId: null,
    });
    expect(
      parseAdLink('https://www.facebook.com/ads/library/?view_all_page_id=100200300400'),
    ).toMatchObject({ source: 'meta', externalId: null, pageId: '100200300400' });
  });

  it('бере креатив із бібліотеки Google', () => {
    expect(
      parseAdLink('https://adstransparency.google.com/advertiser/AR123/creative/CR456?region=UA'),
    ).toMatchObject({ source: 'google', externalId: 'CR456' });
  });

  it('не вірить схожому домену', () => {
    expect(parseAdLink('https://facebook.com.example/ads/library/?id=731905528416')).toMatchObject({
      source: 'other',
      externalId: null,
    });
  });

  it.each(['просто текст', 'javascript:alert(1)', 'file:///etc/passwd', ''])(
    'відхиляє «%s»',
    (text) => expect(parseAdLink(text)).toBeNull(),
  );
});

describe('адреса сайту', () => {
  it.each([
    ['https://www.Shop.example/catalog?a=1', 'shop.example'],
    ['shop.example', 'shop.example'],
    ['http://shop.example:8080/', 'shop.example'],
  ])('%s → %s', (text, domain) => expect(normalizeDomain(text)).toBe(domain));

  it.each([
    'shop',
    '127.0.0.1',
    'http://[::1]/',
    'два слова.example',
    '',
    'https://www.instagram.com/pivnich.example/',
    'https://vm.tiktok.com/ZMabc/',
    'x.com/pivnich',
  ])('відхиляє «%s»', (text) => expect(normalizeDomain(text)).toBeNull());

  it('не плутає сайт бренду з соцмережею зі схожою назвою', () => {
    expect(normalizeDomain('myinstagram.com')).toBe('myinstagram.com');
    expect(normalizeDomain('instagram.com.example')).toBe('instagram.com.example');
  });
});

describe('бібліотеки реклами', () => {
  it('веде на сторінку бренду, інакше шукає за сайтом, інакше за назвою', () => {
    const search = (brand: { pageId?: string; domain?: string; name: string }) =>
      new URL(metaLibraryUrl({ ...brand, country: 'UA' })).searchParams;

    const exact = search({ pageId: '123456', domain: 'pivnich.example', name: 'Північ' });
    expect(exact.get('view_all_page_id')).toBe('123456');
    expect(exact.has('q')).toBe(false);
    expect(exact.get('country')).toBe('UA');

    expect(search({ domain: 'pivnich.example', name: 'Північ' }).get('q')).toBe(
      '"pivnich.example"',
    );
    expect(search({ name: 'Північ & Ко' }).get('q')).toBe('"Північ & Ко"');
    expect(search({ name: 'ТОВ "Північ"' }).get('q')).toBe('"ТОВ Північ"');
    expect(search({ name: 'Північ' }).get('search_type')).toBe('keyword_exact_phrase');
  });

  it('відкриває Google за доменом і країною', () => {
    expect(googleLibraryUrl({ domain: 'shop.example', country: 'UA' })).toBe(
      'https://adstransparency.google.com/?region=UA&domain=shop.example',
    );
  });
});

describe('картинки реклами', () => {
  it.each([
    ['https://scontent.xx.fbcdn.net/v/1.jpg?oh=1', true],
    ['https://scontent.cdninstagram.com/v/1.jpg', true],
    ['http://scontent.xx.fbcdn.net/1.jpg', false],
    ['https://fbcdn.net.shop.example/1.jpg', false],
    ['https://notfbcdn.net/1.jpg', false],
    ['https://shop.example/?from=x.fbcdn.net', false],
  ])('%s: із серверів Meta %s', (text, expected) => expect(isMetaMedia(text)).toBe(expected));
});

describe('список сайтів', () => {
  it('приймає рядки, коми й пробіли без повторів', () => {
    expect(parseSites('Shop.example\nhttps://www.shop.example/a, b.example c.example\n\n')).toEqual(
      {
        sites: [{ domain: 'shop.example' }, { domain: 'b.example' }, { domain: 'c.example' }],
        rejected: [],
      },
    );
  });

  it('повертає те, що не є адресою, щоб його можна було виправити', () => {
    expect(parseSites('127.0.0.1:5544\nне сайт\nshop.example localhost')).toEqual({
      sites: [{ domain: 'shop.example' }],
      rejected: ['127.0.0.1:5544', 'не сайт', 'localhost'],
    });
  });

  it('сторінку в соцмережі не плутає з сайтом і двічі не бере', () => {
    const profile = {
      network: 'instagram',
      url: 'https://www.instagram.com/pivnich.example',
      handle: 'pivnich.example',
    };
    expect(
      parseSites(
        'https://www.instagram.com/pivnich.example/?igsh=abc\ninstagram.com/Pivnich.Example/reels/, shop.example',
      ),
    ).toEqual({
      sites: [
        { profile: { ...profile, url: expect.any(String), handle: expect.any(String) } },
        { domain: 'shop.example' },
      ],
      rejected: [],
    });
    expect(parseSite('https://www.instagram.com/pivnich.example/?igsh=abc')).toEqual({ profile });
  });

  it.each([
    ['https://m.facebook.com/pivnich/about', 'https://www.facebook.com/pivnich', 'pivnich'],
    [
      'https://www.facebook.com/people/%D0%9F%D1%96%D0%B2%D0%BD%D1%96%D1%87/100063726278217/',
      'https://www.facebook.com/people/%D0%9F%D1%96%D0%B2%D0%BD%D1%96%D1%87/100063726278217',
      'Північ',
    ],
    [
      'https://www.facebook.com/p/Tepla-Chashka-100063726278217/',
      'https://www.facebook.com/p/Tepla-Chashka-100063726278217',
      'Tepla Chashka',
    ],
    [
      'https://www.facebook.com/profile.php?id=100063726278217&sk=about',
      'https://www.facebook.com/profile.php?id=100063726278217',
      '100063726278217',
    ],
    ['tiktok.com/@pivnich/video/123', 'https://www.tiktok.com/@pivnich', 'pivnich'],
    ['https://www.youtube.com/c/pivnich/videos', 'https://www.youtube.com/c/pivnich', 'pivnich'],
    ['https://telegram.me/pivnich', 'https://t.me/pivnich', 'pivnich'],
    [
      'https://www.instagram.com/story.example/',
      'https://www.instagram.com/story.example',
      'story.example',
    ],
  ])('%s це сторінка бренду', (text, url, handle) =>
    expect(parseSite(text)).toMatchObject({ profile: { url, handle } }),
  );

  it.each([
    'https://www.instagram.com/',
    'https://www.instagram.com/p/abc123/',
    'https://www.instagram.com/stories/pivnich/123/',
    'https://www.facebook.com/share/1AbC/',
    'https://www.facebook.com/photo.php?fbid=1',
    'https://www.facebook.com/ads/library/?id=731905528416',
    'https://www.youtube.com/watch?v=abc',
    'https://www.tiktok.com/tag/kruzhka',
    'https://www.linkedin.com/company/pivnich',
  ])('%s не бере за бренд', (text) => expect(parseSite(text)).toBeNull());
});

describe('Куди веде реклама', () => {
  it.each([
    ['https://shop.example/', 'shop.example'],
    ['https://shop.example/kruzhky/bir?utm_campaign=zyma#top', 'shop.example/kruzhky/bir'],
    ['https://shop.example/%D0%BA%D1%80%D1%83%D0%B6%D0%BA%D0%B0', 'shop.example/кружка'],
    ['https://shop.example/%E0%A4%A', 'shop.example/%E0%A4%A'],
    ['javascript:alert(1)', null],
    ['{{product.url}}', null],
    ['', null],
  ])('%s', (address, label) => expect(pageLabel(address)).toBe(label));
});
