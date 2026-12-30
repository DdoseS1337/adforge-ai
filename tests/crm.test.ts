import { beforeEach, describe, expect, it, vi } from 'vitest';
import { linkAccount, unlinkAccount } from '@/server/account';
import { jobOf, startJob } from '@/server/claude';
import { runCli } from '@/server/cli';
import { knownUntil, listAccounts, loadCreatives, loadDays, spentUntil } from '@/server/creatives';
import { crmOf, linkCrm, unlinkCrm } from '@/server/crm';
import { inWorkspace } from '@/server/db';
import { listOtherOrders } from '@/server/orders';
import { crms, type Workspace } from '@/server/schema';
import { ago, answer, cabinet, image, resetCabinet } from './fake-cabinet';
import { callsIn, replyWith } from './fake-connectors';
import { newWorkspace } from './helpers';

vi.mock('@/server/cli', async (original) => ({
  ...(await original<typeof import('@/server/cli')>()),
  runCli: vi.fn(),
}));
vi.mock('@/server/site', async (original) => ({
  ...(await original<typeof import('@/server/site')>()),
  readAdImage: vi.fn().mockRejectedValue(new Error('Картинки тут не потрібні')),
}));

const QUERY =
  "select json_agg(t)\nfrom orders t -- усі\nwhere day >= '{{since}}' or card_day >= '{{since}}'";
const settings = { connector: 'Keep CRM', tool: 'run_sql', query: QUERY };

/** Рядок відповіді CRM: день рахуємо назад від сьогодні. */
const sold = (days: number, orders: number, changes: object = {}) => ({
  day: ago(days),
  source: '',
  medium: '',
  campaign: 'kruzhka',
  content: '',
  currency: 'UAH',
  orders,
  cancelled: 0,
  revenue: orders * 500,
  ...changes,
});

let workspace: Workspace;

async function sync() {
  await startJob(workspace, 'sync', 'http://127.0.0.1:3100');
  await vi.waitFor(() => expect(jobOf(workspace.id)?.status).not.toBe('running'), 10_000);
  return jobOf(workspace.id);
}
const accounts = () => listAccounts(workspace.id);
async function files() {
  const [account] = await accounts();
  if (!account) throw new Error('Кабінет зник');
  return loadCreatives(workspace.id, account);
}
const asked = (tool: string) =>
  vi
    .mocked(runCli)
    .mock.calls.flatMap(([, options]) => callsIn(options?.input))
    .filter((call) => call.tool === tool)
    .map(({ input }) => input);

beforeEach(async () => {
  workspace = await newWorkspace('Лісова Кружка');
  await linkAccount(workspace.id, { id: '500600700800', name: 'Кабінет', currency: 'USD' });
  await linkCrm(workspace.id, settings);
  resetCabinet();
  cabinet.orders = [sold(3, 3, { cancelled: 1, revenue: 900 }), sold(50, 1)];
  vi.mocked(runCli).mockReset();
  replyWith(answer);
});

describe('Замовлення з CRM', () => {
  it('стають поруч із покупками й стають мірилом', async () => {
    expect(await sync()).toMatchObject({
      status: 'done',
      message: expect.stringMatching(/Замовлень із цієї реклами: 3, і ще 1 скасовано\.$/),
    });
    expect(await files()).toMatchObject([
      {
        by: 'orders',
        periods: {
          week: { spend: 30, purchases: 2, orders: 2, cancelled: 1, income: 900, split: 0 },
          before: { orders: 0 },
          life: { spend: 68, purchases: 3, orders: 3, cancelled: 1, income: 1400 },
        },
      },
    ]);
    expect(await crmOf(workspace.id)).toMatchObject({
      currency: 'UAH',
      syncedAt: expect.any(Date),
    });
  });

  it('запит доходить до CRM дослівно, з першим днем реклами', async () => {
    await sync();
    expect(asked('run_sql')).toEqual([{ sql: QUERY.replaceAll('{{since}}', ago(60)) }]);
  });

  it('день без показів теж має свої замовлення', async () => {
    cabinet.orders = [sold(3, 3), sold(2, 1)];
    await sync();
    expect(await loadDays(workspace.id, 1)).toMatchObject([
      { day: ago(60) },
      { day: ago(50) },
      { day: ago(40), spend: 30, orders: 0 },
      { day: ago(3), spend: 20, purchases: 2, orders: 3 },
      { day: ago(2), spend: 0, purchases: 0, orders: 1 },
      { day: ago(1), spend: 10, orders: 0 },
    ]);
  });

  it('сьогоднішніх і давніших за рекламу не рахує, а чужі тримає окремо', async () => {
    cabinet.orders = [
      sold(3, 3),
      sold(0, 5),
      sold(61, 7),
      sold(5, 4, { campaign: 'insha', source: 'facebook', cancelled: 1 }),
      sold(9, 2, { campaign: 'insha', source: 'facebook' }),
    ];
    await sync();
    expect(await files()).toMatchObject([{ periods: { life: { orders: 3 } } }]);
    expect(await listOtherOrders(workspace.id)).toEqual([
      {
        source: 'facebook',
        medium: '',
        campaign: 'insha',
        content: '',
        orders: 5,
        cancelled: 1,
        last: ago(5),
      },
    ]);
  });

  it('перечитані замовлення замінюють старі: частину могли скасувати', async () => {
    await sync();
    cabinet.orders = [sold(3, 3, { cancelled: 3, revenue: 0 })];
    await sync();
    expect(await files()).toMatchObject([
      { periods: { life: { orders: 0, cancelled: 3, income: 0 } } },
    ]);
  });

  it('коли мітки губляться, судимо за покупками', async () => {
    cabinet.orders = [sold(3, 2)];
    await sync();
    expect(await files()).toMatchObject([{ by: 'purchases', periods: { life: { orders: 2 } } }]);
  });

  it('файл без міток лишається з покупками', async () => {
    cabinet.creatives[80009] = image('bbb', { url_tags: null });
    cabinet.ads.push({ id: '70009', creative: '80009', days: { 2: { spend: 1, purchases: 9 } } });
    await sync();
    expect((await files()).map(({ by }) => by)).toEqual(['orders', 'purchases']);
  });

  it('жодного збігу міток означає помилку в запиті або в мітках', async () => {
    cabinet.orders = [sold(3, 2, { campaign: 'insha' })];
    expect((await sync())?.message).toMatch(
      /У CRM немає жодного замовлення з мітками цієї реклами/,
    );
  });

  it('без цифр реклами CRM не турбуємо', async () => {
    cabinet.ads = [];
    await sync();
    expect(asked('run_sql')).toEqual([]);
    expect(await crmOf(workspace.id)).toMatchObject({ syncedAt: null });
  });
});

describe('Коли щось не прочиталося', () => {
  it('без CRM лишаються вчорашні замовлення й свіжі цифри Meta', async () => {
    await sync();
    replyWith((call) => (call.tool === 'run_sql' ? 'relation "orders" missing' : answer(call)));
    Object.assign(cabinet.ads[0] ?? {}, { days: { 3: { spend: 20 }, 1: { spend: 90 } } });
    expect(await sync()).toMatchObject({
      status: 'failed',
      message: expect.stringMatching(/Замість даних CRM відповіла: «relation "orders" missing»\.$/),
    });
    expect(await files()).toMatchObject([
      { by: 'orders', periods: { week: { spend: 110, orders: 2 } } },
    ]);
  });

  it('за дні, про які CRM ще мовчить, не рахує й витрат: вони були б без замовлень', async () => {
    await sync();
    // Востаннє CRM відповіла два дні тому, а кабінет прочитано й далі.
    await inWorkspace(workspace.id, (tx) =>
      tx.update(crms).set({ syncedAt: new Date(`${ago(2)}T12:00:00Z`) }),
    );
    const [account] = await accounts();
    if (!account) throw new Error('Кабінет зник');
    expect(account.readUntil).toBe(ago(1));
    expect(knownUntil(account, await crmOf(workspace.id))).toBe(ago(3));
    expect(await files()).toMatchObject([{ periods: { week: { spend: 20, orders: 2 } } }]);
    // Дати на картці від CRM не залежать: рекламу бачили й учора.
    const [file] = await loadCreatives(workspace.id, account, spentUntil(account));
    expect(file?.ads[0]?.last).toBe(ago(1));
  });

  it('помилку в стовпцях називає одразу, без другої спроби', async () => {
    cabinet.orders = [{ ...sold(3, 1), currency: undefined }];
    expect((await sync())?.message).toMatch(/Перевір стовпець currency\.$/);
    expect(asked('run_sql')).toHaveLength(1);
  });

  it('без журналу змін замовлення все одно на місці', async () => {
    replyWith((call) =>
      call.tool === 'ads_account_get_activity_logs' ? 'Permission denied' : answer(call),
    );
    expect(await sync()).toMatchObject({
      status: 'done',
      message: expect.stringMatching(/Журнал змін у Meta не прочитався/),
    });
    expect(await files()).toMatchObject([{ periods: { life: { orders: 3 } } }]);
    expect(await accounts()).toMatchObject([{ labelsReadUntil: null }]);
  });
});

describe('Старі мітки', () => {
  beforeEach(() => {
    cabinet.creatives[80010] = image('aaa', { url_tags: 'utm_campaign=osin' });
    cabinet.swaps = [{ ad: '70001', days: 20, from: '80010' }];
    // Оголошення, про яке застосунок нічого не знає, теж є в журналі.
    cabinet.swaps.push({ ad: '79999', days: 20, from: '80011' });
    cabinet.orders = [sold(39, 2, { campaign: 'osin' }), sold(3, 2)];
  });

  it('замовлення з попередньою міткою знаходять своє оголошення', async () => {
    await sync();
    expect(await files()).toMatchObject([{ by: 'orders', periods: { life: { orders: 4 } } }]);
    expect(await accounts()).toMatchObject([{ labelsReadUntil: ago(1) }]);
  });

  it('журнал читає від першого показу, а далі лише останні дні', async () => {
    await sync();
    await sync();
    expect(asked('ads_account_get_activity_logs')).toMatchObject([
      { event_category: 'ad', start_time: `${ago(62)}T00:00:00Z` },
      { event_category: 'ad', start_time: `${ago(3)}T00:00:00Z` },
    ]);
    // Про стару мітку питали один раз, хоч вона й потрібна щоразу.
    expect(asked('ads_get_creatives').flatMap((input) => input.creative_ids)).toEqual(
      expect.not.arrayContaining(['80011']),
    );
    expect(
      asked('ads_get_creatives').filter((input) => String(input.creative_ids) === '80010'),
    ).toHaveLength(1);
    expect(await files()).toMatchObject([{ periods: { life: { orders: 4 } } }]);
  });
});

describe('Одна мітка на кілька файлів', () => {
  beforeEach(() => {
    cabinet.ads = [
      { id: '70001', creative: '80001', days: { 3: { spend: 20, purchases: 2 } } },
      { id: '70002', creative: '80002', days: { 3: { spend: 10, purchases: 1 } } },
    ];
    cabinet.creatives[80002] = image('bbb');
    cabinet.orders = [sold(3, 4, { cancelled: 1 })];
  });

  it('замовлення ділить між ними без остачі', async () => {
    await sync();
    const [first, second] = (await files()).map(({ periods }) => periods.life);
    // Дві покупки проти однієї, а кліки, теж два до одного, важать як ще одна покупка.
    expect(first).toMatchObject({ orders: 2, split: 2 });
    expect(second).toMatchObject({ orders: 1, split: 1 });
    expect((first?.cancelled ?? 0) + (second?.cancelled ?? 0)).toBeCloseTo(1);
  });

  it('коли відʼєднали інший кабінет, решта забирає замовлення собі', async () => {
    await linkAccount(workspace.id, { id: '500600700801', name: 'Другий', currency: 'UAH' });
    const [, other] = cabinet.ads;
    const own = cabinet.ads.slice(0, 1);
    replyWith((call) => {
      const all = cabinet.ads;
      const second = call.input.ad_account_id === '500600700801';
      cabinet.ads = second && other ? [other] : own;
      const text = answer(call);
      cabinet.ads = all;
      return text;
    });
    await sync();
    expect(await files()).toMatchObject([{ periods: { life: { orders: 2, split: 2 } } }]);

    await unlinkAccount(workspace.id, (await accounts())[1]?.id ?? '');
    expect(await files()).toMatchObject([{ periods: { life: { orders: 3, split: 0 } } }]);
  });
});

describe('Налаштування CRM', () => {
  it('новий запит не стирає вже прочитаного', async () => {
    await sync();
    await linkCrm(workspace.id, { ...settings, query: 'select 1' });
    expect(await crmOf(workspace.id)).toMatchObject({ query: 'select 1', currency: 'UAH' });
    expect(await files()).toMatchObject([{ by: 'orders' }]);
  });

  it('без CRM знову рахуємо покупки Meta', async () => {
    await sync();
    await unlinkCrm(workspace.id);
    expect(await crmOf(workspace.id)).toBeNull();
    expect(await files()).toMatchObject([
      { by: 'purchases', periods: { life: { purchases: 3, orders: 0 } } },
    ]);
    expect(await listOtherOrders(workspace.id)).toEqual([]);
    vi.mocked(runCli).mockClear();
    await sync();
    expect(asked('run_sql')).toEqual([]);
    expect(asked('ads_account_get_activity_logs')).toEqual([]);
  });
});
