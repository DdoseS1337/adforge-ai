import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import { type AdText, FORMATS, type Format, LOOKS, type Look } from '@/domain/studio';
import { layoutAd, READABLE, SIDE } from '@/server/ad-text';
import { type Box, cutOut, maskInside } from '@/server/canvas';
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
const pictures = {} as Record<Format, Buffer>;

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
      pictures[format] = await sharp(cells).removeAlpha().png().toBuffer();
    }),
  );
});

const lay = (look: Look, format: Format, text: Partial<AdText> = {}) =>
  layoutAd(pictures[format], cutout, format, { ...TEXT, ...text, look });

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
    [pictures['4x5'], image].map((file) =>
      sharp(file).removeAlpha().extract(area).raw().toBuffer(),
    ),
  );
  expect(after?.equals(before ?? Buffer.alloc(0))).toBe(true);
});

it('без бренду, ціни й кнопки лишається сам заголовок', async () => {
  const { boxes } = await lay('calm', '4x5', { brand: '', price: '', button: '' });
  expect(boxes).toHaveLength(1);
});

it('у 9:16 кнопки немає: її малює сам застосунок із рекламою', async () => {
  expect((await lay('calm', '9x16')).boxes).toHaveLength(2);
  expect((await lay('calm', '4x5')).boxes).toHaveLength(3);
});
