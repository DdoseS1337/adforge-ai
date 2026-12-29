import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { loadCounts } from '@/server/overview';
import {
  deleteShot,
  findShot,
  judgeShot,
  listShots,
  orderClip,
  orderTall,
  previewAd,
  repeatShot,
  saveAd,
} from '@/server/studio';
import { studioIdle } from '@/server/studio-run';
import {
  comfy,
  fileOf,
  heldShare,
  isStored,
  rowsOf,
  SLOW,
  studio,
  studioWithPicture,
  withComfy,
} from './studio-kit';

withComfy();

it('у меню видно, скільки ще малюється і скільки чекає на рішення', async () => {
  const { id, order } = await studio();
  comfy.finish = () => null;
  await order({ formats: ['4x5', '1x1'] });
  expect(await loadCounts(id)).toMatchObject({ drawing: 2, undecided: 0 });
  comfy.finish = () => 'done';
  await studioIdle(id);
  expect(await loadCounts(id)).toMatchObject({ drawing: 0, undecided: 2 });
  await judgeShot(id, (await listShots(id))[0]?.id ?? '', 'accepted', null);
  expect(await loadCounts(id)).toMatchObject({ undecided: 1 });
});

describe('що далі з прийнятою картинкою', () => {
  it('без схвалення продовжень немає', async () => {
    const { id, order } = await studio();
    await order({ formats: ['4x5', '1x1'] });
    await studioIdle(id);
    const [tall, square] = await listShots(id);
    const next = { batch: randomUUID(), count: 1 };
    await expect(orderTall(id, { ...next, parentId: tall?.id ?? '' })).rejects.toThrow('прийми');
    await judgeShot(id, tall?.id ?? '', 'rejected', 'light');
    expect((await listShots(id))[0]).toMatchObject({ verdict: 'rejected', reason: 'light' });
    await expect(orderTall(id, { ...next, parentId: tall?.id ?? '' })).rejects.toThrow('прийми');
    await judgeShot(id, square?.id ?? '', 'accepted', null);
    await expect(orderTall(id, { ...next, parentId: square?.id ?? '' })).rejects.toThrow('4:5');
    await expect(
      orderClip(id, { ...next, parentId: square?.id ?? '', camera: 'still' }),
    ).rejects.toThrow('4:5 або 9:16');
  });

  it(
    '9:16 домальовується навколо готової, а з неї виходить ролик',
    async () => {
      const { id, pictureId } = await studioWithPicture();
      await orderTall(id, { batch: randomUUID(), parentId: pictureId, count: 1 });
      await studioIdle(id);
      const tall = (await listShots(id)).find(({ kind }) => kind === 'tall');
      expect(tall).toMatchObject({ status: 'done', format: '9x16', parentId: pictureId });
      expect(comfy.jobs.at(-1)?.inputs).toMatchObject({ width: 928, height: 1664, margin: 48 });
      expect(await heldShare(comfy.jobs.at(-1)?.image ?? Buffer.alloc(0))).toBeGreaterThan(0.6);

      await judgeShot(id, tall?.id ?? '', 'accepted', null);
      const clip = { batch: randomUUID(), parentId: tall?.id ?? '', count: 1 };
      await orderClip(id, { ...clip, camera: 'still' });
      await orderClip(id, { ...clip, batch: randomUUID(), camera: 'moving' });
      await studioIdle(id);
      const [still, moving] = comfy.jobs.slice(-2);
      expect(still?.inputs).toMatchObject({ width: 720, height: 1280 });
      expect(await heldShare(still?.image ?? Buffer.alloc(0))).toBeGreaterThan(0.05);
      expect(await heldShare(moving?.image ?? Buffer.alloc(0))).toBe(0);
      const made = (await rowsOf(id)).filter(({ kind }) => kind === 'clip');
      expect(made).toHaveLength(2);
      for (const { status, mime, sha256, width, height } of made) {
        expect({ status, mime, width, height }).toEqual({
          status: 'done',
          mime: 'video/mp4',
          width: 720,
          height: 1280,
        });
        expect((await fileOf(id, sha256)).includes(Buffer.from('spruce'))).toBe(false);
      }
    },
    SLOW,
  );

  it(
    'текст накладається без моделі, а збережене саме стає прийнятим',
    async () => {
      const { id, pictureId } = await studioWithPicture();
      const text = {
        look: 'calm' as const,
        brand: 'Лісова Кружка',
        headline: 'Кава, що не поспішає',
        price: '790 ₴',
        button: 'Обрати колір',
      };
      const jobs = comfy.jobs.length;
      const { image } = await previewAd(id, pictureId, text);
      expect(await sharp(image).metadata()).toMatchObject({ width: 1080, height: 1350 });
      expect(await listShots(id)).toHaveLength(1);

      const batch = randomUUID();
      const saved = await saveAd(id, { batch, parentId: pictureId, text });
      expect(await saveAd(id, { batch, parentId: pictureId, text })).toBe(saved);
      expect(comfy.jobs).toHaveLength(jobs);
      const ads = (await listShots(id)).filter(({ kind }) => kind === 'ad');
      expect(ads).toMatchObject([{ id: saved, verdict: 'accepted', recipe: { text } }]);
      const file = await findShot(id, saved);
      const { xmp } = await sharp(await fileOf(id, file?.sha256)).metadata();
      expect(xmp?.toString()).toContain('compositeWithTrainedAlgorithmicMedia');

      // Картинку, з якої вже щось зроблено, окремо видалити не можна.
      await expect(deleteShot(id, pictureId)).rejects.toThrow('Спершу видали їх');
      await deleteShot(id, saved);
      expect(await isStored(id, file?.sha256)).toBe(false);
      await deleteShot(id, pictureId);
      expect(await listShots(id)).toEqual([]);
    },
    SLOW,
  );

  it('«Ще раз» повторює те саме замовлення з іншим зерном', async () => {
    const { id, pictureId } = await studioWithPicture();
    await repeatShot(id, pictureId, randomUUID());
    await studioIdle(id);
    const [newer, first] = await listShots(id);
    expect(newer).toMatchObject({ verdict: null, prompt: first?.prompt, format: first?.format });
    expect(newer?.seed).not.toBe(first?.seed);
  });
});
