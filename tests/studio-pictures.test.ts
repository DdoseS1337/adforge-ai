import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { createIdea, listIdeas } from '@/server/ideas';
import { addScene, findShot, listScenes, listShots, measure, updateProduct } from '@/server/studio';
import { studioIdle } from '@/server/studio-run';
import { change, comfy, fileOf, heldShare, rowsOf, SLOW, studio, withComfy } from './studio-kit';

withComfy();

describe('картинки', () => {
  it(
    'проходять весь шлях від замовлення до файла без графа всередині',
    async () => {
      const { id, order } = await studio();
      const ideaNo = await createIdea(
        id,
        { title: 'Ранок', product: '', hookText: '', scene: '', offer: '', cta: '', why: '' },
        { adNos: [], author: 'person' },
      );
      await order({ formats: ['4x5', '1x1'], count: 2, ideaNo });
      await studioIdle(id);

      const cards = await listShots(id);
      expect(cards.map(({ status, format }) => [status, format])).toEqual([
        ['done', '4x5'],
        ['done', '4x5'],
        ['done', '1x1'],
        ['done', '1x1'],
      ]);
      expect(new Set(cards.map(({ seed }) => seed)).size).toBe(4);
      expect(cards[0]).toMatchObject({
        graph: expect.stringMatching(/^scene:[0-9a-f]{8}$/),
        prompt: expect.stringContaining('green travel tumbler'),
        idea: { no: 1, title: 'Ранок' },
        verdict: null,
      });
      // 3,6 $ за годину це 1000 мільйонних долара за секунду.
      expect(cards[0]?.costMicroUsd).toBe(Math.round((cards[0]?.seconds ?? 0) * 1000));
      expect(comfy.jobs[0]?.inputs).toMatchObject({ width: 1088, height: 1360, margin: 8 });
      expect(await heldShare(comfy.jobs[0]?.image ?? Buffer.alloc(0))).toBeGreaterThan(0.1);

      const file = await findShot(id, cards[0]?.id ?? '');
      expect(file).toMatchObject({ product: 'Термокружка', ideaNo: 1, mime: 'image/png' });
      const picture = await fileOf(id, file?.sha256);
      expect(await sharp(picture).metadata()).toMatchObject({ width: 1080, height: 1350 });
      expect(picture.includes(Buffer.from('spruce'))).toBe(false);
      expect((await listIdeas(id))[0]?.status).toBe('making');
    },
    SLOW,
  );

  it('скло модель малює сама: недоторканного на полотні немає', async () => {
    const { id, order } = await studio({ seeThrough: true });
    await order({ formats: ['1x1'] });
    await studioIdle(id);
    expect(await heldShare(comfy.jobs[0]?.image ?? Buffer.alloc(0))).toBe(0);
    expect(await listShots(id)).toMatchObject([{ status: 'done' }]);
  });

  it('подвійний натиск не замовляє вдруге', async () => {
    const { id, order } = await studio();
    const batch = randomUUID();
    await Promise.all([order({ batch, formats: ['1x1'] }), order({ batch, formats: ['1x1'] })]);
    await studioIdle(id);
    expect(await rowsOf(id)).toHaveLength(1);
    expect(comfy.jobs).toHaveLength(1);
  });

  it('якщо модель зіпсувала товар, файл до людини не доходить', async () => {
    const { id, order } = await studio();
    comfy.draw = async ({ image }) => {
      const { width, height } = await sharp(image).metadata();
      const other = { create: { width, height, channels: 3 as const, background: '#456' } };
      return { bytes: await sharp(other).png().toBuffer(), type: 'image/png' };
    };
    await order({ formats: ['1x1'] });
    await studioIdle(id);
    expect(await rowsOf(id)).toMatchObject([
      { status: 'failed', sha256: null, error: expect.stringContaining('не збігся з фото') },
    ]);
  });

  it('своя сцена працює так само, як готова', async () => {
    const { id, order } = await studio();
    const scene = await addScene(id, {
      title: 'Веранда',
      place: 'a wooden veranda in the mountains',
      surface: 'a wide wooden rail',
      light: 'soft morning light',
      above: 'pale sky',
      below: 'worn planks',
      motion: 'Mist drifts slowly.',
    });
    await order({ scene, formats: ['1x1'] });
    await studioIdle(id);
    expect(comfy.jobs[0]?.inputs.prompt).toContain('a wooden veranda in the mountains');
    expect(await listScenes(id)).toHaveLength(1);
    await expect(order({ scene: randomUUID() })).rejects.toThrow('сцени вже немає');
  });

  it('без опису товару, вирізаного тла чи ComfyUI замовити не можна', async () => {
    const { id, productId, order } = await studio();
    await updateProduct(id, productId, { phrase: '' });
    await expect(order()).rejects.toThrow('як назвати товар');
    await expect(order({ formats: ['4x5', '1x1'], count: 7 })).rejects.toThrow('до 12 файлів');
    process.env.COMFY_BASE_URL = '';
    process.env.COMFY_API_KEY = '';
    await expect(order()).rejects.toThrow('підключи ComfyUI');
    expect(await rowsOf(id)).toEqual([]);
  });
});

it('час і ціну рахує за власними запусками, щойно їх стане три', async () => {
  const { id, order } = await studio();
  expect(await measure(id)).toMatchObject({ seconds: { scene: 5, clip: 78 }, spentMicroUsd: 0 });
  await order({ formats: ['1x1'], count: 3 });
  await studioIdle(id);
  await change(id, { seconds: 9, costMicroUsd: 9000 });
  expect(await measure(id)).toMatchObject({
    seconds: { scene: 9, clip: 78 },
    spentMicroUsd: 27_000,
  });
});
