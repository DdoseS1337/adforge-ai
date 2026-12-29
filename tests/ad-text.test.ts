import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import { type AdText, FORMATS, type Format, LOOKS, type Look } from '@/domain/studio';
import { contrast, layoutAd, READABLE, SIDE } from '@/server/ad-text';
import { type Backdrop, type Box, cutOut, maskInside, readBackdrop, show } from '@/server/canvas';
import { UserError } from '@/server/errors';
import { productPhoto } from './fake-comfy';

const TEXT = {
  brand: 'Лісова Кружка',
  headline: 'Кава, що не поспішає',
  price: '790 ₴',
  button: 'Обрати колір',
};

const looks = Object.keys(LOOKS) as Look[];
const formats = Object.keys(FORMATS) as Format[];
const cases = looks.flatMap((look) => formats.map((format) => ({ look, format })));

let cutout: Buffer;
/** Найгірше тло для тексту: дрібні світлі й темні плями поруч. */
const pictures = {} as Record<Format, Backdrop>;

beforeAll(async () => {
  const photo = await productPhoto();
  cutout = await cutOut(photo, (await maskInside(photo)) ?? Buffer.alloc(0));
  await Promise.all(
    formats.map(async (format) => {
      const { width, height } = FORMATS[format];
      const cells = Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
          <defs><pattern id="p" width="80" height="80" patternUnits="userSpaceOnUse">
            <rect width="80" height="80" fill="#f2efe6"/><rect width="40" height="40" fill="#24382c"/>
          </pattern></defs>
          <rect width="100%" height="100%" fill="url(#p)"/></svg>`,
      );
      pictures[format] = await readBackdrop(await sharp(cells).png().toBuffer());
    }),
  );
});

async function lay(look: Look, format: Format, text: Partial<AdText> = {}) {
  const picture = pictures[format];
  const made = await layoutAd([picture], cutout, format, { ...TEXT, ...text, look });
  return { ...made, image: await show(picture, made.layer) };
}

const overlap = (a: Box, b: Box) =>
  a.left < b.left + b.width &&
  b.left < a.left + a.width &&
  a.top < b.top + b.height &&
  b.top < a.top + a.height;

/** Що в 9:16 закриває сам застосунок: зверху 14 %, знизу 35 %, по боках 6 %. */
const safe = (format: Format): Box => {
  const { width, height } = FORMATS[format];
  if (format !== '9x16') return { left: 0, top: 0, width, height };
  const top = Math.ceil(height * 0.14);
  const left = Math.ceil(width * 0.06);
  return { left, top, width: width - left * 2, height: Math.floor(height * 0.65) - top };
};

describe.each(cases)('вигляд $look у форматі $format', ({ look, format }) => {
  it('читається, не вилазить за межі й не закриває товару', async () => {
    const { image, boxes, product, contrast } = await lay(look, format);
    const { width, height } = await sharp(image).metadata();
    expect({ width, height }).toEqual({
      width: FORMATS[format].width,
      height: FORMATS[format].height,
    });
    expect(contrast).toBeGreaterThanOrEqual(READABLE);
    const zone = safe(format);
    for (const box of boxes) {
      expect(overlap(box, product)).toBe(false);
      expect(box.top).toBeGreaterThanOrEqual(zone.top);
      expect(box.top + box.height).toBeLessThanOrEqual(zone.top + zone.height);
      // Плашка навмисно ширша за поля тексту, але текст на ній у ті самі поля вкладається.
      const side = look === 'card' ? 40 : SIDE - 4;
      expect(box.left).toBeGreaterThanOrEqual(side);
      expect(box.left + box.width).toBeLessThanOrEqual(FORMATS[format].width - side);
    }
  });

  it('вміщує довгий заголовок із літерами ґ, ї, є або просить його скоротити', async () => {
    const headline = 'Ґрунтовна їжа й гаряча кава у дорозі: зберігає тепло цілий день';
    const price = '12 450 ₴ за два';
    const button = 'Переглянути кольори';
    try {
      const { boxes, product } = await lay(look, format, { headline, price, button });
      for (const box of boxes) {
        expect(overlap(box, product)).toBe(false);
        for (const other of boxes) if (other !== box) expect(overlap(box, other)).toBe(false);
      }
    } catch (error) {
      expect(error).toBeInstanceOf(UserError);
      expect((error as Error).message).toMatch(/до \d+ знаків/);
    }
  });
});

it('товар під текстом і тінню лишається тим самим до пікселя', async () => {
  const { image, product } = await lay('bold', '4x5');
  const area = {
    left: product.left + 20,
    top: product.top + 20,
    width: product.width - 40,
    height: product.height - 40,
  };
  const [before, after] = await Promise.all(
    [await show(pictures['4x5']), image].map((file) =>
      sharp(file).removeAlpha().extract(area).raw().toBuffer(),
    ),
  );
  expect(after?.equals(before ?? Buffer.alloc(0))).toBe(true);
});

describe('текст на ролику', () => {
  const plain = (format: Format, value: number): Backdrop => {
    const { width, height } = FORMATS[format];
    return { data: Buffer.alloc(width * height * 3, value), width, height };
  };

  it.each(looks)('вигляд %s читається в кожному кадрі, хоч би як мінялося світло', async (look) => {
    const frames = [30, 128, 235].map((value) => plain('4x5', value));
    const {
      layer,
      boxes,
      contrast: worst,
    } = await layoutAd(frames, cutout, '4x5', {
      ...TEXT,
      look,
    });
    expect(worst).toBeGreaterThanOrEqual(READABLE);
    const [head] = boxes;
    if (!head) throw new Error('Заголовка немає');
    for (const frame of frames) {
      const { data } = await readBackdrop(await show(frame, layer));
      // У рядках заголовка є і чисте тло, і суцільні літери: це найдальші один від одного кольори.
      const greys = Array.from({ length: head.width * head.height }, (_, index) => {
        const at = (head.top + Math.floor(index / head.width)) * frame.width;
        const i = (at + head.left + (index % head.width)) * 3;
        return [data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0] as [number, number, number];
      }).sort((a, b) => a[1] - b[1]);
      const [dark, light] = [greys[0], greys.at(-1)];
      expect(contrast(dark ?? [0, 0, 0], light ?? [0, 0, 0])).toBeGreaterThanOrEqual(READABLE);
    }
  });

  it('коли камера наближається, над товаром більше вільного місця, а тінь лягає суцільно', async () => {
    const frames = [pictures['4x5']];
    const headline = 'Ґрунтовна їжа й гаряча кава у дорозі цілий день';
    const [still, moving] = await Promise.all(
      [false, true].map((moving) =>
        layoutAd(frames, cutout, '4x5', { ...TEXT, headline, look: 'bold' }, { moving }),
      ),
    );
    if (!still || !moving) throw new Error('Не зверстано');
    const bottom = ({ boxes: [head] }: typeof still) => (head?.top ?? 0) + (head?.height ?? 0);
    expect(moving.product.top - bottom(moving)).toBeGreaterThanOrEqual(1350 * 0.03 + 14);
    const middle = ({ layer, product }: typeof still) =>
      layer.data[
        ((product.top + 30) * layer.width + product.left + Math.round(product.width / 2)) * 4 + 3
      ] ?? 0;
    expect(middle(still)).toBe(0);
    expect(middle(moving)).toBeGreaterThan(0);
  });
});

it('без бренду, ціни й кнопки лишається сам заголовок', async () => {
  const { boxes } = await lay('calm', '4x5', { brand: '', price: '', button: '' });
  expect(boxes).toHaveLength(1);
});

it('у 9:16 кнопки немає: її малює сам застосунок із рекламою', async () => {
  expect((await lay('calm', '9x16')).boxes).toHaveLength(2);
  expect((await lay('calm', '4x5')).boxes).toHaveLength(3);
});
