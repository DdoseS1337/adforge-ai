import { randomBytes } from 'node:crypto';
import { access, readdir, readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { parseSite } from '@/domain/links';
import { today } from '@/domain/time';
import {
  createAd,
  deleteAd,
  getAd,
  listAds,
  listMedia,
  saveAnalysis,
  setTag,
  updateAd,
} from '@/server/ads';
import { addBrand, adoptAdvertisers, deleteBrand, listBrands, updateBrand } from '@/server/brands';
import { inWorkspace } from '@/server/db';
import { createIdea, listIdeas } from '@/server/ideas';
import { filePath, MediaError, storeUpload } from '@/server/media';
import { brands } from '@/server/schema';
import { findWorkspace } from '@/server/workspaces';
import { newWorkspace, sampleAnalysis } from './helpers';

/** Щоразу інша картинка з шуму, щоб тести не вважали їх однаковими. */
const picture = (width = 120, height = 160) =>
  sharp(randomBytes(12 * 16 * 3), { raw: { width: 12, height: 16, channels: 3 } })
    .resize(width, height, { kernel: 'cubic' })
    .png()
    .toBuffer();

async function addBrandRow(workspaceId: string, name: string, kind: 'own' | 'competitor') {
  const [brand] = await inWorkspace(workspaceId, (tx) =>
    tx.insert(brands).values({ workspaceId, name, kind }).returning(),
  );
  if (!brand) throw new Error('Бренд не зберігся');
  return brand;
}

const fileExists = (workspaceId: string, sha256: string) =>
  access(filePath(workspaceId, sha256, 'original')).then(
    () => true,
    () => false,
  );

describe('збереження реклами', () => {
  it('та сама картинка вдруге не створює копію, а повертає рекламу як активну', async () => {
    const { id } = await newWorkspace();
    const file = await storeUpload(id, await picture());
    const first = await createAd(id, { files: [file] });
    await updateAd(id, first.no, { lastSeenAt: '2026-11-01', endedAt: '2026-11-05' });

    expect(await createAd(id, { files: [file] })).toEqual({
      no: first.no,
      existed: true,
      similarNo: null,
    });
    expect(await listAds(id)).toMatchObject([{ lastSeenAt: today(), endedAt: null }]);
    expect(await listMedia(id, first.no)).toHaveLength(1);
  });

  it('схожу картинку показує людині, але сам не обʼєднує', async () => {
    const { id } = await newWorkspace();
    const names = await readdir('demo/ads');
    const add = async (image: Buffer) => createAd(id, { files: [await storeUpload(id, image)] });

    for (const [index, name] of names.entries()) {
      const added = await add(await readFile(`demo/ads/${name}`));
      expect(added, name).toEqual({ no: index + 1, existed: false, similarNo: null });
    }
    for (const [index, name] of names.entries()) {
      const { width, height } = await sharp(`demo/ads/${name}`).metadata();
      const edge = { left: 6, top: 6, width: width - 12, height: height - 12 };
      const copy = sharp(`demo/ads/${name}`).extract(edge).resize(400).jpeg({ quality: 60 });
      const added = await add(await copy.toBuffer());
      expect(added, name).toMatchObject({ existed: false, similarNo: index + 1 });
    }
    // Тут обробляється вся демонстраційна реклама двічі: на зайнятому процесорі це довго.
  }, 20_000);

  it('впізнає рекламу за номером у бібліотеці', async () => {
    const { id } = await newWorkspace();
    const ad = { source: 'meta', externalId: '731905528416' } as const;
    await createAd(id, ad);
    expect(await createAd(id, ad)).toMatchObject({ no: 1, existed: true });
    expect(await createAd(id, { ...ad, source: 'tiktok' })).toMatchObject({ existed: false });
  });

  it('впізнає рекламу за номером копії, запущеної разом із нею', async () => {
    const { id } = await newWorkspace();
    const copies = ['900000000000001', '900000000000002'];
    await createAd(id, { source: 'meta', externalId: '900000000000001', copies });
    const copy = { source: 'meta', externalId: '900000000000002' } as const;
    expect(await createAd(id, copy)).toMatchObject({ no: 1, existed: true });
  });

  it('одночасні додавання отримують різні номери', async () => {
    const { id } = await newWorkspace();
    const added = await Promise.all(Array.from({ length: 6 }, () => createAd(id, {})));
    expect(added.map((ad) => ad.no).sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('разом із рекламою зникає файл, якщо він більше ніде не потрібен', async () => {
    const { id } = await newWorkspace();
    const [shared, single] = await Promise.all([
      picture().then((bytes) => storeUpload(id, bytes)),
      picture().then((bytes) => storeUpload(id, bytes)),
    ]);
    const cover = await picture().then((bytes) => storeUpload(id, bytes));
    await createAd(id, { files: [shared, single] });
    await createAd(id, { files: [cover, shared] });

    await deleteAd(id, 1);
    expect(await fileExists(id, single.sha256)).toBe(false);
    expect(await fileExists(id, shared.sha256)).toBe(true);
  });

  it('тип файла визначає за вмістом і пояснює відмову', async () => {
    const { id } = await newWorkspace();
    await expect(storeUpload(id, Buffer.from('<svg/>'))).rejects.toThrow(MediaError);
    await expect(storeUpload(id, Buffer.alloc(0))).rejects.toThrow('Файл порожній');
    const video = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom0000')]);
    expect(await storeUpload(id, video)).toMatchObject({ kind: 'video', mime: 'video/mp4' });
  });
});

describe('розбір', () => {
  it('дозаповнює порожнє зі знімка', async () => {
    const { id } = await newWorkspace();
    const brand = await addBrandRow(id, 'Північ', 'competitor');
    const { no } = await createAd(id, {});
    const saved = await saveAnalysis(
      id,
      no,
      sampleAnalysis({
        advertiser: 'ПІВНІЧ',
        startedAt: '2026-11-17',
        libraryId: '731905528416',
        body: 'Підйом о четвертій',
      }),
      'claude',
    );
    expect(saved).toEqual({
      filled: ['бренд', 'дата початку', 'текст', 'номер у бібліотеці'],
      advertiserUnknown: null,
    });
    expect(await getAd(id, no)).toMatchObject({
      brand: { id: brand.id },
      startedAt: '2026-11-17',
      source: 'meta',
      externalId: '731905528416',
      link: 'https://www.facebook.com/ads/library/?id=731905528416',
      copyText: 'Підйом о четвертій',
      analyzed: true,
    });
  });

  describe('коли «Знайти нове» вже завело картку цієї реклами', () => {
    const copies = ['900000000000001', '900000000000002'];
    const found = {
      source: 'meta',
      externalId: '900000000000001',
      link: 'https://www.facebook.com/ads/library/?id=900000000000001',
      title: 'Термокружка −20%',
      startedAt: '2026-11-09',
      copies,
    } as const;
    const seen = sampleAnalysis({ libraryId: '900000000000002', advertiser: 'Не з нашого списку' });

    it('лишає одну: зі знімком і з даними бібліотеки', async () => {
      const { id } = await newWorkspace();
      const brand = await addBrandRow(id, 'Північ', 'competitor');
      await createAd(id, { ...found, copies: [...copies], brandId: brand.id });
      const { no } = await createAd(id, {});

      expect(await saveAnalysis(id, no, seen, 'claude')).toMatchObject({
        filled: ['номер у бібліотеці'],
        advertiserUnknown: null,
      });
      expect(await listAds(id)).toMatchObject([
        { ...found, no, copies, brand: { id: brand.id }, analyzed: true },
      ]);
    });

    it('не чіпає її, якщо людина вже щось у ній записала', async () => {
      const { id } = await newWorkspace();
      await createAd(id, { ...found, copies: [...copies] });
      await updateAd(id, 1, { note: 'Гарний хук' });
      const { no } = await createAd(id, {});

      expect((await saveAnalysis(id, no, seen, 'claude')).filled).toEqual([]);
      expect(await listAds(id)).toMatchObject([
        { no: 2, externalId: null },
        { no: 1, externalId: '900000000000001' },
      ]);
    });
  });

  it('не чіпає те, що ввела людина', async () => {
    const { id } = await newWorkspace();
    const { no } = await createAd(id, { startedAt: '2026-10-01', copyText: 'Свій текст' });
    const analysis = sampleAnalysis(
      { startedAt: '2026-11-17', body: 'Текст зі знімка', advertiser: 'Хтось новий' },
      { angle: 'money' },
    );
    expect(await saveAnalysis(id, no, analysis, 'claude')).toEqual({
      filled: [],
      advertiserUnknown: 'Хтось новий',
    });
    expect(await getAd(id, no)).toMatchObject({
      startedAt: '2026-10-01',
      copyText: 'Свій текст',
    });

    await setTag(id, no, 'angle', 'comfort');
    await saveAnalysis(id, no, sampleAnalysis({}, { angle: 'time' }), 'claude');
    const ad = await getAd(id, no);
    expect(ad?.tags.angle).toBe('comfort');
    expect(ad?.tagDetails.find((tag) => tag.dimension === 'angle')).toMatchObject({
      corrected: true,
      modelValue: 'time',
    });
  });

  it('мітка людини до розбору це не виправлення', async () => {
    const { id } = await newWorkspace();
    const { no } = await createAd(id, {});
    await setTag(id, no, 'hook', 'question');
    const hook = async () =>
      (await getAd(id, no))?.tagDetails.find((tag) => tag.dimension === 'hook');
    expect(await hook()).toMatchObject({ value: 'question', corrected: false });
    await saveAnalysis(id, no, sampleAnalysis({}, { hook: 'price' }), 'claude');
    expect(await hook()).toMatchObject({ value: 'question', corrected: true });
  });

  it('дату початку з майбутнього не бере', async () => {
    const { id } = await newWorkspace();
    const { no } = await createAd(id, {});
    const { filled } = await saveAnalysis(
      id,
      no,
      sampleAnalysis({ startedAt: '2099-01-01' }),
      'claude',
    );
    expect(filled).toEqual([]);
  });

  it('людина може прибрати мітку зовсім', async () => {
    const { id } = await newWorkspace();
    const { no } = await createAd(id, {});
    await saveAnalysis(id, no, sampleAnalysis({}, { offer: 'gift' }), 'claude');
    await setTag(id, no, 'offer', null);
    expect((await getAd(id, no))?.tags.offer).toBeNull();
    await expect(setTag(id, no, 'offer', 'вигадане')).rejects.toThrow('словнику');
  });
});

describe('бренди та ідеї', () => {
  it('видалений бренд не забирає рекламу з собою', async () => {
    const { id } = await newWorkspace();
    const brand = await addBrandRow(id, 'Ковток', 'competitor');
    await createAd(id, { brandId: brand.id });
    expect(await listBrands(id)).toMatchObject([{ name: 'Ковток', ads: 1, running: 1 }]);
    await deleteBrand(id, brand.id);
    expect(await listAds(id)).toMatchObject([{ no: 1, brand: null }]);
  });

  it('рекламодавець зі знімка стає конкурентом і забирає всю свою рекламу', async () => {
    const { id } = await newWorkspace();
    const known = await addBrandRow(id, 'Північ', 'competitor');
    await createAd(id, { brandId: known.id });
    for (const advertiser of ['Ковток', 'КОВТОК', 'Тепла Чашка']) {
      const { no } = await createAd(id, {});
      await saveAnalysis(id, no, sampleAnalysis({ advertiser }), 'claude');
    }
    expect(await adoptAdvertisers(id, ['Ковток'])).toEqual(['Ковток']);
    expect(await adoptAdvertisers(id, ['ковток'])).toEqual([]);
    expect((await listAds(id)).map((ad) => ad.brand?.name ?? null)).toEqual([
      null,
      'Ковток',
      'Ковток',
      'Північ',
    ]);
    expect(await listBrands(id)).toHaveLength(2);
  });

  it('перейменований бренд забирає рекламу, що чекала на цю назву', async () => {
    const { id } = await newWorkspace();
    const brand = await addBrandRow(id, 'kovtok.example', 'competitor');
    const { no } = await createAd(id, {});
    await saveAnalysis(id, no, sampleAnalysis({ advertiser: 'Ковток' }), 'claude');
    await updateBrand(id, brand.id, { name: 'Ковток', domain: null, metaPageId: null });
    expect((await getAd(id, no))?.brand?.id).toBe(brand.id);
  });

  it('сторінка в соцмережі стає брендом без сайту, а не сайтом соцмережі', async () => {
    const { id } = await newWorkspace();
    const add = (link: string) => {
      const site = parseSite(link);
      if (!site) throw new Error(`Не розібрано: ${link}`);
      return addBrand(id, site, { kind: 'competitor' });
    };
    const { no } = await createAd(id, {});
    await saveAnalysis(id, no, sampleAnalysis({ advertiser: 'kovtok.shop' }), 'claude');

    const { status, brand } = await add('https://www.instagram.com/kovtok.shop/');
    expect(status).toBe('added');
    expect(brand).toMatchObject({
      name: 'kovtok.shop',
      domain: null,
      socials: { instagram: 'https://www.instagram.com/kovtok.shop' },
    });
    expect((await getAd(id, no))?.brand?.id).toBe(brand.id);

    // Те саме посилання й інша сторінка того самого бренду нового конкурента не створюють.
    expect((await add('instagram.com/Kovtok.Shop/reels')).status).toBe('exists');
    expect(await add('https://www.tiktok.com/@kovtok.shop')).toMatchObject({
      status: 'exists',
      brand: { id: brand.id, socials: { tiktok: 'https://www.tiktok.com/@kovtok.shop' } },
    });
    expect((await add('https://www.instagram.com/kovtok.ua/')).status).toBe('added');
    expect((await listBrands(id)).map(({ name, socials }) => [name, Object.keys(socials)])).toEqual(
      [
        ['kovtok.shop', ['tiktok', 'instagram']],
        ['kovtok.ua', ['instagram']],
      ],
    );
  });

  it('двом брендам один сайт не дає', async () => {
    const { id } = await newWorkspace();
    await inWorkspace(id, (tx) =>
      tx.insert(brands).values({
        workspaceId: id,
        name: 'Північ',
        kind: 'competitor',
        domain: 'pivnich.example',
      }),
    );
    const other = await addBrandRow(id, 'Ковток', 'competitor');
    await expect(
      updateBrand(id, other.id, { name: 'Ковток', domain: 'pivnich.example', metaPageId: null }),
    ).rejects.toThrow('Північ');
  });

  it('ідея памʼятає, на що спирається, а неіснуючу рекламу не приймає', async () => {
    const { id } = await newWorkspace();
    await createAd(id, {});
    const idea = {
      title: 'Проба',
      product: '',
      hookText: '',
      scene: '',
      offer: '',
      cta: '',
      why: '',
    };
    await createIdea(id, idea, { adNos: [1, 1], author: 'person' });
    expect(await listIdeas(id)).toMatchObject([{ no: 1, status: 'new', sources: [{ no: 1 }] }]);
    await expect(createIdea(id, idea, { adNos: [99], author: 'claude' })).rejects.toThrow('99');
    expect(await listIdeas(id)).toHaveLength(1);
  });

  it('будь-яка зміна піднімає номер версії, за яким сторінка оновлює себе', async () => {
    const workspace = await newWorkspace();
    await createAd(workspace.id, {});
    const after = await findWorkspace(workspace.slug);
    expect(after?.revision).toBeGreaterThan(workspace.revision);
  });
});
