import type { Motion } from '@/domain/script';
import {
  BEAT,
  clamp,
  echo,
  fast,
  fitted,
  mix,
  type Palette,
  type Pen,
  type Photo,
  put,
  type Rect,
  random,
  slow,
  smooth,
  span,
  spring,
} from './kit';

/** Рухи, якими застосунок показує фото товару. Кожен малює лише свою річ: тло й напис уже є. */

export type Stage = {
  pen: Pen;
  /** Секунди від початку кадру й скільки він триває. */
  time: number;
  seconds: number;
  /** Коли зʼявляється напис: на загадці це мить відповіді. */
  textAt: number;
  photos: Photo[];
  palette: Palette;
  /** Де в кадрі є місце для речі. */
  room: Rect;
};

/** Мить головного удару кадру: на неї припадають спалах, поштовх камери й гучний звук. */
export const HITS: Record<Motion, (seconds: number, textAt: number) => number | null> = {
  drop: () => 0.26,
  zoom: () => null,
  scan: () => null,
  guess: (seconds, textAt) => (textAt > 0 ? textAt : seconds / 2),
  swap: (seconds) => Math.min(0.9, seconds * 0.4),
  burst: () => null,
  price: () => 0.35,
};

/** Коли з першої речі вилітає кожна наступна. */
export const burstTimes = (count: number, seconds: number) =>
  Array.from(
    { length: count },
    (_, i) => 0.25 + (i * (seconds * 0.68 - 0.25)) / Math.max(1, count),
  );

/** Коли промінь сканера доходить до кожної речі всередині. */
export const scanTimes = (count: number, seconds: number) =>
  Array.from({ length: count }, (_, i) => 0.3 + ((i + 0.7) / count) * seconds * 0.5);

const centre = ({ x, y, width, height }: Rect) => ({ x: x + width / 2, y: y + height / 2 });

/** Промені позаду речі: після удару вони спалахують і повільно крутяться. */
function rays(pen: Pen, at: { x: number; y: number }, time: number, colour: string, reach = 640) {
  if (time < 0) return;
  pen.save();
  pen.translate(at.x, at.y);
  pen.rotate(time * 0.5);
  pen.fillStyle = colour;
  const long = reach * slow(span(time, 0, 0.3));
  for (let i = 0; i < 16; i++) {
    pen.rotate(Math.PI / 8);
    pen.globalAlpha = (i % 2 ? 0.34 : 0.16) + echo(time, 5) * 0.3;
    pen.beginPath();
    pen.moveTo(0, 0);
    pen.lineTo(long, -long * 0.075);
    pen.lineTo(long, long * 0.075);
    pen.fill();
  }
  pen.restore();
}

/** Іскри, які розлітаються від удару. */
function sparks(
  pen: Pen,
  at: { x: number; y: number },
  time: number,
  colours: string[],
  { count = 34, reach = 560, seed = 3 } = {},
) {
  if (time < 0 || time > 0.9) return;
  const roll = random(seed);
  const share = slow(time / 0.9);
  for (let i = 0; i < count; i++) {
    const [turn, pace, bulk] = [roll() * Math.PI * 2, 0.35 + roll() * 0.65, 8 + roll() * 18];
    const far = reach * pace * share;
    pen.save();
    pen.globalAlpha = 1 - share;
    pen.fillStyle = colours[i % colours.length] ?? '#fff';
    pen.translate(at.x + Math.cos(turn) * far, at.y + Math.sin(turn) * far + time * time * 260);
    pen.rotate(turn + time * 9);
    pen.fillRect(-bulk / 2, -bulk / 5, bulk, bulk / 2.5);
    pen.restore();
  }
}

/** Кільце, яке розходиться від місця удару. */
function ring(pen: Pen, at: { x: number; y: number }, time: number, colour: string, flat = 1) {
  if (time < 0 || time > 0.55) return;
  const share = slow(time / 0.55);
  pen.save();
  pen.globalAlpha = (1 - share) * 0.9;
  pen.strokeStyle = colour;
  pen.lineWidth = mix(34, 3, share);
  pen.beginPath();
  pen.ellipse(at.x, at.y, 90 + 520 * share, (90 + 520 * share) * flat, 0, 0, Math.PI * 2);
  pen.stroke();
  pen.restore();
}

const shadow = (pen: Pen, x: number, y: number, width: number, strength: number) => {
  pen.save();
  pen.globalAlpha = strength;
  pen.fillStyle = '#000';
  pen.filter = 'blur(22px)';
  pen.beginPath();
  pen.ellipse(x, y, width / 2, width * 0.075, 0, 0, Math.PI * 2);
  pen.fill();
  pen.restore();
};

function drop({ pen, time, seconds, photos: [photo], palette, room }: Stage) {
  if (!photo) return;
  const hit = 0.26;
  const size = fitted(photo, room);
  const tall = (size * photo.height) / photo.width;
  const { x, y } = centre(room);
  const floor = y + tall / 2;
  const after = time - hit;
  rays(pen, { x, y }, after, palette.accent[0]);
  ring(pen, { x, y: floor }, after, palette.accent[0], 0.26);
  const jolt = after < 0 ? 0 : echo(after, 8) * Math.cos(after * 30);
  const fall = fast(span(time, 0, hit));
  shadow(pen, x, floor + 8, size * mix(0.5, 1, fall), 0.45 * fall);
  const grow = 1 + 0.06 * smooth(span(time, hit, seconds));
  put(pen, photo, photo.picture, {
    x,
    y: mix(-tall, y + jolt * tall * 0.06, fall),
    size: size * grow,
    turn: (1 - fall) * -0.3 + Math.sin(Math.max(0, after) * 2.2) * 0.022,
    stretch: [1 + jolt * 0.09, 1 - jolt * 0.12],
  });
  sparks(pen, { x, y: floor }, after, [palette.accent[0], palette.second, '#ffffff']);
}

/** Точки, до яких стрибає камера: верх речі, низ і вся річ. */
const STOPS = [
  { x: 0.5, y: 0.24, zoom: 2.3 },
  { x: 0.52, y: 0.74, zoom: 2 },
  { x: 0.5, y: 0.5, zoom: 1 },
] as const;

function zoom({ pen, time, seconds, photos: [photo], palette, room }: Stage) {
  if (!photo) return;
  const size = fitted(photo, room);
  const tall = (size * photo.height) / photo.width;
  const { x, y } = centre(room);
  const step = seconds / STOPS.length;
  const index = Math.min(STOPS.length - 1, Math.floor(time / step));
  const to = STOPS[index] ?? STOPS[2];
  const from = STOPS[index - 1] ?? { x: 0.5, y: 0.5, zoom: 1.25 };
  const passed = time - index * step;
  const share = spring(span(passed, 0, 0.26));
  const scale = mix(from.zoom, to.zoom, share) * (1 + passed * 0.05);
  const focus = { x: mix(from.x, to.x, share), y: mix(from.y, to.y, share) };
  if (index === STOPS.length - 1) rays(pen, { x, y }, passed, palette.accent[0]);
  put(pen, photo, photo.picture, {
    x: x - (focus.x - 0.5) * size * scale,
    y: y - (focus.y - 0.5) * tall * scale,
    size: size * scale,
    turn: Math.sin(time * 1.7) * 0.02,
  });
  if (index === STOPS.length - 1) return;
  // Кільце показує, на що дивитися.
  const seen = spring(span(passed, 0.16, 0.4));
  if (seen <= 0) return;
  pen.save();
  pen.translate(x, y);
  pen.rotate(time * 1.4);
  pen.strokeStyle = palette.accent[0];
  pen.lineWidth = 12;
  pen.setLineDash([90, 44]);
  pen.beginPath();
  pen.arc(0, 0, 250 * seen, 0, Math.PI * 2);
  pen.stroke();
  pen.restore();
}

function scan({ pen, time, seconds, photos, palette, room }: Stage) {
  const [photo, ...inside] = photos;
  if (!photo) return;
  const size = fitted(photo, room);
  const tall = (size * photo.height) / photo.width;
  const { x, y } = centre(room);
  const top = y - tall / 2;
  const share = smooth(span(time, 0.1, seconds * 0.6));
  const beam = mix(top - 30, top + tall + 40, share);
  const at = { x, y, size: size * (1 + 0.04 * (time / seconds)) };
  put(pen, photo, photo.picture, at);
  pen.save();
  pen.beginPath();
  pen.rect(0, 0, 2000, beam);
  pen.clip();
  put(pen, photo, photo.xray, at);
  pen.restore();

  // Речі всередині стоять рядами: контур спалахує, щойно до нього дійшов промінь.
  const columns = inside.length <= 2 ? inside.length : inside.length <= 4 ? 2 : 3;
  const rows = Math.ceil(inside.length / Math.max(1, columns));
  // Ряди трохи ширші за саму річ: дрібні контури на тканині губилися б.
  const cell = {
    width: (Math.max(size, 620) * 1.12) / Math.max(1, columns),
    height: (tall * 0.92) / Math.max(1, rows),
  };
  for (const [index, item] of inside.entries()) {
    const seen = time - (scanTimes(inside.length, seconds)[index] ?? 0);
    if (seen < 0) continue;
    const row = Math.floor(index / columns);
    const inRow = Math.min(columns, inside.length - row * columns);
    pen.globalAlpha = clamp(0.62 + echo(seen, 4) + Math.sin(time * 7 + index * 2) * 0.12);
    put(pen, item, index % 2 ? item.outline.accent : item.outline.second, {
      x: x + ((index % columns) - (inRow - 1) / 2) * cell.width,
      y: y + (row - (rows - 1) / 2) * cell.height,
      size:
        fitted(item, { width: cell.width * 0.86, height: cell.height * 0.84 }) *
        mix(1.5, 1, spring(span(seen, 0, 0.22))),
      turn: Math.sin(time * 1.5 + index) * 0.07,
    });
  }
  pen.globalAlpha = 1;
  if (share <= 0 || share >= 1) return;
  const light = pen.createLinearGradient(0, beam - 170, 0, beam);
  light.addColorStop(0, `${palette.accent[0]}00`);
  light.addColorStop(1, `${palette.accent[0]}66`);
  pen.fillStyle = light;
  pen.fillRect(room.x - 30, beam - 170, room.width + 60, 170);
  pen.fillStyle = '#ffffff';
  pen.shadowColor = palette.accent[0];
  pen.shadowBlur = 40;
  pen.fillRect(room.x - 60, beam - 4, room.width + 120, 9);
  pen.shadowBlur = 0;
}

function guess(stage: Stage) {
  const {
    pen,
    time,
    seconds,
    textAt,
    photos: [photo],
    palette,
    room,
  } = stage;
  if (!photo) return;
  const answer = HITS.guess(seconds, textAt) ?? 0;
  const at = centre(room);
  const size = fitted(photo, { width: room.width * 0.86, height: room.height * 0.82 });
  const after = time - answer;
  if (after < 0) {
    const tension = time / answer;
    const shake = tension ** 3 * 15;
    put(pen, photo, photo.outline.second, {
      x: at.x + Math.sin(time * 61) * shake,
      y: at.y + Math.cos(time * 53) * shake,
      size: size * mix(0.78, 1.02, spring(span(time, 0, 0.24))) * (1 + tension * 0.06),
      turn: Math.sin(time * 3.4) * 0.11,
    });
    // Час на відповідь збігає.
    const [width, height] = [room.width * 0.82, 26];
    const [left, y] = [at.x - width / 2, room.y + room.height - 8];
    pen.fillStyle = 'rgba(255, 255, 255, .2)';
    pen.fillRect(left, y, width, height);
    pen.fillStyle = tension > 0.65 ? palette.second : palette.accent[0];
    pen.fillRect(left, y, width * (1 - tension), height);
    return;
  }
  rays(pen, at, after, palette.accent[0]);
  ring(pen, at, after, palette.second);
  put(pen, photo, photo.picture, {
    ...at,
    size: size * mix(1.5, 1.04, spring(span(after, 0, 0.24))),
    turn: mix(0.2, 0, slow(span(after, 0, 0.3))) + Math.sin(after * 2.6) * 0.03,
  });
  sparks(pen, at, after, [palette.accent[0], palette.second, '#ffffff'], { reach: 680 });
}

function swap({ pen, time, seconds, photos: [first, second], palette, room }: Stage) {
  if (!first || !second) return;
  const turnAt = HITS.swap(seconds, 0) ?? 0;
  const at = centre(room);
  const after = time - turnAt;
  const shown = after < 0 ? first : second;
  const side =
    after < 0 ? 1 - fast(span(time, turnAt - 0.2, turnAt)) : spring(span(after, 0, 0.26));
  if (after >= 0) {
    rays(pen, at, after, palette.accent[0]);
    ring(pen, at, after, palette.second);
  }
  const wide = after < 0 ? 0.9 : 1 + 0.05 * span(after, 0, seconds - turnAt);
  put(pen, shown, shown.picture, {
    ...at,
    size: fitted(shown, room) * wide,
    turn: Math.sin(time * 2.2) * 0.025,
    stretch: [Math.max(0.02, side), 1],
  });
  sparks(pen, at, after, [palette.accent[0], palette.second, '#ffffff'], { reach: 700 });
}

function burst({ pen, time, seconds, photos, palette, room }: Stage) {
  const [photo, ...items] = photos;
  if (!photo) return;
  const at = centre(room);
  const times = burstTimes(items.length, seconds);
  const latest = Math.max(...times.map((start) => echo(time - start, 9)));
  rays(pen, at, time, palette.accent[0], 700);
  const orbit = time * 0.16;
  const places = items.map((_, index) => {
    const turn = -Math.PI / 2 + (index / items.length) * Math.PI * 2 + orbit;
    return { x: at.x + Math.cos(turn) * 385, y: at.y + Math.sin(turn) * room.height * 0.44 };
  });
  const bulk = items.length > 8 ? 200 : 240;
  const middle = fitted(photo, { width: room.width * 0.42, height: room.height * 0.5 });
  put(pen, photo, photo.picture, {
    ...at,
    size: middle * spring(span(time, 0, 0.22)) * (1 + latest * 0.13),
    turn: Math.sin(time * 9) * 0.03 * latest,
  });
  for (const [index, item] of items.entries()) {
    const since = time - (times[index] ?? 0);
    const place = places[index];
    if (since < 0 || !place) continue;
    const way = spring(span(since, 0, 0.3));
    const [x, y] = [mix(at.x, place.x, way), mix(at.y, place.y, way)];
    const size =
      fitted(item, { width: bulk, height: bulk }) * mix(0.2, 1, slow(span(since, 0, 0.26)));
    const flash = echo(since - 0.2, 6);
    if (flash > 0.02) {
      pen.globalAlpha = Math.min(1, flash);
      put(pen, item, item.outline.accent, { x, y, size: size * 1.05 });
      pen.globalAlpha = 1;
    }
    put(pen, item, item.picture, {
      x,
      y,
      size: size * (1 + echo((time - index * 0.05) % BEAT, 9) * 0.03),
      turn: mix(2.4, 0, way) + Math.sin(time * 2 + index) * 0.05,
    });
    sparks(pen, place, since - 0.18, [palette.accent[0], '#ffffff'], {
      count: 9,
      reach: 170,
      seed: index,
    });
  }
}

/** Лише річ: ціну й попередження кладе сам кадр, бо вони мають стояти рівно й довго. */
function price({ pen, time, photos: [photo], palette, room }: Stage) {
  if (!photo) return;
  const at = centre(room);
  rays(pen, at, time, palette.accent[0], 760);
  put(pen, photo, photo.picture, {
    ...at,
    size: fitted(photo, room) * mix(0.6, 1, spring(span(time, 0, 0.26))),
    turn: Math.sin(time * 2.4) * 0.035,
  });
}

export const MOVES: Record<Motion, (stage: Stage) => void> = {
  drop,
  zoom,
  scan,
  guess,
  swap,
  burst,
  price,
};
