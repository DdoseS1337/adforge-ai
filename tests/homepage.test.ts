import { expect, it } from 'vitest';
import { parseHomepage } from '@/domain/homepage';

const page = (head: string, body = '', url = 'https://shop.example/') =>
  parseHomepage(`<html><head>${head}</head><body>${body}</body></html>`, url);

it('бере назву, опис, найбільший значок і соцмережі', () => {
  expect(
    page(
      `<meta property="og:site_name" content="Північ">
       <meta name="description" content="Термоси для гір">
       <link rel="icon" href="/small.png" sizes="16x16">
       <link rel="apple-touch-icon" href="/big.png">`,
      `<a href="https://www.instagram.com/pivnich.example/">inst</a>
       <a href="https://m.facebook.com/pivnich">fb</a>
       <a href="https://t.me/pivnich">tg</a>`,
    ),
  ).toEqual({
    name: 'Північ',
    description: 'Термоси для гір',
    iconUrls: [
      'https://shop.example/big.png',
      'https://shop.example/small.png',
      'https://shop.example/favicon.ico',
    ],
    socials: {
      instagram: 'https://www.instagram.com/pivnich.example',
      facebook: 'https://www.facebook.com/pivnich',
      telegram: 'https://t.me/pivnich',
    },
  });
});

it('не плутає кнопку «поділитися» зі сторінкою бренду', () => {
  const { socials } = page(
    '',
    `<a href="https://www.facebook.com/sharer/sharer.php?u=x">поділитися</a>
     <a href="https://www.instagram.com/p/abc/">допис</a>
     <a href="https://www.tiktok.com/tag/kruzhka">тег</a>`,
  );
  expect(socials).toEqual({});
});

it.each([
  ['Північ | Термоси та кружки для гір', 'Північ'],
  ['Купити термос у Києві — Північ', 'Північ'],
  ['Північ', 'Північ'],
])('дістає назву із заголовка «%s»', (title, name) => {
  expect(page(`<title>${title}</title>`).name).toBe(name);
});

it.each([
  ['pivnich.example', 'Інтернет-магазин термосів PIVNICH', 'PIVNICH'],
  ['www.pivnich.example', 'Термоси «Північ»: купити з доставкою', 'Північ'],
  ['pivnich.example', 'Pivnich.example', 'Pivnich'],
  ['pivnich.example', 'Магазин pivnich', 'pivnich'],
  ['lisova-kruzhka.example', 'Лісова Кружка ➔ Кружки, термоси, казанки', 'Лісова Кружка'],
  ['chayna-gilka.example', 'Крамниця Чайна Гілка', 'Чайна Гілка'],
  ['tchashka.example', 'Т.Чашка', 'Т.Чашка'],
  ['shop.pivnich.example', 'Pivnich.example', 'Pivnich'],
  ['nova-era.example', 'Nova Era Example', 'Nova Era Example'],
  ['kava.example', 'Свіжа кава щодня | Зерно', 'Зерно'],
  ['shop.example', 'Північ - термоси для гір', 'Північ'],
])('на %s у «%s» назва це «%s»', (domain, siteName, name) => {
  const head = `<meta property="og:site_name" content="${siteName}">`;
  expect(page(head, '', `https://${domain}/`).name).toBe(name);
});

it('вірить домену більше, ніж чужій назві в налаштуваннях сайту', () => {
  const head = `<meta property="og:site_name" content="Інша Марка">
    <title>Північ — термоси, кружки та посуд</title>`;
  expect(page(head, '', 'https://pivnich.example/').name).toBe('Північ');
});

it('порожня сторінка не ламає розбір', () => {
  expect(page('')).toEqual({
    name: null,
    description: null,
    iconUrls: ['https://shop.example/favicon.ico'],
    socials: {},
  });
});
