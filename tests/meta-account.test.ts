import { describe, expect, it } from 'vitest';
import {
  kindOf,
  readAccounts,
  readAds,
  readCreatives,
  readDays,
  readImages,
  readPreview,
  readSpend,
  readSwaps,
  splitByDays,
} from '@/domain/meta-account';
import { addDays } from '@/domain/time';

const entities = (rows: object[], next: string | null = null) =>
  JSON.stringify({ ad_entities: JSON.stringify(rows), pagination: { next_cursor: next } });
const usd = (value: string) => ({ value, unit: 'USD', formatted: `$${value}` });

const day = (changes = {}) => ({
  id: '70001',
  date_start: '2026-12-27',
  amount_spent: usd('12.34'),
  impressions: '1520',
  link_click: '31',
  omni_purchase: '2',
  omni_purchase_values: usd('88.1'),
  video_play_actions: '900',
  video_thruplay_watched_actions: '120',
  ...changes,
});

const listed = (changes = {}) => ({
  id: '70001',
  name: 'Термокружка',
  campaign_name: 'Зима',
  objective: 'OUTCOME_SALES',
  effective_status: 'ACTIVE',
  creative_id: '80001',
  created_time: '2026-12-01T09:00:00+0200',
  amount_spent: usd('120.5'),
  ...changes,
});

const creative = (fields: object) =>
  readCreatives(JSON.stringify({ ad_creatives: [{ id: '80001', ...fields }] }))?.[0];

describe('Відповіді рекламного кабінету', () => {
  it('числа приходять рядками, а замість нуля буває null', () => {
    expect(readDays(entities([day()]))).toEqual([
      {
        adId: '70001',
        day: '2026-12-27',
        spend: 12.34,
        impressions: 1520,
        clicks: 31,
        purchases: 2,
        revenue: 88.1,
        plays: 900,
        thruplays: 120,
      },
    ]);
    const quiet = { omni_purchase: null, omni_purchase_values: null, video_play_actions: null };
    expect(readDays(entities([day(quiet)]))).toMatchObject([
      { purchases: 0, revenue: 0, plays: 0 },
    ]);
  });

  it('один незрозумілий рядок робить непрочитаною всю відповідь', () => {
    expect(readDays(entities([day(), day({ date_start: 'вчора' })]))).toBeNull();
    expect(readDays(entities([day({ impressions: 'багато' })]))).toBeNull();
    expect(readDays(entities([day({ omni_purchase: '-1' })]))).toBeNull();
    expect(readAds(entities([listed(), listed({ creative_id: null })]))).toBeNull();
  });

  it('обрізаний список днів не бере: суми були б неправильні', () => {
    expect(readDays(entities([day()], 'далі'))).toBeNull();
  });

  it.each(['', 'Server Error', '{}', '[]', 'null', '{"ad_entities":"не JSON"}'])(
    'не плутає помилку «%s» з порожнім кабінетом',
    (text) => {
      expect(readDays(text)).toBeNull();
      expect(readAds(text)).toBeNull();
      expect(readAccounts(text)).toBeNull();
      expect(readSpend(text)).toBeNull();
      expect(readImages(text)).toBeNull();
    },
  );

  it('список оголошень знає, де продовження', () => {
    expect(readAds(entities([listed()], 'далі'))).toEqual({
      rows: [
        {
          id: '70001',
          name: 'Термокружка',
          campaign: 'Зима',
          objective: 'OUTCOME_SALES',
          status: 'ACTIVE',
          creativeId: '80001',
          createdOn: '2026-12-01',
          spend: 120.5,
        },
      ],
      next: 'далі',
    });
    expect(readAds(entities([]))).toEqual({ rows: [], next: null });
  });

  it('витрати всього кабінету це рівно одне число', () => {
    expect(readSpend(entities([{ amount_spent: usd('1514.08') }]))).toBe(1514.08);
    expect(readSpend(entities([{ amount_spent: null }]))).toBe(0);
    expect(readSpend(entities([]))).toBeNull();
  });

  it('пояснює, чому кабінет закритий', () => {
    const row = {
      ad_account_id: '500600700800',
      ad_account_name: 'Кабінет',
      currency: 'USD',
      is_queryable: false,
    };
    expect(readAccounts(JSON.stringify({ ad_accounts: [row] }))?.rows).toEqual([
      {
        id: '500600700800',
        name: 'Кабінет',
        owner: '',
        currency: 'USD',
        closed: 'Meta не дає доступу',
      },
    ]);
  });
});

describe('Журнал змін кабінету', () => {
  const entry = (changes = {}) => ({
    event_type: 'Оновлено оголошення',
    actor_name: 'Хтось',
    object_id: '70001',
    datetime: '12/3/2026 at 10:38\u202fAM',
    extra_data: '{"old_value":["80001"],"new_value":["80002"]}',
    ...changes,
  });
  const log = (rows: object[], more = {}) =>
    readSwaps(JSON.stringify({ result: JSON.stringify(rows), ...more }));

  it('бере лише заміни наповнення: номер оголошення, день і те, що було до того', () => {
    const other = [
      entry({ extra_data: '{"old_value":"Active","new_value":"Inactive"}' }),
      entry({ extra_data: '{"old_value":["Зима"],"new_value":["Весна"]}' }),
      entry({ extra_data: null }),
      entry({ extra_data: '' }),
      entry({ object_id: null }),
    ];
    expect(log([entry(), ...other])).toEqual({
      rows: [{ adId: '70001', creativeId: '80001', until: '2026-12-03' }],
      next: null,
    });
    expect(log([], { next_cursor: 'далі' })).toEqual({ rows: [], next: 'далі' });
  });

  it('з незнайомою датою не вгадує день', () => {
    expect(log([entry({ datetime: '23.12.2026, 10:38' })])).toBeNull();
    expect(log([entry({ datetime: '23/12/2026 at 10:38' })])).toBeNull();
    expect(readSwaps('Server Error')).toBeNull();
  });
});

describe('Файл оголошення', () => {
  it('товари каталогу важливіші за картинку, а відео за його обкладинку', () => {
    const image = { image_hash: 'aaa' };
    expect(creative({ product_set_id: '60001', ...image })?.fileKey).toBe('set:60001');
    expect(creative({ video_id: '90001', ...image })?.fileKey).toBe('video:90001');
    expect(creative(image)?.fileKey).toBe('image:aaa');
    expect(creative({})?.fileKey).toBe('post:80001');
    expect(['set:1', 'video:1', 'image:1', 'post:1'].map(kindOf)).toEqual([
      'set',
      'video',
      'image',
      'image',
    ]);
  });

  it('з кількох макетів бере той, що стоїть у стрічці', () => {
    const story = { images: [{ hash: 'feed' }, { hash: 'story' }] };
    expect(creative({ asset_feed_spec: story })?.fileKey).toBe('image:feed');
  });

  it('текст бере справжній, без заготовок каталогу', () => {
    expect(
      creative({
        title: '{{product.name}}',
        body: 'Для дому {{product.price}}',
        link_url: 'https://shop.example/',
        url_tags: 'utm_campaign=zyma',
      }),
    ).toMatchObject({
      title: '',
      text: 'Для дому',
      landingUrl: 'https://shop.example/',
      urlTags: 'utm_campaign=zyma',
    });
  });

  it('відсутню обкладинку відрізняє від мовчання', () => {
    expect(readPreview('{"creative":{"image_hash":"bbb"}}')).toEqual({ hash: 'bbb' });
    expect(readPreview('{"creative":{}}')).toEqual({ hash: null });
    expect(readPreview('Server Error')).toBeNull();
    expect(readImages('{"ad_images":[]}')).toEqual(new Map());
  });
});

describe('Запитання про дні', () => {
  const until = '2026-12-27';
  const wanted = (id: string, since: string, createdOn = since) => ({
    ad: { id, createdOn },
    since,
  });

  it('малий кабінет вміщається в одне запитання, з найранішої дати', () => {
    const ads = [wanted('1', '2026-12-01'), wanted('2', '2026-11-01')];
    expect(splitByDays(ads, until)).toEqual([{ since: '2026-11-01', ads: [ads[1], ads[0]] }]);
  });

  it('жодне запитання не просить більше тисячі рядків, і жодне оголошення не губиться', () => {
    const ads = Array.from({ length: 30 }, (_, index) =>
      wanted(String(index), addDays(until, -index * 40), addDays(until, -index * 40)),
    );
    const groups = splitByDays(ads, until);
    expect(groups.flatMap((group) => group.ads.map(({ ad }) => ad.id)).sort()).toEqual(
      ads.map(({ ad }) => ad.id).sort(),
    );
    for (const { since, ads: group } of groups) {
      const rows = group.reduce((sum, { ad }) => {
        const start = Math.max(Date.parse(since), Date.parse(ad.createdOn));
        return sum + (Date.parse(until) - start) / 86_400_000 + 1;
      }, 0);
      expect(group.length === 1 || rows <= 1000).toBe(true);
    }
  });

  it('без оголошень не питає нічого', () => {
    expect(splitByDays([], until)).toEqual([]);
  });
});
