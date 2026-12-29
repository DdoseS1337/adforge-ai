import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import type { Camera } from '@/domain/studio';
import { filePath } from '@/server/media';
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
import { framesOf } from '@/server/video';
import { makeClip, productPhoto } from './fake-comfy';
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

const TEXT = {
  look: 'calm' as const,
  brand: 'Лісова Кружка',
  headline: 'Кава, що не поспішає',
  price: '790 ₴',
  button: 'Обрати колір',
};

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
        // Модель малює меншим, а в кабінет іде вже повний розмір.
        expect({ status, mime, width, height }).toEqual({
          status: 'done',
          mime: 'video/mp4',
          width: 1080,
          height: 1920,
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
      const text = TEXT;
      const jobs = comfy.jobs.length;
      const image = await previewAd(id, pictureId, text);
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

  it.each<[Camera, string]>([
    ['still', 'compositeWithTrainedAlgorithmicMedia'],
    ['moving', 'digitalsourcetype/trainedAlgorithmicMedia'],
  ])(
    'на ролик із камерою %s текст лягає так само, як на картинку',
    async (camera, mark) => {
      const { id, pictureId } = await studioWithPicture();
      await orderClip(id, { batch: randomUUID(), parentId: pictureId, count: 1, camera });
      await studioIdle(id);
      const clip = (await listShots(id)).find(({ kind }) => kind === 'clip');
      const clipId = clip?.id ?? '';
      await expect(previewAd(id, clipId, TEXT)).rejects.toThrow('прийми');
      await judgeShot(id, clipId, 'accepted', null);

      const preview = await previewAd(id, clipId, TEXT);
      const saved = await saveAd(id, { batch: randomUUID(), parentId: clipId, text: TEXT });
      const row = (await rowsOf(id)).find((shot) => shot.id === saved);
      expect(row).toMatchObject({
        kind: 'ad',
        mime: 'video/mp4',
        width: 1080,
        height: 1350,
        parentId: clipId,
        recipe: { camera, text: TEXT },
      });
      const file = await fileOf(id, row?.sha256);
      expect(file.includes(Buffer.from(mark))).toBe(true);

      // Те, що показали перед збереженням, і є першим кадром ролика та його обкладинкою.
      const small = (image: Buffer) =>
        sharp(image).removeAlpha().resize(54, 68, { fit: 'fill' }).raw().toBuffer();
      const [first] = await framesOf(file, '4x5');
      if (!first) throw new Error('Кадрів немає');
      const raw = { width: first.width, height: first.height, channels: 3 as const };
      const frame = await sharp(first.data, { raw }).png().toBuffer();
      const cover = await readFile(filePath(id, row?.sha256 ?? '', 'thumbnail'));
      const wanted = await small(preview);
      for (const image of [frame, cover]) {
        const actual = await small(image);
        const off = actual.reduce((sum, value, i) => sum + Math.abs(value - (wanted[i] ?? 0)), 0);
        expect(off / wanted.length).toBeLessThan(3);
      }

      await deleteShot(id, saved);
      expect(await isStored(id, row?.sha256)).toBe(false);
    },
    SLOW,
  );

  it(
    'обірваний ролик і не ролик не приймаються',
    async () => {
      const { id, pictureId } = await studioWithPicture();
      const clip = { parentId: pictureId, count: 1, camera: 'still' as const };
      comfy.draw = async ({ image }) => ({
        bytes: await makeClip(image, { width: 720, height: 896, frames: 20 }),
        type: 'video/mp4',
      });
      await orderClip(id, { ...clip, batch: randomUUID() });
      await studioIdle(id);
      comfy.draw = async () => ({ bytes: await productPhoto(), type: 'image/png' });
      await orderClip(id, { ...clip, batch: randomUUID() });
      await studioIdle(id);
      const errors = (await rowsOf(id)).map(({ status, error }) => ({ status, error })).slice(1);
      expect(errors).toEqual([
        { status: 'failed', error: 'Ролик вийшов на 1,3 с замість 5.' },
        { status: 'failed', error: 'Файл від ComfyUI не вдалося прочитати.' },
      ]);
    },
    SLOW,
  );

  it('без FFmpeg ролик не замовляється, тож і грошей не коштує', async () => {
    const { id, pictureId } = await studioWithPicture();
    const jobs = comfy.jobs.length;
    const before = process.env.FFMPEG_PATH;
    process.env.FFMPEG_PATH = './data/немає/ffmpeg';
    try {
      const clip = { parentId: pictureId, count: 1, camera: 'still' as const };
      await orderClip(id, { ...clip, batch: randomUUID() });
      await studioIdle(id);
    } finally {
      if (before === undefined) delete process.env.FFMPEG_PATH;
      else process.env.FFMPEG_PATH = before;
    }
    expect(comfy.jobs).toHaveLength(jobs);
    const failed = (await rowsOf(id)).at(-1);
    expect(failed).toMatchObject({ status: 'failed', sends: 0 });
    expect(failed?.error).toContain('npm install');
  });

  it('«Ще раз» повторює те саме замовлення з іншим зерном', async () => {
    const { id, pictureId } = await studioWithPicture();
    await repeatShot(id, pictureId, randomUUID());
    await studioIdle(id);
    const [newer, first] = await listShots(id);
    expect(newer).toMatchObject({ verdict: null, prompt: first?.prompt, format: first?.format });
    expect(newer?.seed).not.toBe(first?.seed);
  });
});
