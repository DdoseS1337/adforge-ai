import {
  BEAT,
  echo,
  font,
  mix,
  type Palette,
  type Pen,
  type Rect,
  SAFE,
  span,
  spring,
  WIDTH,
} from './kit';

/** Написи ролика: кожен рядок на своїй плашці, тож його видно на будь-якій картинці. */

const LARGEST = 138;
const ROOM = WIDTH - SAFE.side * 2;
/** Літери Oswald сидять у рядку трохи нижче середини. */
const BASELINE = 0.36;
const LINE_GAP = 14;

/** У шрифтах реклами немає модифікаторного апострофа, а в українських словах він потрібен. */
const printed = (line: string) => line.replace(/['ʼ]/g, '’');
const loud = (line: string) => printed(line).toUpperCase();

/** Найбільший розмір, з яким усі рядки вміщаються в ширину. */
export function sizeFor(pen: Pen, lines: string[], room: number, largest: number): number {
  pen.font = font('Oswald', 100);
  const widest = Math.max(1, ...lines.map((line) => pen.measureText(loud(line)).width));
  return Math.min(largest, (room / widest) * 100);
}

export type Plate = { size: number; height: number; padding: number };
const plateOf = (size: number): Plate => ({ size, height: size * 1.26, padding: size * 0.26 });

/** Дрібнішим напис не робимо навіть тоді, коли він трохи закриє річ. */
const SMALLEST = 96;

/** Напис кадру. Повертає, де він скінчився: нижче стає річ. */
export function captionPlate(
  pen: Pen,
  lines: string[],
  /** Лінія, до якої напис має вміститися, якщо річ у кадрі вже стоїть. */
  floor: number = Number.POSITIVE_INFINITY,
): Plate & { bottom: number } {
  const top = SAFE.top + 16;
  const fits = ((floor - top) / lines.length - LINE_GAP) / plateOf(1).height;
  const largest = Math.min(LARGEST, Math.max(SMALLEST, fits));
  const plate = plateOf(sizeFor(pen, lines, ROOM - LARGEST * 0.52, largest));
  return { ...plate, bottom: top + lines.length * (plate.height + LINE_GAP) };
}

/** Рядок на плашці з центром у точці. */
export function drawLine(
  pen: Pen,
  line: string,
  at: { x: number; y: number; scale?: number; turn?: number },
  { size, height, padding }: Plate,
  [plate, ink]: [string, string],
) {
  const { x, y, scale = 1, turn = 0 } = at;
  pen.font = font('Oswald', size);
  const width = pen.measureText(loud(line)).width + padding * 2;
  pen.save();
  pen.translate(x, y);
  pen.rotate(turn);
  pen.scale(scale, scale);
  pen.fillStyle = 'rgba(0, 0, 0, .35)';
  pen.fillRect(-width / 2 + 10, -height / 2 + 12, width, height);
  pen.fillStyle = plate;
  pen.fillRect(-width / 2, -height / 2, width, height);
  pen.fillStyle = ink;
  pen.textAlign = 'center';
  pen.fillText(loud(line), 0, size * BASELINE);
  pen.restore();
}

/** Рядки влітають один за одним і ледь здригаються на удар. */
export function drawCaption(
  pen: Pen,
  lines: string[],
  { plate, accent }: Palette,
  /** Секунди від появи напису. */
  time: number,
  floor?: number,
) {
  if (time < 0 || lines.length === 0) return;
  const { size, height, padding } = captionPlate(pen, lines, floor);
  const pulse = 1 + echo(time % BEAT, 9) * 0.018;
  for (const [index, line] of lines.entries()) {
    const share = span(time, index * 0.13, index * 0.13 + 0.2);
    if (share === 0) continue;
    // Останній рядок яскравий: у ньому відповідь або головна думка.
    const bright = lines.length > 1 && index === lines.length - 1;
    drawLine(
      pen,
      line,
      {
        x: WIDTH / 2,
        y: SAFE.top + 16 + height / 2 + index * (height + LINE_GAP),
        scale: mix(1.7, 1, spring(share)) * pulse,
        turn: (index % 2 ? 1 : -1) * mix(0.16, 0.014, share),
      },
      { size, height, padding },
      bright ? accent : plate,
    );
  }
}

/** Розкладає текст на рядки так, щоб він вмістився в прямокутник. */
function wrap(pen: Pen, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of printed(text).split(/\s+/)) {
    const longer = line ? `${line} ${word}` : word;
    if (line && pen.measureText(longer).width > width) {
      lines.push(line);
      line = word;
    } else line = longer;
  }
  return [...lines, line];
}

/** Звичайний текст у прямокутнику: найбільшим розміром, який туди вміщається. */
export function drawText(
  pen: Pen,
  text: string,
  { x, y, width, height }: Rect,
  {
    largest,
    colour,
    align = 'center',
  }: { largest: number; colour: string; align?: 'center' | 'left' },
) {
  let size = largest;
  let lines: string[] = [];
  for (; size > 18; size -= 2) {
    pen.font = font('Golos', size);
    lines = wrap(pen, text, width);
    const widest = Math.max(...lines.map((line) => pen.measureText(line).width));
    if (lines.length * size * 1.22 <= height && widest <= width) break;
  }
  const step = size * 1.22;
  const top = y + (height - lines.length * step) / 2 + size * 0.95;
  pen.fillStyle = colour;
  pen.textAlign = align;
  for (const [index, line] of lines.entries()) {
    pen.fillText(line, align === 'center' ? x + width / 2 : x, top + index * step);
  }
}
