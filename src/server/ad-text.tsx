import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';
import type { CSSProperties, ReactElement } from 'react';
import sharp from 'sharp';
import { type AdText, FORMATS, type Format, type Look, typeset } from '@/domain/studio';
import { type Backdrop, type Box, type Canvas, productPlace } from './canvas';
import { UserError } from './errors';

/**
 * Верстає текст, який лягає на готову картинку або ролик. Літери малює застосунок, а не модель:
 * кирилиця виходить чистою, а розмір, місце й контраст можна порахувати.
 */

/** Поля кадру. У 9:16 зверху 14 %, знизу 35 % і по боках 6 % закриває сам застосунок. */
const FRAME: Record<Format, { top: number; bottom: number }> = {
  '1x1': { top: 40, bottom: 48 },
  '4x5': { top: 58, bottom: 56 },
  '9x16': { top: 270, bottom: 674 },
};
export const SIDE = 66;
/** Проміжок між текстом і товаром. */
const GAP = 14;
/** Коли камера наближається, верх товару підіймається: у пробних роликах до 2 % висоти кадру. */
const CAMERA_REACH = 0.03;

/** Найбільший розмір заголовка. Довший текст зменшуємо, доки його ще видно з телефона. */
const LARGEST: Record<Look, Record<Format, number>> = {
  calm: { '1x1': 66, '4x5': 74, '9x16': 71 },
  bold: { '1x1': 84, '4x5': 98, '9x16': 86 },
  card: { '1x1': 48, '4x5': 56, '9x16': 52 },
};
const SMALLEST: Record<Look, number> = { calm: 40, bold: 46, card: 34 };

const FONTS = [
  { family: 'Lora', name: 'lora', weight: 700 },
  { family: 'Golos', name: 'golos-text', weight: 600 },
  { family: 'Oswald', name: 'oswald', weight: 700 },
] as const;
const SUBSETS = ['cyrillic', 'cyrillic-ext', 'latin'] as const;

/** Рушій бере за кожною назвою лише один файл, тож частини шрифту названо по-різному. */
const font = (family: (typeof FONTS)[number]['family']) =>
  SUBSETS.map((subset) => `${family} ${subset}`).join(', ');

const loadFonts = () =>
  Promise.all(
    FONTS.flatMap(({ family, name, weight }) =>
      SUBSETS.map(async (subset) => ({
        name: `${family} ${subset}`,
        weight,
        style: 'normal' as const,
        data: await readFile(
          path.join(
            process.cwd(),
            `node_modules/@fontsource/${name}/files/${name}-${subset}-${weight}-normal.woff`,
          ),
        ),
      })),
    ),
  );
let fonts: ReturnType<typeof loadFonts> | undefined;

/** Намальований текст на прозорому тлі, обрізаний по своїх межах. */
type Layer = { data: Buffer; width: number; height: number; left: number; top: number };

async function draw(element: ReactElement, width: number, height: number): Promise<Layer> {
  fonts ??= loadFonts();
  const png = await new ImageResponse(element, { width, height, fonts: await fonts }).arrayBuffer();
  const data = await sharp(Buffer.from(png)).ensureAlpha().raw().toBuffer();
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((data[(y * width + x) * 4 + 3] ?? 0) < 8) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = y;
    }
  }
  if (right < 0) throw new Error('Текст не намалювався');
  const box = { left, top, width: right - left + 1, height: bottom - top + 1 };
  const cut = await sharp(data, { raw: { width, height, channels: 4 } })
    .extract(box)
    .raw()
    .toBuffer();
  return { ...box, data: cut };
}

type Rgb = [number, number, number];
const WHITE: Rgb = [255, 255, 255];
const css = ([r, g, b]: Rgb) => `rgb(${r}, ${g}, ${b})`;

const LINEAR = Array.from({ length: 256 }, (_, value) => {
  const share = value / 255;
  return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
});
const luminance = ([r, g, b]: Rgb) =>
  0.2126 * (LINEAR[r] ?? 0) + 0.7152 * (LINEAR[g] ?? 0) + 0.0722 * (LINEAR[b] ?? 0);

/** Контраст за WCAG, від 1 до 21. */
export function contrast(one: Rgb, other: Rgb): number {
  const [low = 0, high = 0] = [luminance(one), luminance(other)].sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
}
/** Менший контраст для тексту WCAG не дозволяє. */
export const READABLE = 4.5;

const mix = (from: Rgb, to: Rgb, share: number): Rgb => [
  Math.round(from[0] + (to[0] - from[0]) * share),
  Math.round(from[1] + (to[1] - from[1]) * share),
  Math.round(from[2] + (to[2] - from[2]) * share),
];

function fromHsl(hue: number, saturation: number, lightness: number): Rgb {
  const reach = saturation * Math.min(lightness, 1 - lightness);
  const channel = (offset: number) => {
    const k = (offset + hue / 30) % 12;
    return Math.round(255 * (lightness - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [channel(0), channel(8), channel(4)];
}

const SECTORS = 24;

type Tints = {
  /** Темний колір тексту й кнопки. */
  ink: Rgb;
  /** Тінь за білим текстом. Майже сіра: насичена перефарбувала б картинку. */
  shade: Rgb;
  /** Яскравіший колір для ціни. */
  accent: Rgb;
};

/** Кольори тексту беремо з самого товару, щоб вони пасували одне одному. */
export async function tintsOf(cutout: Uint8Array): Promise<Tints> {
  const data = await sharp(cutout)
    .resize(120, 120, { fit: 'inside' })
    .ensureAlpha()
    .raw()
    .toBuffer();
  const weights = new Float64Array(SECTORS);
  const saturations = new Float64Array(SECTORS);
  let seen = 0;
  for (let i = 0; i < data.length; i += 4) {
    if ((data[i + 3] ?? 0) < 200) continue;
    seen += 1;
    const [r = 0, g = 0, b = 0] = [data[i], data[i + 1], data[i + 2]];
    const high = Math.max(r, g, b);
    const chroma = high - Math.min(r, g, b);
    if (chroma < 18) continue;
    let turn = (r - g) / chroma + 4;
    if (high === r) turn = ((g - b) / chroma + 6) % 6;
    else if (high === g) turn = (b - r) / chroma + 2;
    const sector = Math.floor((turn / 6) * SECTORS) % SECTORS;
    const weight = (chroma / 255) ** 2;
    weights[sector] = (weights[sector] ?? 0) + weight;
    saturations[sector] = (saturations[sector] ?? 0) + (weight * chroma) / high;
  }
  // Сусідні відтінки рахуємо разом: інакше один колір поділився б на два слабкі.
  const around = (values: Float64Array, at: number) =>
    [-1, 0, 1].reduce((sum, step) => sum + (values[(at + step + SECTORS) % SECTORS] ?? 0), 0);
  const totals = Array.from(weights, (_, at) => around(weights, at));
  const strongest = Math.max(...totals);
  const sector = totals.indexOf(strongest);
  // Сірий чи білий товар свого кольору не має: тоді текст просто темний.
  const plain = strongest / Math.max(1, seen) < 0.003;
  const lean =
    (weights[(sector + 1) % SECTORS] ?? 0) - (weights[(sector - 1 + SECTORS) % SECTORS] ?? 0);
  const hue = plain ? 150 : ((sector + 0.5 + lean / strongest) * 360) / SECTORS;
  const saturation = plain ? 0.08 : around(saturations, sector) / strongest;
  const vivid = plain ? 0.08 : Math.max(0.5, Math.min(0.8, saturation));
  let lightness = 0.42;
  while (contrast(fromHsl(hue, vivid, lightness), WHITE) < 5) lightness -= 0.01;
  const calm = Math.min(0.42, saturation);
  return {
    ink: fromHsl(hue, calm, 0.13),
    shade: fromHsl(hue, calm / 2, 0.11),
    accent: fromHsl(hue, vivid, lightness),
  };
}

type Words = Pick<AdText, 'brand' | 'headline' | 'price' | 'button'>;

/** Заголовок із назвою бренду. Малюємо білим, а справжній колір підбираємо під картинку. */
function headline({ brand, headline: title }: Words, look: Look, size: number): ReactElement {
  const loud = look === 'bold';
  const column: CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    alignItems: loud ? 'flex-start' : 'center',
    width: '100%',
    padding: `0 ${SIDE}px`,
    color: '#fff',
  };
  return (
    <div style={column}>
      {brand && (
        <div
          style={{
            fontFamily: font(loud ? 'Oswald' : 'Golos'),
            fontSize: loud ? 30 : 27,
            lineHeight: 1.2,
            letterSpacing: '.09em',
            marginBottom: loud ? 8 : 12,
          }}
        >
          {brand.toUpperCase()}
        </div>
      )}
      <div
        style={{
          fontFamily: font(loud ? 'Oswald' : 'Lora'),
          fontSize: size,
          lineHeight: loud ? 1.14 : 1.12,
          letterSpacing: loud ? 0 : '-.012em',
          textAlign: loud ? 'left' : 'center',
          textWrap: 'balance',
          wordBreak: 'break-word',
        }}
      >
        {loud ? title.toUpperCase() : title}
      </div>
    </div>
  );
}

const CARD_SIDE = 40;

/** Плашка: ліворуч бренд і заголовок, праворуч ціна. */
function card(
  { brand, headline: title, price }: Words,
  size: number,
  [plate, text]: [Rgb, Rgb],
): ReactElement {
  return (
    <div style={{ display: 'flex', width: '100%', padding: `0 ${CARD_SIDE}px` }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          width: '100%',
          padding: '22px 30px 24px 36px',
          borderRadius: 28,
          background: css(plate),
          color: css(text),
          fontFamily: font('Golos'),
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
          {brand && (
            <div style={{ fontSize: 22, lineHeight: 1.2, letterSpacing: '.08em', marginBottom: 6 }}>
              {brand.toUpperCase()}
            </div>
          )}
          <div
            style={{
              fontSize: size,
              lineHeight: 1.16,
              letterSpacing: '-.01em',
              textWrap: 'balance',
              wordBreak: 'break-word',
            }}
          >
            {title}
          </div>
        </div>
        {price && (
          <div
            style={{
              flexShrink: 0,
              marginLeft: 28,
              padding: '13px 24px 16px',
              borderRadius: 16,
              background: css(text),
              color: css(plate),
              fontSize: price.length > 12 ? 32 : 44,
              lineHeight: 1.1,
            }}
          >
            {price}
          </div>
        )}
      </div>
    </div>
  );
}

function chip(kind: 'price' | 'button', words: string, look: Look, { ink, accent }: Tints) {
  const loud = look === 'bold';
  const styles: Record<typeof kind, CSSProperties> = {
    price: loud
      ? {
          fontFamily: font('Oswald'),
          fontSize: 66,
          padding: '10px 28px 14px',
          borderRadius: 10,
          background: css(accent),
          color: '#fff',
          transform: 'rotate(-3deg)',
        }
      : {
          fontFamily: font('Lora'),
          fontSize: 54,
          padding: '17px 30px 23px',
          borderRadius: 20,
          background: '#fff',
          color: css(ink),
        },
    button: {
      fontFamily: font('Golos'),
      fontSize: 34,
      padding: '27px 36px 31px',
      borderRadius: loud ? 10 : 20,
      background: css(ink),
      color: '#fff',
    },
  };
  return (scale: number) => (
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        padding: 30,
        width: '100%',
        height: '100%',
        transform: `scale(${scale})`,
        transformOrigin: '0 0',
      }}
    >
      <div style={{ whiteSpace: 'nowrap', lineHeight: 1, ...styles[kind] }}>{words}</div>
    </div>
  );
}

/** Ціна й кнопка. Якщо разом не вміщуються в кадр, обидві зменшуємо однаково. */
async function drawChips(words: Words, look: Look, tints: Tints, room: number) {
  const kinds = (['price', 'button'] as const).filter((kind) => words[kind]);
  const at = (scale: number) =>
    Promise.all(kinds.map((kind) => draw(chip(kind, words[kind], look, tints)(scale), 1500, 190)));
  let chips = await at(1);
  const needed = chips.reduce((sum, { width }) => sum + width, 0) + 24 * (kinds.length - 1);
  if (needed > room) chips = await at(room / needed - 0.01);
  return Object.fromEntries(kinds.map((kind, index) => [kind, chips[index]])) as Partial<
    Record<(typeof kinds)[number], Layer>
  >;
}

/** Найбільший розмір, за якого текст уміщується на своєму місці. null: не вміщується зовсім. */
async function drawFitting(
  element: (size: number) => ReactElement,
  width: number,
  room: number,
  [largest, smallest]: [number, number],
): Promise<{ layer: Layer | null; needed: number }> {
  // Малюємо з запасом по висоті: інакше не було б видно, скільки місця бракує.
  const canvas = Math.round(room * 3);
  for (let size = largest; ; ) {
    const layer = await draw(element(size), width, canvas);
    const needed = layer.top + layer.height;
    if (needed <= room) return { layer, needed };
    if (size === smallest) return { layer: null, needed };
    size = Math.max(smallest, Math.min(size - 2, Math.floor(size * Math.sqrt(room / needed))));
  }
}

const byLuminance = (a: Rgb, b: Rgb) => luminance(a) - luminance(b);

function coloursIn({ data, width }: Backdrop, box: Box): Rgb[] {
  const found: Rgb[] = [];
  for (let y = box.top; y < box.top + box.height; y += 3) {
    for (let x = box.left; x < box.left + box.width; x += 3) {
      const i = (y * width + x) * 3;
      found.push([data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0]);
    }
  }
  return found.sort(byLuminance);
}

/** Чим намалювати текст і чим та наскільки перекрити тло під ним. */
type Legible = { text: Rgb; paint: Rgb; share: number; contrast: number };
const FOG = 3;

/**
 * Білий текст на затемненому тлі чи темний на висвітленому: беремо те, що менше псує картинку.
 * Висвітлене тло схоже на туман, тож воно «коштує» дорожче. Кілька найневдаліших пікселів читати
 * не заважають, тому міряємо за тим, що гірше за 98 % решти, і то в найневдалішому кадрі.
 */
function legible(backdrops: Rgb[][], { ink, shade }: Tints) {
  const at = (share: number) =>
    backdrops
      .map((colours) => colours[Math.floor((colours.length - 1) * share)] ?? WHITE)
      .sort(byLuminance);
  const [light, dark] = [
    { text: WHITE, paint: shade, worst: at(0.98).at(-1) ?? WHITE },
    { text: ink, paint: WHITE, worst: at(0.02)[0] ?? WHITE },
  ].map(({ text, paint, worst }) => {
    let share = 0;
    while (contrast(mix(worst, paint, share), text) < READABLE + 0.3) share += 0.02;
    return { text, paint, share, contrast: contrast(mix(worst, paint, share), text) };
  }) as [Legible, Legible];
  return dark.share * FOG < light.share ? dark : light;
}

/** Затемнює або висвітлює верх кадру. Товар, який стоїть нерухомо, лишається без тіні. */
function paintShade(
  { data, width, height }: Canvas,
  { paint: [r, g, b], share }: Legible,
  until: number,
  still: (Box & { alpha: Buffer }) | null,
) {
  const fade = Math.round(height * 0.16);
  for (let y = 0; y < Math.min(height, until + fade); y++) {
    const t = Math.max(0, (y - until) / fade);
    const strength = share * (1 - t * t * (3 - 2 * t));
    for (let x = 0; x < width; x++) {
      const held = still ? alphaAt(still, x, y) / 255 : 0;
      const i = (y * width + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = Math.round(255 * strength * (1 - held));
    }
  }
}

function alphaAt(
  { left, top, width, height, alpha }: Box & { alpha: Buffer },
  x: number,
  y: number,
) {
  const [column, row] = [x - left, y - top];
  const inside = column >= 0 && column < width && row >= 0 && row < height;
  return inside ? (alpha[row * width + column] ?? 0) : 0;
}

function recolour(layer: Layer, [r, g, b]: Rgb): Layer {
  const data = Buffer.from(layer.data);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }
  return { ...layer, data };
}

export type AdLayout = {
  /** Прозорий шар на весь кадр: тінь під текстом і сам текст. */
  layer: Canvas;
  /** Де саме стоїть кожна частина тексту. */
  boxes: Box[];
  product: Box;
  /** Контраст заголовка з тлом. */
  contrast: number;
};

/** Верстає текст під картинку або під кілька кадрів ролика: читатися він має на кожному. */
export async function layoutAd(
  backdrops: Backdrop[],
  cutout: Uint8Array,
  format: Format,
  text: AdText,
  { moving = false } = {},
): Promise<AdLayout> {
  const { width: W, height: H } = FORMATS[format];
  const { look } = text;
  const frame = FRAME[format];
  const words: Words = {
    brand: typeset(text.brand),
    headline: typeset(text.headline),
    price: typeset(text.price),
    // У 9:16 своя кнопка стоїть у самому застосунку, а друга лише заважала б.
    button: format === '9x16' ? '' : typeset(text.button),
  };
  const [product, tints] = await Promise.all([productPlace(cutout, format), tintsOf(cutout)]);
  const ceiling = product.top - GAP - (moving ? Math.round(H * CAMERA_REACH) : 0);

  const inCard = look === 'card';
  const chips = await drawChips(
    inCard ? { ...words, price: '' } : words,
    look,
    tints,
    W - 2 * SIDE,
  );
  // У 9:16 низ кадру зайнятий, тож ціна стоїть одразу під заголовком.
  const under = format === '9x16' ? chips.price : undefined;
  const top = inCard ? Math.max(frame.top - 14, format === '9x16' ? 270 : 0) : frame.top;
  const room = Math.min(ceiling, H * 0.45) - top - (under ? under.height + 18 : 0);

  // Плашка має відрізнятися від тла: на світлому вона темна, на темному біла.
  const wall = { left: 0, top, width: W, height: Math.round(room) };
  const behind = backdrops[0] ? coloursIn(backdrops[0], wall) : [];
  const bright = luminance(behind[Math.floor(behind.length / 2)] ?? WHITE) > 0.5;
  const plate: [Rgb, Rgb] = bright ? [tints.ink, WHITE] : [WHITE, tints.ink];
  const { layer, needed } = await drawFitting(
    (size) => (inCard ? card(words, size, plate) : headline(words, look, size)),
    W,
    room,
    [LARGEST[look][format], SMALLEST[look]],
  );
  if (!layer) {
    const fits = Math.max(10, Math.floor((text.headline.length * (room / needed)) / 5) * 5);
    throw new UserError(
      `Над товаром заголовок не вміщується. Скороти його приблизно до ${fits} знаків або обери інший вигляд.`,
    );
  }

  const canvas: Canvas = { data: Buffer.alloc(W * H * 4), width: W, height: H };
  const placed: Layer[] = [];
  const head = { ...layer, top: top + layer.top };
  let measured = contrast(tints.ink, WHITE);
  if (inCard) {
    placed.push(head);
  } else {
    const choice = legible(
      backdrops.map((backdrop) => coloursIn(backdrop, head)),
      tints,
    );
    const until = head.top + head.height + 6;
    if (choice.share > 0) paintShade(canvas, choice, until, moving ? null : product);
    placed.push(recolour(head, choice.text));
    measured = choice.contrast;
  }

  const left = look === 'bold';
  const middle = (chipLayer: Layer) => Math.round((W - chipLayer.width) / 2);
  if (under) {
    placed.push({
      ...under,
      left: left ? SIDE : middle(under),
      top: head.top + head.height + 18,
    });
  } else {
    const row = [chips.price, chips.button].filter((item) => item !== undefined);
    const tallest = Math.max(0, ...row.map(({ height }) => height));
    const centre = H - frame.bottom - tallest / 2;
    for (const [index, item] of row.entries()) {
      const alone = row.length === 1;
      let x = index === 0 ? SIDE : W - SIDE - item.width;
      if (alone && !left) x = middle(item);
      placed.push({ ...item, left: x, top: Math.round(centre - item.height / 2) });
    }
  }

  const data = await sharp(canvas.data, { raw: { width: W, height: H, channels: 4 } })
    .composite(
      placed.map(({ data: input, width, height, left: x, top: y }) => ({
        input,
        raw: { width, height, channels: 4 as const },
        left: x,
        top: y,
      })),
    )
    .raw()
    .toBuffer();
  const { alpha: _, ...productBox } = product;
  const boxes = placed.map(({ data: _data, ...box }) => box);
  return { layer: { ...canvas, data }, boxes, product: productBox, contrast: measured };
}
