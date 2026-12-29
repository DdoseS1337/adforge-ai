import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { createAd, deleteAd } from '@/server/ads';
import { inWorkspace } from '@/server/db';
import { storeUpload } from '@/server/media';
import { brands, shots } from '@/server/schema';
import {
  addProduct,
  cutProduct,
  deleteProduct,
  findProductFile,
  findShot,
  listProducts,
  listShots,
  repeatShot,
  updateProduct,
} from '@/server/studio';
import { studioIdle } from '@/server/studio-run';
import { drawPlainly, productPhoto } from './fake-comfy';
import { newWorkspace } from './helpers';
import {
  comfy,
  fileOf,
  isStored,
  rowsOf,
  studio,
  studioWithPicture,
  withComfy,
} from './studio-kit';

withComfy();

describe('товар', () => {
  it('на звичайному фото вирізає модель, а готове фото без тла нікуди не йде', async () => {
    const { id } = await newWorkspace();
    await addProduct(id, { name: 'Без тла', photo: await productPhoto() });
    expect(comfy.jobs).toHaveLength(0);
    await addProduct(id, {
      name: 'На тлі',
      photo: await productPhoto({ background: '#e6e6e6', hue: 60 }),
    });
    await studioIdle(id);
    expect(comfy.jobs.map(({ kind }) => kind)).toEqual(['cutout']);

    const cards = await listProducts(id);
    expect(cards.map(({ name }) => name)).toEqual(['Без тла', 'На тлі']);
    for (const { cutoutSha256 } of cards) {
      const { hasAlpha } = await sharp(await fileOf(id, cutoutSha256)).metadata();
      expect(hasAlpha).toBe(true);
      expect(await findProductFile(id, cutoutSha256 ?? '')).toMatchObject({ mime: 'image/png' });
    }
    // Вирізання не файл для схвалення, тож серед готового його немає.
    expect(await listShots(id)).toEqual([]);
  });

  it('якщо модель нічого не вирізала, про це сказано, і можна спробувати ще', async () => {
    const { id } = await newWorkspace();
    comfy.draw = async ({ image }) => {
      const { width, height } = await sharp(image).metadata();
      const empty = { create: { width, height, channels: 3 as const, background: '#000' } };
      return { bytes: await sharp(empty).png().toBuffer(), type: 'image/png' };
    };
    const photo = await productPhoto({ background: '#e6e6e6' });
    const productId = await addProduct(id, { name: 'Кружка', photo });
    await studioIdle(id);
    const [card] = await listProducts(id);
    expect(card).toMatchObject({ cutoutSha256: null, cutting: { status: 'failed' } });
    expect(card?.cutting?.error).toContain('не відділила товар від тла');

    comfy.draw = drawPlainly;
    await cutProduct(id, productId);
    await studioIdle(id);
    expect((await listProducts(id))[0]?.cutoutSha256).not.toBeNull();
  });

  it('чужої реклами з дошки студія не бере, навіть зменшеної й перезбереженої', async () => {
    const { id } = await newWorkspace();
    const [rival] = await inWorkspace(id, (tx) =>
      tx.insert(brands).values({ workspaceId: id, name: 'Північ', kind: 'competitor' }).returning(),
    );
    const ad = await readFile('demo/ads/k1.webp');
    await createAd(id, { brandId: rival?.id ?? null, files: [await storeUpload(id, ad)] });
    const copy = await sharp(ad).resize({ height: 700 }).jpeg({ quality: 70 }).toBuffer();
    await expect(addProduct(id, { name: 'Чуже', photo: copy })).rejects.toThrow(
      /чужа реклама К-001/,
    );
    expect(await listProducts(id)).toEqual([]);
    expect(comfy.jobs).toHaveLength(0);
  });

  it('те саме фото двічі не додається, замале теж', async () => {
    const { id } = await studio();
    await expect(addProduct(id, { name: 'Ще раз', photo: await productPhoto() })).rejects.toThrow(
      'вже є в студії',
    );
    const small = await productPhoto({}, [300, 400]);
    await expect(addProduct(id, { name: 'Дрібне', photo: small })).rejects.toThrow('замале');
    await expect(addProduct(id, { name: 'Не фото', photo: Buffer.from('текст') })).rejects.toThrow(
      'Не вдалося прочитати',
    );
    expect(await listProducts(id)).toHaveLength(1);
  });

  it('видаляється разом зі своїми файлами, але спільного з дошкою не чіпає', async () => {
    const { id, productId } = await studioWithPicture();
    const [product] = await listProducts(id);
    const [shot] = await rowsOf(id);
    const shared = await storeUpload(id, await fileOf(id, product?.photoSha256));
    const { no } = await createAd(id, { files: [shared] });

    await deleteProduct(id, productId);
    expect(await rowsOf(id)).toEqual([]);
    expect(await isStored(id, shot?.sha256)).toBe(false);
    expect(await isStored(id, product?.cutoutSha256)).toBe(false);
    expect(await isStored(id, product?.photoSha256)).toBe(true);
    await deleteAd(id, no);
    expect(await isStored(id, product?.photoSha256)).toBe(false);
  });

  it('доки товар малюється, його вигляд не змінити: готове звіряють саме з ним', async () => {
    const { id, productId, order } = await studio();
    comfy.finish = () => null;
    await order();
    await expect.poll(async () => (await rowsOf(id))[0]?.status).toBe('running');
    await expect(updateProduct(id, productId, { seeThrough: true })).rejects.toThrow('ще малює');
    await expect(cutProduct(id, productId)).rejects.toThrow('ще малює');
    await expect(deleteProduct(id, productId)).rejects.toThrow('ще малює');
    await updateProduct(id, productId, { name: 'Інша назва', seeThrough: false });
    comfy.finish = () => 'done';
    await studioIdle(id);
    expect(await listShots(id)).toMatchObject([
      { status: 'done', product: { name: 'Інша назва' } },
    ]);
    await updateProduct(id, productId, { seeThrough: true });
  });

  it('доки товар вирізається ще раз, його нові картинки чекають', async () => {
    const { id, productId, order } = await studio();
    let asked = 0;
    let ready = false;
    comfy.finish = ({ kind }) => {
      asked += 1;
      return kind === 'cutout' && !ready ? null : 'done';
    };
    await cutProduct(id, productId);
    await order();
    await expect.poll(() => asked).toBeGreaterThan(5);
    expect(comfy.jobs.map(({ kind }) => kind)).toEqual(['cutout']);
    ready = true;
    await studioIdle(id);
    expect(comfy.jobs.map(({ kind }) => kind)).toEqual(['cutout', 'scene']);
    expect(await rowsOf(id)).toMatchObject([{ status: 'done' }, { status: 'done' }]);
  });

  it('реклама на дошці не забирає файла, який ще потрібен студії', async () => {
    const { id } = await studio();
    const [product] = await listProducts(id);
    const same = await storeUpload(id, await fileOf(id, product?.photoSha256));
    const { no } = await createAd(id, { files: [same] });
    await deleteAd(id, no);
    expect(await isStored(id, product?.photoSha256)).toBe(true);
  });
});

it('чужий простір не бачить ні товарів, ні файлів', async () => {
  const [mine, other] = [await studioWithPicture(), await newWorkspace()];
  const [product] = await listProducts(mine.id);
  expect(await listProducts(other.id)).toEqual([]);
  expect(await listShots(other.id)).toEqual([]);
  expect(await findShot(other.id, mine.pictureId)).toBeNull();
  expect(await findProductFile(other.id, product?.photoSha256 ?? '')).toBeNull();
  await expect(repeatShot(other.id, mine.pictureId, randomUUID())).rejects.toThrow(
    'Цього файла вже немає',
  );
  // Навіть знаючи номер товару, чужим його в замовлення не поставити.
  const theft = inWorkspace(other.id, (tx) =>
    tx.insert(shots).values({
      workspaceId: other.id,
      productId: product?.id ?? '',
      kind: 'scene',
      key: randomUUID(),
      seed: 1,
    }),
  );
  await expect(theft).rejects.toThrow();
  expect(
    await inWorkspace(mine.id, (tx) =>
      tx.select({ id: shots.id }).from(shots).where(eq(shots.id, mine.pictureId)),
    ),
  ).toHaveLength(1);
});
