import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type Creative, isRunning } from '@/domain/results';
import { today } from '@/domain/time';
import { linkAccount, listMetaAccounts, syncAccount, unlinkAccount } from '@/server/account';
import { deleteAd, getAd, listAds, listMedia, updateAd } from '@/server/ads';
import { addBrand } from '@/server/brands';
import { jobOf, startJob } from '@/server/claude';
import { runCli } from '@/server/cli';
import { listAccounts, loadCreatives, loadDays, setOwnTarget, setTarget } from '@/server/creatives';
import type { AdAccount, Workspace } from '@/server/schema';
import { readAdImage } from '@/server/site';
import { ago, answer, cabinet, image, resetCabinet } from './fake-cabinet';
import { callsIn, replyWith } from './fake-connectors';
import { newWorkspace } from './helpers';

vi.mock('@/server/cli', async (original) => ({
  ...(await original<typeof import('@/server/cli')>()),
  runCli: vi.fn(),
}));
vi.mock('@/server/site', async (original) => ({
  ...(await original<typeof import('@/server/site')>()),
  readAdImage: vi.fn(),
}));

let workspace: Workspace;

async function account(): Promise<AdAccount> {
  const [found] = await listAccounts(workspace.id);
  if (!found) throw new Error('Кабінет зник');
  return found;
}

const sync = async () => syncAccount(workspace, await account(), () => {});
const files = async () => loadCreatives(workspace.id, await account());
const asked = () => vi.mocked(runCli).mock.calls.flatMap(([, options]) => callsIn(options?.input));

const first = (list: Creative[]): Creative => {
  if (!list[0]) throw new Error('Креативів немає');
  return list[0];
};

beforeEach(async () => {
  workspace = await newWorkspace('Лісова Кружка');
  await linkAccount(workspace.id, { id: '500600700800', name: 'Кабінет', currency: 'USD' });
  resetCabinet();
  vi.mocked(runCli).mockReset();
  replyWith(answer);
  vi.mocked(readAdImage)
    .mockReset()
    .mockImplementation((address) =>
      sharp({
        create: { width: 40, height: 50, channels: 3, background: `#${address.slice(8, 11)}` },
      })
        .png()
        .toBuffer(),
    );
});

describe('Читання рекламного кабінету', () => {
  it('зводить оголошення з одним файлом в одну картку й рахує підсумки з днів', async () => {
    expect(await sync()).toMatch(/^Нових креативів: 1\. Цифри до .+ включно\.$/);

    const [creative, ...rest] = await files();
    expect(rest).toEqual([]);
    expect(creative).toMatchObject({
      kind: 'image',
      ownTarget: null,
      ads: [
        {
          id: '70001',
          name: 'Кружка на столі',
          status: 'ACTIVE',
          landingUrl: 'https://shop.example/kruzhka',
          urlTags: 'utm_campaign=kruzhka',
          first: ago(40),
          last: ago(1),
        },
        { id: '70002', status: 'PAUSED', first: ago(60), last: ago(50) },
      ],
      periods: {
        week: { spend: 30, purchases: 2, revenue: 60, impressions: 3000 },
        before: { spend: 0 },
        month: { spend: 30, purchases: 2 },
        life: { spend: 68, purchases: 3, revenue: 85 },
      },
    });
    expect(await loadDays(workspace.id, creative?.card.no ?? 0)).toMatchObject([
      { day: ago(60), spend: 5 },
      { day: ago(50), spend: 3, purchases: 1 },
      { day: ago(40), spend: 30 },
      { day: ago(3), spend: 20, purchases: 2 },
      { day: ago(1), spend: 10 },
    ]);
    expect(await account()).toMatchObject({ readUntil: ago(1), unseenSpend: 0 });
  });

  it('картка зʼявляється на дошці з картинкою, текстом головного оголошення й датами', async () => {
    await sync();
    expect(await listAds(workspace.id)).toMatchObject([
      {
        no: 1,
        accountId: (await account()).id,
        brand: { name: 'Лісова Кружка', kind: 'own' },
        source: 'meta',
        title: 'Термокружка −20%',
        copyText: 'Тримає тепло 8 годин',
        startedAt: ago(60),
        lastSeenAt: today(),
        endedAt: null,
        cover: { width: 40, height: 50 },
      },
    ]);
  });

  it('нову картку віддає власному бренду, якщо він уже є', async () => {
    const { brand } = await addBrand(
      workspace.id,
      { profile: { network: 'instagram', url: 'https://instagram.com/lis', handle: 'lis' } },
      { kind: 'own' },
    );
    await sync();
    expect(await listAds(workspace.id)).toMatchObject([{ brand: { id: brand.id } }]);
  });

  it('повторне читання нічого не дублює, а останні дні замінює', async () => {
    await sync();
    vi.mocked(runCli).mockClear();
    vi.mocked(readAdImage).mockClear();
    await updateAd(workspace.id, 1, { note: 'Знімали вдома' });
    cabinet.ads[0] = {
      id: '70001',
      name: 'Кружка на столі, нова назва',
      creative: '80001',
      status: 'CAMPAIGN_PAUSED',
      // Покупку дописали заднім числом, а один день Meta перерахувала.
      days: { 40: { spend: 30 }, 3: { spend: 18, purchases: 3, revenue: 90 }, 1: { spend: 10 } },
    };

    expect(await sync()).toMatch(/^Нових креативів немає\./);
    const creative = first(await files());
    expect(creative.ads[0]).toMatchObject({
      name: 'Кружка на столі, нова назва',
      status: 'CAMPAIGN_PAUSED',
      periods: { life: { spend: 58, purchases: 3, revenue: 90 } },
    });
    expect(await listAds(workspace.id)).toMatchObject([
      { note: 'Знімали вдома', endedAt: ago(1), lastSeenAt: ago(1) },
    ]);

    // Про знайомі файли й давно вимкнене оголошення вдруге не питаємо, лише про сьогоднішнє.
    expect(asked().flatMap(({ input }) => input.creative_ids ?? [])).toEqual(['80003']);
    expect(asked().flatMap(({ input }) => input.object_ids ?? [])).toEqual(['70001', '70003']);
    expect(readAdImage).not.toHaveBeenCalled();
  });

  it('друге оголошення з тим самим файлом лягає в ту саму картку', async () => {
    await sync();
    cabinet.ads.push({ id: '70004', creative: '80004', days: { 2: { spend: 7, purchases: 1 } } });
    cabinet.creatives[80004] = image('aaa');

    expect(await sync()).toMatch(/^Нових креативів немає\./);
    const creative = first(await files());
    expect(creative.ads.map(({ id }) => id)).toEqual(['70001', '70002', '70004']);
    expect(creative.periods.life).toMatchObject({ spend: 75, purchases: 4 });
  });

  it('запущене сьогодні з відомим файлом уже видно, а новий файл чекає до завтра', async () => {
    await sync();
    cabinet.ads.push({ id: '70004', creative: '80004', days: { 0: { spend: 2 } } });
    cabinet.creatives[80004] = image('aaa');
    // Старе оголошення щойно вимкнули, тож файл крутиться лише завдяки новому.
    Object.assign(cabinet.ads[0] ?? {}, { status: 'ADSET_PAUSED' });

    expect(await sync()).toMatch(/^Нових креативів немає\./);
    const [creative, ...rest] = await files();
    expect(rest).toEqual([]);
    expect(creative?.ads).toMatchObject([
      { id: '70001', status: 'ADSET_PAUSED' },
      { id: '70002', status: 'PAUSED' },
      { id: '70004', status: 'ACTIVE', first: today(), periods: { life: { spend: 0 } } },
    ]);
    expect(creative && isRunning(creative)).toBe(true);
    expect(await listAds(workspace.id)).toMatchObject([{ endedAt: null }]);
  });

  it('коли в оголошенні замінили картинку, уся його історія переходить до нової', async () => {
    cabinet.ads = cabinet.ads.slice(0, 1);
    await sync();
    cabinet.ads[0] = {
      id: '70001',
      creative: '80009',
      days: { 40: { spend: 30 }, 3: { spend: 20, purchases: 2 }, 1: { spend: 10 } },
    };
    cabinet.creatives[80009] = image('bbb');

    expect(await sync()).toMatch(/^Нових креативів: 1\./);
    expect(await files()).toMatchObject([{ card: { no: 2 }, periods: { life: { spend: 60 } } }]);
    expect(await getAd(workspace.id, 1)).toMatchObject({ endedAt: today() });
    expect(await getAd(workspace.id, 2)).toMatchObject({ startedAt: ago(40), endedAt: null });
  });

  it('оголошення, якого Meta більше не показує, лишається з цифрами', async () => {
    await sync();
    cabinet.ads.splice(1, 1);
    await sync();
    const [, second] = first(await files()).ads;
    expect(second).toMatchObject({ status: 'DELETED', periods: { life: { spend: 8 } } });
  });

  it('довгий список оголошень читає до кінця', async () => {
    cabinet.pageSize = 1;
    await sync();
    expect(first(await files()).ads).toHaveLength(2);
    expect(asked().filter(({ input }) => input.date_preset === 'maximum')).toHaveLength(3);
  });

  it('довгу історію питає частинами, щоб Meta не обрізала відповідь', async () => {
    const days = Object.fromEntries(
      Array.from({ length: 700 }, (_, day) => [day + 1, { spend: 1 }]),
    );
    cabinet.ads = ['70011', '70012', '70013'].map((id) => ({ id, creative: '80001', days }));
    await sync();
    expect(first(await files()).periods.life.spend).toBe(2100);
    expect(asked().filter(({ input }) => input.object_ids)).toHaveLength(3);
  });
});

describe('Коли Meta відповіла не все', () => {
  it('рахує те, що мовчить, і дочитує наступного разу', async () => {
    cabinet.ads.push({ id: '70005', creative: '80005', days: { 5: { spend: 40 } } });
    cabinet.creatives[80005] = image('bbb');
    let silent = true;
    replyWith((call) =>
      silent && call.tool === 'ads_get_creatives'
        ? JSON.stringify({
            ad_creatives: [
              { id: '80001', ...image('aaa') },
              { id: '80002', ...image('aaa') },
            ],
          })
        : answer(call),
    );

    expect(await sync()).toBe(
      'Нових креативів: 1. Meta не відповіла про 2 оголошення. Спробуй ще раз.',
    );
    // Картка кабінету показує, що бачить не все, а не вдає, ніби цифри повні.
    expect(await account()).toMatchObject({ readUntil: null, unseenSpend: 40 });

    silent = false;
    expect(await sync()).toMatch(/^Нових креативів: 1\. Цифри до/);
    expect(await account()).toMatchObject({ readUntil: ago(1), unseenSpend: 0 });
    expect((await files()).map(({ periods }) => periods.life.spend)).toEqual([68, 40]);
  });

  it('помічає витрати, яких немає в жодному оголошенні', async () => {
    cabinet.hidden = 12.5;
    await sync();
    expect(await account()).toMatchObject({ unseenSpend: 12.5 });
  });

  it('без списку оголошень нічого не чіпає', async () => {
    await sync();
    replyWith(() => 'No active ad account');
    await expect(sync()).rejects.toThrow('No active ad account');
    expect(first(await files()).ads.map(({ status }) => status)).toEqual(['ACTIVE', 'PAUSED']);
  });

  it('порожній кабінет так і називає', async () => {
    cabinet.ads = [];
    expect(await sync()).toBe('У цьому кабінеті ще немає витрат на рекламу.');
    cabinet.ads = [{ id: '70003', creative: '80003', days: { 0: { spend: 1 } } }];
    expect(await sync()).toBe('Реклама запущена сьогодні, перші цифри будуть завтра.');
    expect(await listAds(workspace.id)).toEqual([]);
  });
});

describe('Картинки кабінету', () => {
  beforeEach(() => {
    cabinet.ads = [
      { id: '70001', creative: '80001', days: { 1: { spend: 30 } } },
      { id: '70002', creative: '80002', days: { 1: { spend: 20 } } },
      { id: '70003', creative: '80003', days: { 1: { spend: 10 } } },
      { id: '70004', creative: '80004', days: { 1: { spend: 5 } } },
    ];
    cabinet.creatives = {
      80001: { video_id: '90001', title: 'Відео', body: 'Кружка в дорозі' },
      80002: { product_set_id: '60001', title: '{{product.name}}', body: 'Усе для дому' },
      80003: image('zzz'),
      80004: { title: 'Допис', body: 'Без файла' },
    };
    cabinet.covers = { 80001: 'bbb', 80004: null };
  });

  it('для відео бере обкладинку, для каталогу картинки не чекає', async () => {
    expect(await sync()).toMatch(/Без картинки: 2\.$/);
    const cards = (await files()).map(({ kind, card, coverPending }) => ({
      kind,
      title: card.title,
      cover: card.cover !== null,
      coverPending,
    }));
    expect(cards).toEqual([
      { kind: 'video', title: 'Відео', cover: true, coverPending: false },
      { kind: 'set', title: '', cover: false, coverPending: false },
      { kind: 'image', title: 'Термокружка −20%', cover: false, coverPending: false },
      { kind: 'image', title: 'Допис', cover: false, coverPending: false },
    ]);

    // Meta вже сказала, що решти картинок не має: вдруге не питаємо.
    vi.mocked(runCli).mockClear();
    expect(await sync()).not.toMatch(/Без картинки/);
    expect(asked().every(({ tool }) => tool === 'ads_get_ad_entities')).toBe(true);
  });

  it('невдале завантаження повторює наступного разу, а цифри лишає', async () => {
    vi.mocked(readAdImage).mockRejectedValueOnce(new Error('Немає звʼязку'));
    expect(await sync()).toMatch(/Без картинки: 3\.$/);
    expect(await files()).toHaveLength(4);
    await sync();
    expect(first(await files()).card.cover).not.toBeNull();
  });

  it('без відповіді про картинки цифри все одно збережено', async () => {
    replyWith((call) => (call.tool === 'ads_get_ad_images' ? 'Server Error' : answer(call)));
    expect(await sync()).toMatch(/Картинки не завантажились, спробуй оновити ще раз\.$/);
    expect(first(await files())).toMatchObject({
      coverPending: true,
      periods: { life: { spend: 30 } },
    });

    replyWith(answer);
    await sync();
    expect(first(await files()).card.cover).not.toBeNull();
  });
});

describe('Оновлення кнопкою', () => {
  const finished = async () => {
    await startJob(workspace, 'sync', 'http://127.0.0.1:3100');
    await vi.waitFor(() => expect(jobOf(workspace.id)?.status).not.toBe('running'), 10_000);
    return jobOf(workspace.id);
  };

  it('перечитує всі кабінети простору й розповідає про кожен', async () => {
    await linkAccount(workspace.id, { id: '500600700801', name: 'Другий', currency: 'UAH' });
    expect(await finished()).toMatchObject({
      status: 'done',
      message: expect.stringMatching(/^Кабінет: Нових креативів: 1\. .+ Другий: Нових креативів/),
    });
  });

  it('кабінет із закритим доступом не заважає прочитати решту', async () => {
    await linkAccount(workspace.id, { id: '500600700801', name: 'Другий', currency: 'UAH' });
    replyWith((call) =>
      call.input.ad_account_id === '500600700800' ? 'Permission denied' : answer(call),
    );
    expect(await finished()).toMatchObject({
      status: 'failed',
      message: expect.stringMatching(
        /^Кабінет: Замість даних Meta відповіла: «Permission denied»\. Другий: Нових креативів: 1\./,
      ),
    });
  });

  it('без кабінету каже, що робити', async () => {
    await unlinkAccount(workspace.id, (await account()).id);
    expect(await finished()).toMatchObject({
      status: 'failed',
      message: 'Спершу підключи кабінет на сторінці «Креативи».',
    });
  });
});

describe('Ціль', () => {
  it('загальна діє на кабінет, а своя лише на один файл', async () => {
    await sync();
    const { id } = await account();
    await setTarget(workspace.id, id, 15);
    await setOwnTarget(workspace.id, 1, 40.5);
    expect(await account()).toMatchObject({ targetCost: 15 });
    expect(await files()).toMatchObject([{ ownTarget: 40.5 }]);

    await setTarget(workspace.id, id, null);
    await setOwnTarget(workspace.id, 1, null);
    expect(await account()).toMatchObject({ targetCost: null });
    expect(await files()).toMatchObject([{ ownTarget: null }]);
    await expect(setOwnTarget(workspace.id, 99, 10)).rejects.toThrow('Такої реклами вже немає');
  });

  it('оновлення цілей не чіпає', async () => {
    await sync();
    await setTarget(workspace.id, (await account()).id, 15);
    await setOwnTarget(workspace.id, 1, 40);
    await sync();
    expect(await account()).toMatchObject({ targetCost: 15 });
    expect(await files()).toMatchObject([{ ownTarget: 40 }]);
  });
});

describe('Кабінет у просторі', () => {
  it('картку з кабінету не видалити окремо: інакше не зійшлися б суми', async () => {
    await sync();
    await expect(deleteAd(workspace.id, 1)).rejects.toThrow('Ця картка з кабінету');
    expect(await listAds(workspace.id)).toHaveLength(1);
  });

  it('разом з кабінетом зникають його цифри й картки, а решта дошки лишається', async () => {
    await sync();
    expect(await listMedia(workspace.id, 1)).toHaveLength(1);
    await unlinkAccount(workspace.id, (await account()).id);
    expect(await listAccounts(workspace.id)).toEqual([]);
    expect(await listAds(workspace.id)).toEqual([]);
    expect(await loadDays(workspace.id, 1)).toEqual([]);
  });

  it('повторне підключення лише оновлює назву', async () => {
    await sync();
    await linkAccount(workspace.id, { id: '500600700800', name: 'Нова назва', currency: 'USD' });
    expect(await listAccounts(workspace.id)).toMatchObject([
      { name: 'Нова назва', readUntil: ago(1) },
    ]);
  });

  it('список доступних кабінетів читає сторінками', async () => {
    const row = (id: string, more = {}) => ({
      ad_account_id: id,
      ad_account_name: `Кабінет ${id}`,
      business_name: 'Лісова Кружка',
      currency: 'USD',
      is_queryable: true,
      ...more,
    });
    replyWith(({ input }) =>
      JSON.stringify(
        input.cursor
          ? {
              ad_accounts: [
                row('500600700801', {
                  is_queryable: false,
                  not_queryable_reason: 'Кабінет вимкнено',
                }),
              ],
            }
          : { ad_accounts: [row('500600700800')], next_cursor: 'далі' },
      ),
    );
    expect(await listMetaAccounts()).toMatchObject([
      { id: '500600700800', owner: 'Лісова Кружка', closed: null },
      { id: '500600700801', closed: 'Кабінет вимкнено' },
    ]);
  });
});
