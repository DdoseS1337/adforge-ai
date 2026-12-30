import type { Theme } from '@/domain/script';
import {
  BEAT,
  type Canvas,
  echo,
  HEIGHT,
  PALETTES,
  type Palette,
  type Pen,
  random,
  sheet,
  WIDTH,
} from './kit';

/** Тло кадру: рухається весь час і здригається на кожен удар музики. */

const CENTRE = { x: WIDTH / 2, y: 860 };

const stills = new Map<string, Canvas>();
/** Те, що від часу не залежить, малюємо один раз. */
function still(key: string, draw: (pen: Pen) => void, size: [number, number] = [WIDTH, HEIGHT]) {
  const known = stills.get(key);
  if (known) return known;
  const made = sheet(...size, draw);
  stills.set(key, made);
  return made;
}

function ground(pen: Pen, theme: Theme, { ground: [near, far] }: Palette) {
  const canvas = still(`ground:${theme}`, (sketch) => {
    const paint = sketch.createRadialGradient(CENTRE.x, CENTRE.y, 60, CENTRE.x, CENTRE.y, 1250);
    paint.addColorStop(0, near);
    paint.addColorStop(1, far);
    sketch.fillStyle = paint;
    sketch.fillRect(0, 0, WIDTH, HEIGHT);
  });
  pen.drawImage(canvas, 0, 0);
}

/** Мʼяке світло посеред кадру. */
function glow(pen: Pen, colour: string, strength: number, radius = 760) {
  const key = `glow:${colour}`;
  const canvas = still(
    key,
    (sketch) => {
      const paint = sketch.createRadialGradient(256, 256, 0, 256, 256, 256);
      paint.addColorStop(0, colour);
      paint.addColorStop(1, `${colour}00`);
      sketch.fillStyle = paint;
      sketch.fillRect(0, 0, 512, 512);
    },
    [512, 512],
  );
  pen.globalAlpha = strength;
  pen.drawImage(canvas, CENTRE.x - radius, CENTRE.y - radius, radius * 2, radius * 2);
  pen.globalAlpha = 1;
}

/** Дрібні частинки, які пливуть угору або вниз. */
function dust(pen: Pen, time: number, colour: string, { count = 46, speed = -90, size = 7 } = {}) {
  const roll = random(11);
  pen.fillStyle = colour;
  for (let i = 0; i < count; i++) {
    const [x, y, pace, bulk] = [roll() * WIDTH, roll() * HEIGHT, 0.4 + roll(), roll()];
    const drift = (y + time * speed * pace) % HEIGHT;
    pen.globalAlpha = 0.12 + bulk * 0.4;
    const side = 2 + bulk * size;
    pen.fillRect(x + Math.sin(time * pace + i) * 24, (drift + HEIGHT) % HEIGHT, side, side);
  }
  pen.globalAlpha = 1;
}

function scanner(pen: Pen, time: number, { accent, second }: Palette, pulse: number) {
  glow(pen, accent[0], 0.1 + pulse * 0.12);
  pen.strokeStyle = accent[0];
  pen.lineWidth = 2;
  const cell = 90;
  const shift = (time * 60) % cell;
  pen.globalAlpha = 0.1;
  pen.beginPath();
  for (let x = cell / 2; x < WIDTH; x += cell) pen.rect(x, 0, 0, HEIGHT);
  for (let y = shift; y < HEIGHT; y += cell) pen.rect(0, y, WIDTH, 0);
  pen.stroke();
  dust(pen, time, second, { count: 26, speed: -140, size: 5 });
  // Позначки на краях екрана біжать, наче прилад щось рахує.
  pen.fillStyle = accent[0];
  for (let i = 0; i < 40; i++) {
    const long = (i + Math.floor(time * 12)) % 5 === 0;
    pen.globalAlpha = long ? 0.8 : 0.3;
    pen.fillRect(22, 300 + i * 34, long ? 26 : 13, 4);
    pen.fillRect(WIDTH - 22 - (long ? 26 : 13), 300 + i * 34, long ? 26 : 13, 4);
  }
  pen.globalAlpha = 1;
}

function arcade(pen: Pen, time: number, { accent, second }: Palette, pulse: number) {
  pen.save();
  pen.translate(CENTRE.x, CENTRE.y);
  pen.rotate(time * 0.22);
  for (let i = 0; i < 24; i++) {
    pen.rotate(Math.PI / 12);
    pen.fillStyle = i % 2 ? second : accent[0];
    pen.globalAlpha = (i % 2 ? 0.2 : 0.11) + pulse * 0.08;
    pen.beginPath();
    pen.moveTo(0, 0);
    pen.lineTo(1300, -86);
    pen.lineTo(1300, 86);
    pen.fill();
  }
  pen.restore();
  glow(pen, second, 0.42 + pulse * 0.3, 620);
  // Вогні по краях кадру перемикаються на кожен удар.
  const step = Math.floor(time / (BEAT / 2));
  const bulb = (x: number, y: number, index: number) => {
    const lit = (index + step) % 3 === 0;
    pen.globalAlpha = lit ? 1 : 0.28;
    pen.fillStyle = lit ? accent[0] : second;
    pen.beginPath();
    pen.arc(x, y, lit ? 13 : 9, 0, Math.PI * 2);
    pen.fill();
  };
  for (let i = 0; i < 26; i++) {
    bulb(28, 40 + i * 74, i);
    bulb(WIDTH - 28, 40 + i * 74, i + 1);
  }
  pen.globalAlpha = 1;
}

function field(pen: Pen, time: number, { accent, second }: Palette, pulse: number) {
  const relief = still(
    'relief',
    (sketch) => {
      sketch.strokeStyle = second;
      for (let level = 1; level <= 22; level++) {
        sketch.globalAlpha = level % 5 === 0 ? 0.3 : 0.14;
        sketch.lineWidth = level % 5 === 0 ? 4 : 2;
        sketch.beginPath();
        for (let step = 0; step <= 180; step++) {
          const turn = (step / 180) * Math.PI * 2;
          const bend =
            Math.sin(turn * 3 + level * 0.32) * 0.13 + Math.sin(turn * 5 - level * 0.2) * 0.07;
          const reach = level * 62 * (1 + bend);
          sketch.lineTo(700 + Math.cos(turn) * reach, 1100 + Math.sin(turn) * reach * 1.25);
        }
        sketch.stroke();
      }
    },
    [1400, 2200],
  );
  const zoom = 1.02 + pulse * 0.02;
  pen.save();
  pen.translate(CENTRE.x, CENTRE.y);
  pen.rotate(Math.sin(time * 0.15) * 0.06);
  pen.scale(zoom, zoom);
  pen.drawImage(relief, -700 - time * 14, -1100 + time * 10);
  pen.restore();
  glow(pen, second, 0.16 + pulse * 0.1);
  // Кути прицілу камери.
  pen.strokeStyle = accent[0];
  pen.lineWidth = 6;
  pen.globalAlpha = 0.75;
  const [left, right, top, bottom] = [48, WIDTH - 48, 246, 1400];
  for (const [x, y, dx, dy] of [
    [left, top, 1, 1],
    [right, top, -1, 1],
    [left, bottom, 1, -1],
    [right, bottom, -1, -1],
  ] as const) {
    pen.beginPath();
    pen.moveTo(x, y + dy * 70);
    pen.lineTo(x, y);
    pen.lineTo(x + dx * 70, y);
    pen.stroke();
  }
  pen.globalAlpha = 1;
  dust(pen, time, second, { count: 40, speed: 60 });
}

function clean(pen: Pen, time: number, { accent, second }: Palette, pulse: number) {
  pen.save();
  pen.translate(CENTRE.x, CENTRE.y);
  pen.rotate(-0.42);
  for (let i = -6; i < 7; i++) {
    pen.fillStyle = second;
    pen.globalAlpha = 0.06;
    pen.fillRect(-1500, i * 190 + ((time * 70) % 190), 3000, 86);
  }
  pen.restore();
  pen.globalAlpha = 1;
  // Коло іншого кольору, ніж плашка напису: інакше вона б на ньому загубилася.
  pen.fillStyle = '#ffcb3d';
  pen.beginPath();
  pen.arc(CENTRE.x, CENTRE.y + 60, 400 + pulse * 34, 0, Math.PI * 2);
  pen.fill();
  const roll = random(5);
  for (let i = 0; i < 14; i++) {
    const [x, y, turn, bulk] = [roll() * WIDTH, 200 + roll() * 1300, roll() * 6, 16 + roll() * 26];
    pen.save();
    pen.translate(x, y + Math.sin(time * 2 + turn) * 26);
    pen.rotate(turn + time * 1.2);
    pen.fillStyle = i % 2 ? second : accent[0];
    if (i % 3) pen.fillRect(-bulk / 2, -bulk / 2, bulk, bulk);
    else {
      pen.beginPath();
      pen.arc(0, 0, bulk / 2, 0, Math.PI * 2);
      pen.fill();
    }
    pen.restore();
  }
}

const DRAW = { scanner, arcade, field, clean };

export function backdrop(pen: Pen, theme: Theme, time: number) {
  const palette = PALETTES[theme];
  ground(pen, theme, palette);
  DRAW[theme](pen, time, palette, echo(time % BEAT, 8));
  // Краї темніші, тож погляд лишається посередині.
  if (theme === 'clean') return;
  const edge = still('edge', (sketch) => {
    const paint = sketch.createRadialGradient(CENTRE.x, CENTRE.y, 620, CENTRE.x, CENTRE.y, 1300);
    paint.addColorStop(0, 'rgba(0, 0, 0, 0)');
    paint.addColorStop(1, 'rgba(0, 0, 0, .55)');
    sketch.fillStyle = paint;
    sketch.fillRect(0, 0, WIDTH, HEIGHT);
  });
  pen.drawImage(edge, 0, 0);
}
