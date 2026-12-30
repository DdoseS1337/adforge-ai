import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  type Canvas,
  cutOut,
  evenSeams,
  holdProduct,
  isUntouched,
  letGo,
  looksCut,
  markGaps,
  maskInside,
  placeProduct,
  productPlace,
  stretchTall,
  toPng,
} from '@/server/canvas';
import { productPhoto } from './fake-comfy';

let cutout: Buffer;
let square: Canvas;

beforeAll(async () => {
  const photo = await productPhoto();
  const mask = await maskInside(photo);
  if (!mask) throw new Error('Фото має бути без тла');
  cutout = await cutOut(photo, mask);
  square = await placeProduct(cutout, '1x1');
});

const pixel = ({ data, width }: Canvas, x: number, y: number) => [
  ...data.subarray((y * width + x) * 4, (y * width + x) * 4 + 4),
];

const plain = (width: number, height: number, background: string) =>
  sharp({ create: { width, height, channels: 3, background } })
    .png()
    .toBuffer();

/** Те, що віддав би граф: непрозоре лишилося, решту намальовано. */
const drawn = async (canvas: Canvas, background = '#7d9a86') =>
  sharp(await plain(canvas.width, canvas.height, background))
    .composite([{ input: await toPng(canvas) }])
    .png()
    .toBuffer();

describe('вирізання товару', () => {
  it('фото без тла впізнає саме, а звичайне віддає моделі', async () => {
    expect(await maskInside(await productPhoto())).not.toBeNull();
    expect(await maskInside(await productPhoto({ background: '#e6e6e6' }))).toBeNull();
  });

  it('не лишає навколо товару облямівки кольору старого тла', async () => {
    // Червоне тло просочилося б у край товару: зелене з червоним дає буре.
    const photo = await sharp(await productPhoto())
      .flatten({ background: '#ff0000' })
      .blur(1.2)
      .png()
      .toBuffer();
    const mask = await sharp(await productPhoto())
      .extractChannel('alpha')
      .blur(1.2)
      .raw()
      .toBuffer();
    const { data, info } = await sharp(await cutOut(photo, mask))
      .raw()
      .toBuffer({ resolveWithObject: true });
    let [seen, reddest] = [0, 0];
    for (let i = 0; i < info.width * info.height; i++) {
      const alpha = data[i * 4 + 3] ?? 0;
      const green = data[i * 4 + 1] ?? 0;
      // Лише видимий край зеленої частини: біла смужка має червоного стільки ж, скільки зеленого.
      if (alpha < 60 || alpha > 200 || green > 180) continue;
      seen += 1;
      reddest = Math.max(reddest, (data[i * 4] ?? 0) - green);
    }
    expect(seen).toBeGreaterThan(500);
    expect(reddest).toBeLessThanOrEqual(0);
  });

  it('тонку деталь лишає такою, як на фото', async () => {
    // Синій дріт завтовшки два пікселі поруч із зеленим корпусом.
    const [width, height] = [200, 200];
    const photo = Buffer.alloc(width * height * 3, 230);
    const mask = Buffer.alloc(width * height);
    const paint = (from: number, to: number, colour: number[]) => {
      for (let y = 40; y < 160; y++) {
        for (let x = from; x < to; x++) {
          photo.set(colour, (y * width + x) * 3);
          mask[y * width + x] = 255;
        }
      }
    };
    paint(40, 120, [30, 110, 60]);
    paint(130, 132, [20, 40, 200]);
    const image = await sharp(photo, { raw: { width, height, channels: 3 } })
      .png()
      .toBuffer();
    const cut = await sharp(await cutOut(image, mask))
      .raw()
      .toBuffer();
    expect([...cut.subarray((100 * width + 130) * 4, (100 * width + 130) * 4 + 4)]).toEqual([
      20, 40, 200, 255,
    ]);
  });

  it('порожню маску й маску на весь кадр за вирізаний товар не приймає', () => {
    expect(looksCut(Buffer.alloc(1000))).toBe(false);
    expect(looksCut(Buffer.alloc(1000, 255))).toBe(false);
    expect(looksCut(Buffer.alloc(1000).fill(255, 0, 300))).toBe(true);
  });
});

describe('товар на полотні', () => {
  it('стоїть по центру, а низом на поверхні', async () => {
    const { left, top, width, height } = await productPlace(cutout, '1x1');
    expect(Math.abs(left + width / 2 - 540)).toBeLessThanOrEqual(1);
    expect(top + height).toBe(Math.round(1080 * 0.82));
    expect(height).toBeLessThanOrEqual(Math.round(1080 * 0.64));
  });

  it('непрозорий лише товар, а тінь і тло модель може малювати', () => {
    expect(pixel(square, 540, 600)[3]).toBe(255);
    expect(pixel(square, 20, 20)).toEqual([210, 210, 210, 0]);
    const [shadow = 0] = pixel(square, 540, Math.round(1080 * 0.82) + 6);
    expect(shadow).toBeLessThan(150);
  });

  it('скло не тримаємо зовсім: усе малює модель', () => {
    const free = letGo(square);
    expect(free.data.some((value, index) => index % 4 === 3 && value !== 0)).toBe(false);
    expect(pixel(free, 540, 600).slice(0, 3)).toEqual(pixel(square, 540, 600).slice(0, 3));
  });

  it('помічає, коли модель змінила сам товар', async () => {
    const result = await drawn(square);
    expect(await isUntouched(square, result)).toBe(true);
    const repainted = await sharp(result)
      .composite([{ input: await plain(60, 60, '#aa3322'), left: 510, top: 600 }])
      .png()
      .toBuffer();
    expect(await isUntouched(square, repainted)).toBe(false);
    expect(await isUntouched(square, await sharp(result).resize(1000).png().toBuffer())).toBe(
      false,
    );
  });

  it('для ролика тримає товар на тому самому місці й у 9:16', async () => {
    const picture = await plain(1080, 1920, '#7d9a86');
    const held = await holdProduct(picture, await placeProduct(cutout, '9x16'));
    const { left, top, width, height } = await productPlace(cutout, '9x16');
    const middle = left + Math.round(width / 2);
    expect(pixel(held, middle, top + Math.round(height / 2))[3]).toBe(255);
    expect(pixel(held, middle, top - 12)[3]).toBe(0);
    expect(pixel(held, middle, top + height + 12)[3]).toBe(0);
  });
});

describe('просвіти в товарі', () => {
  const WIDE = 60;
  /** Полотно, на якому непрозоре лише те, про що каже inside. */
  const shaped = (inside: (x: number, y: number) => boolean): Canvas => {
    const data = Buffer.alloc(WIDE * WIDE * 4, 90);
    for (let y = 0; y < WIDE; y++) {
      for (let x = 0; x < WIDE; x++) data[(y * WIDE + x) * 4 + 3] = inside(x, y) ? 255 : 0;
    }
    return { data, width: WIDE, height: WIDE };
  };
  const level = (canvas: Canvas, x: number, y: number) => pixel(canvas, x, y)[3];

  it('позначено між стійками й під дугою, а довкола товару ні', () => {
    // Ворота: дві стійки й перекладина, а внизу порожньо.
    const gate = shaped(
      (x, y) => y >= 10 && y < 50 && x >= 10 && x < 50 && (y < 15 || x < 15 || x >= 45),
    );
    const marked = markGaps(gate);
    expect(level(marked, 12, 30)).toBe(255);
    expect(level(marked, 30, 30)).toBe(64);
    expect(level(marked, 30, 49)).toBe(64);
    for (const [x, y] of [
      [5, 30],
      [55, 30],
      [30, 5],
      [30, 52],
    ] as const) {
      expect(level(marked, x, y)).toBe(0);
    }
    // Колір і саме полотно лишилися тими самими.
    expect(pixel(marked, 30, 30).slice(0, 3)).toEqual([90, 90, 90]);
    expect(level(gate, 30, 30)).toBe(0);
  });

  it('немає в суцільному товарі, а в склі позначати нічого', () => {
    const solid = shaped((x, y) => Math.abs(x - 30) + Math.abs(y - 30) <= 18);
    expect(markGaps(solid).data.equals(solid.data)).toBe(true);
    expect(markGaps(letGo(solid)).data.equals(letGo(solid).data)).toBe(true);
  });
});

describe('товар, знятий згори', () => {
  it('має тінь довкола, а не під собою', async () => {
    const lying = await placeProduct(cutout, '4x5', 'above');
    const standing = await placeProduct(cutout, '4x5');
    const { left, top, width, height } = await productPlace(cutout, '4x5');
    const level = (canvas: Canvas, x: number, y: number) => pixel(canvas, x, y)[0] ?? 0;
    const [middle, center] = [left + Math.round(width / 2), top + Math.round(height / 2)];
    // Збоку від товару темніше, лише коли він лежить, а вся поверхня далі рівна.
    expect(level(lying, left - 6, center)).toBeLessThan(level(standing, left - 6, center) - 20);
    expect(level(lying, middle, top + height + 8)).toBeLessThan(180);
    expect(level(lying, 20, 20)).toBe(level(lying, 20, 1300));
    expect(level(standing, 20, 20)).toBeGreaterThan(level(standing, 20, 1300) + 20);
    // Сам товар однаковий.
    expect(pixel(lying, middle, center)).toEqual(pixel(standing, middle, center));
  });
});

describe('домальовування до 9:16', () => {
  it('готова картинка лежить посередині, а смуги вільні', async () => {
    const tall = await stretchTall(await plain(1080, 1350, '#336699'));
    expect([tall.width, tall.height]).toEqual([1080, 1920]);
    expect(pixel(tall, 500, 900)).toEqual([0x33, 0x66, 0x99, 255]);
    expect(pixel(tall, 500, 100)).toEqual([128, 128, 128, 0]);
    expect(pixel(tall, 500, 1800)).toEqual([128, 128, 128, 0]);
    // Край картинки мʼякий, щоб модель звела його з домальованим.
    const edge = pixel(tall, 500, 250)[3] ?? 0;
    expect(edge).toBeGreaterThan(0);
    expect(edge).toBeLessThan(255);
  });

  it('прибирає видиму межу, коли модель домалювала трохи іншим кольором', async () => {
    const picture = await plain(1080, 1350, '#808080');
    const canvas = await stretchTall(picture);
    const even = await evenSeams(await drawn(canvas, '#8c8c8c'), picture);
    const { data } = await sharp(even).raw().toBuffer({ resolveWithObject: true });
    const level = (y: number) => data[(y * 1080 + 540) * 3] ?? 0;
    // На самій межі різниці вже не видно, а край кадру лишився таким, як його намальовано.
    expect(Math.abs(level(238) - level(242))).toBeLessThanOrEqual(1);
    expect(Math.abs(level(1582) - level(1586))).toBeLessThanOrEqual(1);
    expect(level(2)).toBeGreaterThanOrEqual(0x8a);
    expect(level(900)).toBe(0x80);
    expect(await isUntouched(canvas, even)).toBe(true);
  });
});
