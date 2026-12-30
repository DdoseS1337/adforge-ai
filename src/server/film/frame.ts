import type { Motion, Theme } from '@/domain/script';
import { ABOVE_PRODUCT } from '../canvas';
import { backdrop } from './backdrop';
import { captionPlate, drawCaption, drawLine, drawText, sizeFor } from './captions';
import {
  type Canvas,
  echo,
  fitted,
  HEIGHT,
  mix,
  PALETTES,
  type Pen,
  type Photo,
  put,
  type Rect,
  SAFE,
  span,
  spring,
  WIDTH,
} from './kit';
import { HITS, MOVES } from './moves';

/** Кадр ролика за сценарієм, готовий до малювання. */
export type FilmShot = {
  seconds: number;
  lines: string[];
  textAt: number;
  content:
    | { kind: 'motion'; motion: Motion; photos: Photo[] }
    /**
     * Справжнє відео або картинка на весь кадр. Поверх можна покласти до двох фото.
     * drawn: це сцена зі студії, і де в ній стоїть товар, відомо.
     */
    | { kind: 'footage'; photos: Photo[]; drawn: boolean }
    /** Кадру ще немає: на його місці річ у видошукачі й слова, що тут буде. */
    | { kind: 'sketch'; photo: Photo | null; label: string; note: string };
  /** Попередження категорії. Воно є лише в останньому кадрі. */
  warning: { text: string; also: string } | null;
  /** Перший рядок це ціна. */
  isPrice: boolean;
};

export type Film = { theme: Theme; shots: FilmShot[] };

export const lengthOf = ({ shots }: Film) => shots.reduce((sum, { seconds }) => sum + seconds, 0);

/** Найдальший поштовх камери від удару, у пікселях. */
const JOLT = 26;

/**
 * Сцену зі студії наближаємо більше й від верхнього краю: товар опускається під напис.
 * lift це запас угорі, щоб поштовх не відкрив краю картинки.
 */
const DRAWN = { zoom: 1.08, lift: 14 };
/** Лінія, під якою в такій сцені починається товар. */
const DRAWN_FLOOR = HEIGHT * ABOVE_PRODUCT * DRAWN.zoom - DRAWN.lift - 10;

type Moment = {
  /** Секунди від початку кадру. */
  time: number;
  /** Секунди від початку ролика: за ними живе тло, тож між кадрами воно не перестрибує. */
  overall?: number;
  /** Кадр відео на цю мить. */
  picture?: Canvas | null;
};

/** Малює один кадр цілком. */
export function drawFrame(
  pen: Pen,
  theme: Theme,
  shot: FilmShot,
  { time, overall = time, picture = null }: Moment,
) {
  const palette = PALETTES[theme];
  const { content, seconds, lines, textAt } = shot;
  const hit = content.kind === 'motion' ? HITS[content.motion](seconds, textAt) : null;
  const jolt = echo(time - (hit ?? 0), 9) * (hit === null ? 0.35 : 1);
  pen.save();
  pen.clearRect(0, 0, WIDTH, HEIGHT);
  // Поштовх і легкий наїзд на початку кожного кадру: склейка відчувається як удар.
  const drawn = content.kind === 'footage' && content.drawn && picture !== null;
  const zoom = (drawn ? DRAWN.zoom : 1.03) + echo(time, 9) * 0.06;
  const pivot = drawn ? 0 : HEIGHT / 2;
  pen.translate(WIDTH / 2, pivot - (drawn ? DRAWN.lift : 0));
  pen.scale(zoom, zoom);
  pen.translate(
    -WIDTH / 2 + Math.sin(time * 83) * JOLT * jolt,
    -pivot + Math.cos(time * 71) * JOLT * jolt,
  );

  const floor = drawn ? DRAWN_FLOOR : undefined;
  const caption = shot.isPrice ? null : captionPlate(pen, lines, floor);
  const room: Rect = shot.isPrice
    ? { x: 150, y: SAFE.top - 10, width: WIDTH - 300, height: shot.warning ? 330 : 470 }
    : {
        x: SAFE.side + 30,
        y: (caption?.bottom ?? SAFE.top) + 30,
        width: WIDTH - (SAFE.side + 30) * 2,
        height: 1330 - (caption?.bottom ?? SAFE.top) - 30,
      };

  if (content.kind === 'footage') {
    if (picture) pen.drawImage(picture, 0, 0, WIDTH, HEIGHT);
    else backdrop(pen, theme, overall);
    for (const [index, photo] of content.photos.entries()) sticker(pen, photo, index, time);
  } else {
    backdrop(pen, theme, overall);
    if (content.kind === 'motion') {
      MOVES[content.motion]({ pen, time, seconds, textAt, photos: content.photos, palette, room });
    } else sketch(pen, content, room, palette, overall);
  }
  pen.restore();

  if (shot.isPrice) drawPrice(pen, shot, room, palette, time);
  else drawCaption(pen, lines, palette, time - textAt, floor);
  flash(pen, time, 0.5);
  if (hit !== null) flash(pen, time - hit, 0.75);
}

function flash(pen: Pen, since: number, strength: number) {
  const share = echo(since, 16) * strength;
  if (share < 0.02) return;
  pen.fillStyle = `rgba(255, 255, 255, ${share})`;
  pen.fillRect(0, 0, WIDTH, HEIGHT);
}

/** Фото, яке застосунок кладе поверх відео: стає збоку внизу. */
function sticker(pen: Pen, photo: Photo, index: number, time: number) {
  const since = time - 0.35 - index * 0.3;
  if (since < 0) return;
  const size = fitted(photo, { width: 340, height: 340 }) * spring(span(since, 0, 0.28));
  const at = { x: index ? 250 : WIDTH - 250, y: 1120, turn: Math.sin(time * 2.4 + index) * 0.05 };
  pen.globalAlpha = Math.min(1, echo(since, 3) + 0.35);
  put(pen, photo, photo.outline.accent, { ...at, size: size * 1.06 });
  pen.globalAlpha = 1;
  put(pen, photo, photo.picture, { ...at, size });
}

type Sketch = Extract<FilmShot['content'], { kind: 'sketch' }>;

function sketch(
  pen: Pen,
  { photo, label, note }: Sketch,
  room: Rect,
  { accent, plate }: (typeof PALETTES)['scanner'],
  time: number,
) {
  const height = note ? room.height - 250 : room.height - 90;
  const middle = { x: room.x + room.width / 2, y: room.y + height / 2 };
  if (photo) {
    pen.globalAlpha = 0.9;
    put(pen, photo, photo.picture, {
      ...middle,
      size: fitted(photo, { width: room.width * 0.7, height: height * 0.8 }),
      turn: Math.sin(time * 1.6) * 0.02,
    });
    pen.globalAlpha = 1;
  }
  pen.strokeStyle = '#ffffff';
  pen.lineWidth = 7;
  const [left, right, top, bottom] = [room.x, room.x + room.width, room.y, room.y + height];
  for (const [x, y, dx, dy] of [
    [left, top, 1, 1],
    [right, top, -1, 1],
    [left, bottom, 1, -1],
    [right, bottom, -1, -1],
  ] as const) {
    pen.beginPath();
    pen.moveTo(x, y + dy * 80);
    pen.lineTo(x, y);
    pen.lineTo(x + dx * 80, y);
    pen.stroke();
  }
  pen.fillStyle = accent[0];
  pen.fillRect(room.x, bottom + 22, room.width, 64);
  drawText(
    pen,
    label,
    { x: room.x + 20, y: bottom + 22, width: room.width - 40, height: 64 },
    { largest: 40, colour: accent[1] },
  );
  if (!note) return;
  pen.fillStyle = plate[0];
  pen.fillRect(room.x, bottom + 86, room.width, 150);
  drawText(
    pen,
    note,
    { x: room.x + 24, y: bottom + 94, width: room.width - 48, height: 134 },
    { largest: 36, colour: plate[1] },
  );
}

/** Ціна з ударом стає під річчю, нижче заклик і попередження: його видно весь кадр. */
function drawPrice(
  pen: Pen,
  { lines, warning }: FilmShot,
  room: Rect,
  { plate, accent }: (typeof PALETTES)['scanner'],
  time: number,
) {
  const [price = '', ...rest] = lines;
  const size = sizeFor(pen, [price], WIDTH - 260, warning ? 176 : 230);
  const height = size * 1.2;
  const y = room.y + room.height + height / 2 + 6;
  const landed = span(time, 0.12, 0.35);
  if (landed > 0) {
    drawLine(
      pen,
      price,
      { x: WIDTH / 2, y, scale: mix(2.8, 1, spring(landed)), turn: mix(-0.25, -0.03, landed) },
      { size, height, padding: size * 0.2 },
      accent,
    );
  }
  let below = y + height / 2 + 18;
  for (const [index, line] of rest.entries()) {
    const share = span(time, 0.5 + index * 0.15, 0.72 + index * 0.15);
    const small = sizeFor(pen, [line], WIDTH - 300, warning ? 72 : 96);
    if (share > 0) {
      drawLine(
        pen,
        line,
        { x: WIDTH / 2, y: below + small * 0.63, scale: mix(1.5, 1, spring(share)) },
        { size: small, height: small * 1.26, padding: small * 0.3 },
        plate,
      );
    }
    below += small * 1.26 + 14;
  }
  if (warning) drawWarning(pen, warning);
}

/** Смуга на всю ширину: 316 пікселів із 1920 це 16 % площі кадру, а закон вимагає 15. */
const WARNING = { top: SAFE.bottom - 316, height: 316 };

function drawWarning(pen: Pen, { text, also }: { text: string; also: string }) {
  const { top, height } = WARNING;
  pen.fillStyle = '#ffffff';
  pen.fillRect(0, top, WIDTH, height);
  const inner = { x: SAFE.side, width: WIDTH - SAFE.side * 2 };
  drawText(pen, text, { ...inner, y: top + 14, height: 172 }, { largest: 66, colour: '#111111' });
  drawText(pen, also, { ...inner, y: top + 190, height: 112 }, { largest: 42, colour: '#111111' });
}
