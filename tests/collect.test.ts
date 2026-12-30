import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Library } from '@/domain/library';
import { addDays, today } from '@/domain/time';
import { createAd, deleteAd, getAd, listAds, updateAd } from '@/server/ads';
import { addBrand, listBrands, updateBrand } from '@/server/brands';
import { jobOf, startJob } from '@/server/claude';
import { askLibrary, saveLibrary } from '@/server/library';
import type { Workspace } from '@/server/schema';
import { newWorkspace } from './helpers';

vi.mock('@/server/library', async (original) => ({
  ...(await original<typeof import('@/server/library')>()),
  askLibrary: vi.fn(),
}));

const PAGE = '100200300400500';
const START = addDays(today(), -40);

const library = (ids: string[], changes: Partial<Library['launches'][number]> = {}): Library => ({
  launches: ids.length
    ? [{ id: ids[0] ?? '', ids, title: 'Термокружка −20%', startedAt: START, ...changes }]
    : [],
  complete: true,
});

let workspace: Workspace;

async function brandWithPage(name: string, metaPageId: string | null = PAGE) {
  const site = {
    network: 'instagram' as const,
    url: `https://instagram.com/${name}`,
    handle: name,
  };
  const { brand } = await addBrand(workspace.id, { profile: site }, { kind: 'competitor' });
  await updateBrand(workspace.id, brand.id, { name, domain: null, metaPageId });
  return findBrand(brand.id);
}

async function findBrand(id: string) {
  const brand = (await listBrands(workspace.id)).find((row) => row.id === id);
  if (!brand) throw new Error('Бренд зник');
  return brand;
}

beforeEach(async () => {
  workspace = await newWorkspace();
  vi.mocked(askLibrary).mockReset();
});

describe('Звірка дошки з бібліотекою Meta', () => {
  it('новий запуск стає однією карткою, повторна перевірка її не дублює', async () => {
    const brand = await brandWithPage('pivnich');
    const found = library(['900000000000001', '900000000000002', '900000000000003']);

    expect(await saveLibrary(workspace.id, brand, found)).toEqual({ added: 1, gone: 0 });
    expect(await saveLibrary(workspace.id, brand, found)).toEqual({ added: 0, gone: 0 });

    expect(await listAds(workspace.id)).toMatchObject([
      {
        brand: { id: brand.id },
        source: 'meta',
        externalId: '900000000000001',
        link: 'https://www.facebook.com/ads/library/?id=900000000000001',
        title: 'Термокружка −20%',
        copies: ['900000000000001', '900000000000002', '900000000000003'],
        startedAt: START,
        days: 40,
        cover: null,
      },
    ]);
    expect((await findBrand(brand.id)).reviewedAt).toBe(today());
  });

  it('зникла реклама закривається днем, коли її бачили востаннє, і відкривається знову', async () => {
    const brand = await brandWithPage('pivnich');
    await saveLibrary(workspace.id, brand, library(['900000000000001']));
    const seen = addDays(today(), -7);
    await updateAd(workspace.id, 1, { lastSeenAt: seen });

    expect(await saveLibrary(workspace.id, brand, library([]))).toEqual({ added: 0, gone: 1 });
    expect(await getAd(workspace.id, 1)).toMatchObject({ endedAt: seen, days: 33 });

    await saveLibrary(workspace.id, brand, library(['900000000000001']));
    expect(await getAd(workspace.id, 1)).toMatchObject({ endedAt: null, lastSeenAt: today() });
  });

  it('картка переходить на живу копію, коли її оголошення вимкнули', async () => {
    const brand = await brandWithPage('pivnich');
    await saveLibrary(workspace.id, brand, library(['900000000000001', '900000000000002']));
    await saveLibrary(workspace.id, brand, library(['900000000000002']));

    expect(await listAds(workspace.id)).toMatchObject([
      {
        externalId: '900000000000002',
        link: 'https://www.facebook.com/ads/library/?id=900000000000002',
        copies: ['900000000000002'],
        endedAt: null,
      },
    ]);
  });

  it('додану вручну рекламу доповнює й віддає бренду, а введене людиною лишає', async () => {
    const brand = await brandWithPage('pivnich');
    await createAd(workspace.id, {
      source: 'meta',
      externalId: '900000000000002',
      copyText: 'Моє',
    });
    await updateAd(workspace.id, 1, { note: 'Гарний хук' });

    const found = library(['900000000000001', '900000000000002']);
    expect(await saveLibrary(workspace.id, brand, found)).toEqual({ added: 0, gone: 0 });
    expect(await getAd(workspace.id, 1)).toMatchObject({
      brand: { id: brand.id },
      externalId: '900000000000002',
      startedAt: START,
      copies: ['900000000000001', '900000000000002'],
      copyText: 'Моє',
      note: 'Гарний хук',
    });
  });

  it('видалену картку не повертає', async () => {
    const brand = await brandWithPage('pivnich');
    await saveLibrary(workspace.id, brand, library(['900000000000001', '900000000000002']));
    await deleteAd(workspace.id, 1);

    const again = library(['900000000000002']);
    expect(await saveLibrary(workspace.id, await findBrand(brand.id), again)).toEqual({
      added: 0,
      gone: 0,
    });
    expect(await listAds(workspace.id)).toEqual([]);
  });

  it('дві картки однієї реклами не заважають перевірці', async () => {
    const brand = await brandWithPage('pivnich');
    await createAd(workspace.id, { source: 'meta', externalId: '900000000000001' });
    await createAd(workspace.id, { source: 'meta', externalId: '900000000000002' });
    await saveLibrary(workspace.id, brand, library(['900000000000001', '900000000000002']));

    await saveLibrary(workspace.id, brand, library(['900000000000002']));
    expect((await listAds(workspace.id)).map((ad) => ad.externalId)).toEqual([
      '900000000000002',
      '900000000000001',
    ]);
  });

  it('рекламу іншого бренду не закриває', async () => {
    const brand = await brandWithPage('pivnich');
    const other = await brandWithPage('kovtok', '100200300400501');
    await saveLibrary(workspace.id, other, library(['900000000000001']));

    expect(await saveLibrary(workspace.id, brand, library([]))).toEqual({ added: 0, gone: 0 });
    expect(await getAd(workspace.id, 1)).toMatchObject({ endedAt: null });
  });
});

describe('Кнопка «Знайти нове»', () => {
  const finish = () =>
    vi.waitFor(() => {
      const job = jobOf(workspace.id);
      if (job?.status === 'running') throw new Error('Ще працює');
      return job;
    }, 10_000);

  it('питає лише про бренди зі сторінкою й каже, хто не відповів', async () => {
    await brandWithPage('pivnich');
    await brandWithPage('kovtok', '100200300400501');
    await brandWithPage('bez-storinky', null);
    vi.mocked(askLibrary).mockResolvedValue(new Map([[PAGE, library(['900000000000001'])]]));

    expect(await startJob(workspace, 'collect', '')).toMatchObject({ total: 2 });
    expect(await finish()).toMatchObject({
      status: 'done',
      done: 2,
      message: 'Додано 1 нову рекламу. Meta не відповіла про kovtok. Спробуй ще раз.',
    });
    expect(askLibrary).toHaveBeenCalledExactlyOnceWith([PAGE, '100200300400501'], 'UA');
  });

  it('попереджає, коли Meta віддала не все', async () => {
    await brandWithPage('pivnich');
    const cut = { ...library(['900000000000001']), complete: false };
    vi.mocked(askLibrary).mockResolvedValue(new Map([[PAGE, cut]]));

    await startJob(workspace, 'collect', '');
    expect((await finish())?.message).toBe(
      'Додано 1 нову рекламу. Не весь список: pivnich. Meta віддає лише 50 найновіших оголошень сторінки.',
    );
  });

  it('пояснює, чому не вийшло', async () => {
    await brandWithPage('pivnich');
    vi.mocked(askLibrary).mockRejectedValue(new Error('Claude не бачить конектора Meta.'));

    await startJob(workspace, 'collect', '');
    expect(await finish()).toMatchObject({
      status: 'failed',
      message: 'Claude не бачить конектора Meta.',
    });
  });

  it('запит до бази людині не показує', async () => {
    await brandWithPage('pivnich');
    const failure = new Error('Failed query: update "brands" set …', { cause: { code: '40001' } });
    vi.mocked(askLibrary).mockRejectedValue(failure);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    await startJob(workspace, 'collect', '');
    expect(await finish()).toMatchObject({
      status: 'failed',
      message: 'Не вдалося зберегти. Спробуй ще раз.',
    });
    expect(log).toHaveBeenCalledWith(failure);
    log.mockRestore();
  });
});
