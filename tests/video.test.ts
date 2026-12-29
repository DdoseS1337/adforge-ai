import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  type Backdrop,
  type Canvas,
  cutOut,
  holdProduct,
  maskInside,
  placeProduct,
} from '@/server/canvas';
import { finishClip, framesOf, layOver, NoFfmpeg, requireFfmpeg } from '@/server/video';
import { makeClip, PAINT, productPhoto } from './fake-comfy';
import { SLOW } from './studio-kit';

/** Прийнята картинка: товар на рівному кольорі. Її ж показує ролик. */
let picture: Buffer;
let held: Canvas;
let clip: Buffer;

beforeAll(async () => {
  const photo = await productPhoto();
  const cutout = await cutOut(photo, (await maskInside(photo)) ?? Buffer.alloc(0));
  const placed = await placeProduct(cutout, '4x5');
  const scene = { width: placed.width, height: placed.height, channels: 3, background: PAINT };
  picture = await sharp({ create: { ...scene, channels: 3 } })
    .composite([{ input: placed.data, raw: { ...scene, channels: 4 } }])
    .png()
    .toBuffer();
  held = await holdProduct(picture, '4x5', placed);
  clip = await makeClip(picture, { width: 720, height: 896 });
}, SLOW);

/** Середня різниця кольору там, де шар непрозорий, або деінде. */
function difference(frame: Backdrop | undefined, wanted: Canvas, where: 'product' | 'scene') {
  let [sum, count] = [0, 0];
  for (let i = 0; i < wanted.width * wanted.height; i++) {
    const alpha = wanted.data[i * 4 + 3] ?? 0;
    if (alpha !== (where === 'product' ? 255 : 0)) continue;
    count += 1;
    for (let c = 0; c < 3; c++) {
      sum += Math.abs((frame?.data[i * 3 + c] ?? 0) - (wanted.data[i * 4 + c] ?? 0));
    }
  }
  return sum / (count * 3);
}

describe('готовий ролик', () => {
  it(
    'має розмір реклами, 30 кадрів на секунду і ті самі кольори',
    async () => {
      const { video, seconds } = await finishClip(clip, '4x5', null);
      expect(seconds).toBeCloseTo(5, 0);
      const frames = await framesOf(video, '4x5');
      // Повні кадри стоять щосекунди: на нульовій, першій і далі до пʼятої.
      expect(frames).toHaveLength(6);
      for (const frame of frames) {
        expect(difference(frame, held, 'product')).toBeLessThan(2.5);
        expect(difference(frame, held, 'scene')).toBeLessThan(2.5);
      }
    },
    SLOW,
  );

  it(
    'повертає справжній товар туди, де модель намалювала щось своє',
    async () => {
      const scene = { width: 1080, height: 1350, channels: 3 as const, background: PAINT };
      const empty = await makeClip(await sharp({ create: scene }).png().toBuffer(), {
        width: 720,
        height: 896,
      });
      const [without, withProduct] = await Promise.all(
        [null, held].map((layer) => finishClip(empty, '4x5', layer)),
      );
      const last = async (made?: { video: Buffer }) =>
        (await framesOf(made?.video ?? Buffer.alloc(0), '4x5')).at(-1);
      expect(difference(await last(without), held, 'product')).toBeGreaterThan(20);
      expect(difference(await last(withProduct), held, 'product')).toBeLessThan(2.5);
      expect(difference(await last(withProduct), held, 'scene')).toBeLessThan(2.5);
    },
    SLOW,
  );

  it(
    'з текстом лишається такої самої довжини, а прозоре в шарі нічого не міняє',
    async () => {
      const { video, seconds } = await finishClip(clip, '4x5', null);
      const layer = { ...held, data: Buffer.alloc(held.data.length) };
      // Білий рядок угорі замість напису.
      for (let i = 0; i < 1080 * 80; i++) layer.data.set([255, 255, 255, 255], i * 4);
      const made = await layOver(video, layer);
      expect(made.seconds).toBe(seconds);
      const [first] = await framesOf(made.video, '4x5');
      expect([...(first?.data.subarray(1080 * 40 * 3, 1080 * 40 * 3 + 3) ?? [])]).toEqual(
        [255, 255, 255].map((value) => expect.closeTo(value, -0.7)),
      );
      expect(difference(first, held, 'product')).toBeLessThan(2.5);
    },
    SLOW,
  );
});

it('без FFmpeg каже, що робити, а не падає з кодом помилки', async () => {
  const before = process.env.FFMPEG_PATH;
  process.env.FFMPEG_PATH = './data/немає/ffmpeg';
  try {
    await expect(requireFfmpeg()).rejects.toThrow(NoFfmpeg);
    await expect(requireFfmpeg()).rejects.toThrow('npm install');
  } finally {
    if (before === undefined) delete process.env.FFMPEG_PATH;
    else process.env.FFMPEG_PATH = before;
  }
});
