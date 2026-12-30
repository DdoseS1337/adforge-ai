import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  type Canvas,
  createCanvas,
  GlobalFonts,
  ImageData,
  type SKRSContext2D,
} from '@napi-rs/canvas';
import sharp from 'sharp';
import type { Theme } from '@/domain/script';

/** Спільне для всього, що малює ролик: розмір кадру, рух, кольори, шрифти й фото. */

export const WIDTH = 1080;
export const HEIGHT = 1920;
/** Верх і низ кадру 9:16 закриває інтерфейс стрічки. */
export const SAFE = { top: 270, bottom: 1246, side: 64 };
/** Темп: 120 ударів за хвилину, тож зміна кадру завжди припадає на удар. */
export const BEAT = 0.5;

export type Pen = SKRSContext2D;
export type { Canvas };
export type Rect = { x: number; y: number; width: number; height: number };

export const clamp = (value: number, from = 0, to = 1) => Math.max(from, Math.min(to, value));
/** Яку частку шляху від from до to вже пройдено. */
export const span = (time: number, from: number, to: number) => clamp((time - from) / (to - from));
export const mix = (from: number, to: number, share: number) => from + (to - from) * share;

/** Криві руху: гальмує, розганяється, перескакує й вертається. */
export const slow = (share: number) => 1 - (1 - share) ** 3;
export const fast = (share: number) => share ** 3;
export const smooth = (share: number) => share * share * (3 - 2 * share);
export const spring = (share: number) => 1 + 2.7 * (share - 1) ** 3 + 1.7 * (share - 1) ** 2;
/** Відлуння удару: одиниця в мить удару, далі швидко згасає. */
export const echo = (time: number, speed = 7) => (time < 0 ? 0 : Math.exp(-time * speed));

/** Випадкові числа, однакові на кожному кадрі й у кожному запуску. */
export function random(seed: number): () => number {
  let state = seed + 0x6d2b79f5;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export type Palette = {
  /** Тло згори й знизу. */
  ground: [string, string];
  /** Плашка напису й колір літер на ній. */
  plate: [string, string];
  /** Головний яскравий колір і темний колір літер на ньому. */
  accent: [string, string];
  second: string;
};

export const PALETTES: Record<Theme, Palette> = {
  scanner: {
    ground: ['#0d3157', '#030a17'],
    plate: ['#04101f', '#f3fbff'],
    accent: ['#3be2ff', '#03141f'],
    second: '#ffb62e',
  },
  arcade: {
    ground: ['#6a16b4', '#14052f'],
    plate: ['#170530', '#ffffff'],
    accent: ['#ffdb1f', '#260845'],
    second: '#ff4b97',
  },
  field: {
    ground: ['#4a5733', '#12170c'],
    plate: ['#12170c', '#f7f1de'],
    accent: ['#ff8f24', '#1b1204'],
    second: '#e9dcae',
  },
  clean: {
    ground: ['#ffffff', '#e6dfd0'],
    plate: ['#15181a', '#ffffff'],
    accent: ['#ff6a2b', '#1c0d04'],
    second: '#2c62f2',
  },
};

const FONTS = [
  { family: 'Oswald', name: 'oswald', weight: 700 },
  { family: 'Golos', name: 'golos-text', weight: 600 },
] as const;
const SUBSETS = ['cyrillic', 'cyrillic-ext', 'latin'] as const;

/** Частини шрифту названо по-різному: рушій бере літеру з першої, де вона є. */
export const font = (family: (typeof FONTS)[number]['family'], size: number) => {
  const weight = FONTS.find((known) => known.family === family)?.weight;
  return `${weight} ${size}px ${SUBSETS.map((subset) => `"Film ${family} ${subset}"`).join(', ')}`;
};

let fonts: Promise<unknown> | undefined;
/** Шрифти треба завантажити до першого кадру. */
export function loadFonts() {
  fonts ??= Promise.all(
    FONTS.flatMap(({ family, name, weight }) =>
      SUBSETS.map(async (subset) => {
        const file = `node_modules/@fontsource/${name}/files/${name}-${subset}-${weight}-normal.woff`;
        GlobalFonts.register(
          await readFile(path.join(process.cwd(), file)),
          `Film ${family} ${subset}`,
        );
      }),
    ),
  );
  return fonts;
}

/** Новий аркуш потрібного розміру вже з намальованим. */
export function sheet(width: number, height: number, draw: (pen: Pen) => void): Canvas {
  const canvas = createCanvas(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)));
  draw(canvas.getContext('2d'));
  return canvas;
}

/** Фото речі, готове до руху. Усі вигляди мають спільний центр і масштаб. */
export type Photo = {
  width: number;
  height: number;
  /** Річ без тла або картка з рамкою, якщо тло не прибрано. */
  picture: Canvas;
  /** Світні контури речі. */
  outline: { accent: Canvas; second: Canvas };
  /** Річ, крізь яку світить сканер. */
  xray: Canvas;
};

/** Готує фото: обрізає порожнє, зменшує до потрібного й знаходить контури. */
export async function preparePhoto(
  file: Uint8Array,
  side: number,
  { accent, second, ground }: Palette,
): Promise<Photo> {
  const { hasAlpha } = await sharp(file).metadata();
  const trimmed = hasAlpha
    ? sharp(file).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 8 })
    : sharp(file).autoOrient();
  const { data, info } = await trimmed
    .toColourspace('srgb')
    .ensureAlpha()
    .resize(side, side, { fit: 'inside', withoutEnlargement: true })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  if (!hasAlpha) roundCorners(data, width, height);
  const picture = fromPixels(data, width, height);
  const edges = edgesOf(data, width, height);
  const glow = (colour: string) => {
    const lines = sheet(width, height, (pen) => {
      pen.drawImage(fromPixels(edges, width, height), 0, 0);
      pen.globalCompositeOperation = 'source-in';
      pen.fillStyle = colour;
      pen.fillRect(0, 0, width, height);
    });
    const margin = Math.round(side * 0.06);
    return sheet(width + margin * 2, height + margin * 2, (pen) => {
      pen.filter = `blur(${Math.max(2, side * 0.014)}px)`;
      for (let i = 0; i < 2; i++) pen.drawImage(lines, margin, margin);
      pen.filter = 'none';
      for (let i = 0; i < 2; i++) pen.drawImage(lines, margin, margin);
    });
  };
  const outline = { accent: glow(accent[0]), second: glow(second) };
  const xray = sheet(outline.accent.width, outline.accent.height, (pen) => {
    const margin = (outline.accent.width - width) / 2;
    pen.drawImage(picture, margin, margin);
    pen.globalCompositeOperation = 'source-atop';
    pen.globalAlpha = 0.9;
    pen.fillStyle = ground[1];
    pen.fillRect(0, 0, outline.accent.width, outline.accent.height);
    pen.globalCompositeOperation = 'source-over';
    pen.globalAlpha = 0.4;
    pen.drawImage(outline.accent, 0, 0);
  });
  return { width, height, picture, outline, xray };
}

function fromPixels(data: Uint8Array, width: number, height: number): Canvas {
  return sheet(width, height, (pen) => {
    pen.putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0);
  });
}

/** Фото з тлом показуємо як картку: округлі кути й біла рамка. */
function roundCorners(data: Uint8Array, width: number, height: number) {
  const radius = Math.min(width, height) * 0.06;
  const frame = Math.min(width, height) * 0.025;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = Math.max(radius - x, x - (width - 1 - radius), 0);
      const dy = Math.max(radius - y, y - (height - 1 - radius), 0);
      const depth =
        dx > 0 && dy > 0
          ? radius - Math.hypot(dx, dy)
          : Math.min(x, y, width - 1 - x, height - 1 - y);
      const i = (y * width + x) * 4;
      if (depth < frame) data.fill(255, i, i + 3);
      data[i + 3] = Math.round(clamp(depth + 0.5) * 255);
    }
  }
}

/** Контури: краї самої речі яскраві, лінії всередині слабші. */
function edgesOf(data: Uint8Array, width: number, height: number): Uint8Array {
  const alpha = new Float32Array(width * height);
  const light = new Float32Array(width * height);
  for (let i = 0; i < alpha.length; i++) {
    const kept = (data[i * 4 + 3] ?? 0) / 255;
    const [r = 0, g = 0, b = 0] = data.subarray(i * 4, i * 4 + 3);
    alpha[i] = kept;
    light[i] = kept * (0.3 * r + 0.59 * g + 0.11 * b);
  }
  const slope = (plane: Float32Array, i: number) => {
    const at = (offset: number) => plane[i + offset] ?? 0;
    const across =
      at(1 - width) + 2 * at(1) + at(1 + width) - at(-1 - width) - 2 * at(-1) - at(width - 1);
    const down =
      at(width - 1) +
      2 * at(width) +
      at(width + 1) -
      at(-width - 1) -
      2 * at(-width) -
      at(1 - width);
    return Math.hypot(across, down);
  };
  const edges = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const border = x === 0 || y === 0 || x === width - 1 || y === height - 1;
      const outer = border ? (alpha[i] ?? 0) * 3 : slope(alpha, i);
      const inner = border ? 0 : Math.max(0, slope(light, i) - 70) / 330;
      edges.fill(255, i * 4, i * 4 + 3);
      edges[i * 4 + 3] = Math.round(clamp(outer * 0.9 + inner * 0.55) * 255);
    }
  }
  return edges;
}

/** Кладе аркуш центром у точку. size це ширина самої речі, хоч би які поля мав аркуш. */
export function put(
  pen: Pen,
  photo: Photo,
  layer: Canvas,
  at: { x: number; y: number; size: number; turn?: number; stretch?: [number, number] },
) {
  const { x, y, size, turn = 0, stretch = [1, 1] } = at;
  const scale = size / photo.width;
  pen.save();
  pen.translate(x, y);
  pen.rotate(turn);
  pen.scale(scale * stretch[0], scale * stretch[1]);
  pen.drawImage(layer, -layer.width / 2, -layer.height / 2);
  pen.restore();
}

/** Найбільша ширина речі, з якою вона вміщається в прямокутник. */
export const fitted = ({ width, height }: Photo, room: { width: number; height: number }) =>
  Math.min(room.width, (room.height * width) / height);
