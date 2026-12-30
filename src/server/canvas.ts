import sharp from 'sharp';
import { FORMATS, type Format, type Scene } from '@/domain/studio';

/**
 * Полотна для ComfyUI. Один PNG каже моделі все: колір це те, що вона бачить, а непрозоре це те,
 * чого вона не чіпає. Для скла й рухомої камери непрозорого немає зовсім, і малює все модель.
 */
export type Canvas = { data: Buffer; width: number; height: number };

/** Готова картинка або кадр ролика: лише колір, без прозорості. */
export type Backdrop = { data: Buffer; width: number; height: number };

/**
 * Найбільший розмір товару й рядок, на якому стоїть його низ, у пікселях кадру. У 9:16 товар такий
 * самий, як у 4:5, і стоїть там само, де опиниться після домальовування.
 */
const PLACES: Record<Format, { tall: number; wide: number; floor: number }> = {
  '1x1': { tall: 691.2, wide: 712.8, floor: 885.6 },
  '4x5': { tall: 783, wide: 756, floor: 1066.5 },
  '9x16': { tall: 783, wide: 756, floor: 1306.5 },
};

/** Рівне тло студії, яке модель замінить сценою. */
const BACKDROP = 210;

/** Де в кадрі 9:16 лежить картинка 4:5 і як мʼяко переходить у домальоване. */
const TALL = { top: 240, middle: 1344, feather: 48 };

/** Вище за цю частку висоти кадру 9:16 товар у сцені не сягає: там вільно для напису. */
export const ABOVE_PRODUCT = (PLACES['9x16'].floor - PLACES['9x16'].tall) / FORMATS['9x16'].height;

/** Від цього рівня маски піксель вважаємо самим товаром, а не його краєм. */
const SURE = 230;

const clamp = (value: number, from = 0, to = 1) => Math.max(from, Math.min(to, value));

const rgb = (image: Uint8Array) =>
  sharp(image).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });

const plane = (data: Buffer, width: number, height: number) =>
  sharp(data, { raw: { width, height, channels: 1 } }).toColourspace('b-w');

export const toPng = ({ data, width, height }: Canvas) =>
  sharp(data, { raw: { width, height, channels: 4 } })
    .png({ compressionLevel: 6 })
    .toBuffer();

export async function readBackdrop(picture: Uint8Array): Promise<Backdrop> {
  const { data, info } = await rgb(picture);
  return { data, width: info.width, height: info.height };
}

/** Кадр як PNG, а якщо дали прозорий шар, то разом із ним. Формат файла вибирає вже той, хто зберігає. */
export const show = ({ data, width, height }: Backdrop, layer?: Canvas) =>
  sharp(data, { raw: { width, height, channels: 3 } })
    .composite(layer ? [{ input: layer.data, raw: { width, height, channels: 4 } }] : [])
    .png({ compressionLevel: 2 })
    .toBuffer();

/** Прозорість фото, якщо його тло вже прибрали. null, якщо фото звичайне. */
export async function maskInside(photo: Uint8Array): Promise<Buffer | null> {
  const { hasAlpha } = await sharp(photo).metadata();
  if (!hasAlpha) return null;
  const alpha = await sharp(photo).extractChannel('alpha').raw().toBuffer();
  let clear = 0;
  for (const value of alpha) if (value < 8) clear += 1;
  const share = clear / alpha.length;
  return share > 0.02 && share < 0.98 ? alpha : null;
}

/** Маска з ComfyUI: сіра картинка, біле це товар. Розмір такий самий, як у фото. */
export async function readMask(image: Uint8Array): Promise<Buffer> {
  return sharp(image).extractChannel(0).raw().toBuffer();
}

/**
 * Вирізає товар. На межі фото колір товару вже змішаний із тлом, тож беремо чистий із глибини й
 * тягнемо назовні: інакше навколо товару лишилася б облямівка кольору старого тла.
 */
export async function cutOut(photo: Uint8Array, mask: Buffer): Promise<Buffer> {
  const { data, info } = await rgb(photo);
  const { width, height } = info;
  const pixels = width * height;
  if (mask.length !== pixels) throw new Error('Маска іншого розміру, ніж фото');

  const deep = await plane(mask, width, height).blur(1.6).raw().toBuffer();
  const pure = Buffer.alloc(pixels * 4);
  for (let i = 0; i < pixels; i++) {
    if ((deep[i] ?? 0) < 246) continue;
    data.copy(pure, i * 4, i * 3, i * 3 + 3);
    pure[i * 4 + 3] = 255;
  }
  // sharp розмиває колір разом із прозорістю, тож назовні йде колір товару, а не темрява.
  const spread = (reach: number) =>
    sharp(pure, { raw: { width, height, channels: 4 } })
      .blur(reach)
      .raw()
      .toBuffer();
  // Ближнє розмиття точніше тримає колір краю, а далеке дістає туди, куди перше вже не сягає.
  const [near, far] = await Promise.all([spread(2.2), spread(8)]);
  const reaches = (colours: Buffer, i: number) => (colours[i * 4 + 3] ?? 0) >= 2;
  const out = Buffer.alloc(pixels * 4);
  for (let i = 0; i < pixels; i++) {
    // Тонка деталь глибини не має, але вона теж товар: її колір лишаємо таким, як на фото.
    const isProduct = (mask[i] ?? 0) >= SURE;
    const source = [pure, near, ...(isProduct ? [] : [far])].find((colours) => reaches(colours, i));
    if (source) source.copy(out, i * 4, i * 4, i * 4 + 3);
    else data.copy(out, i * 4, i * 3, i * 3 + 3);
    out[i * 4 + 3] = mask[i] ?? 0;
  }
  return toPng({ data: out, width, height });
}

export type Box = { left: number; top: number; width: number; height: number };

/** Прямокутник, у якому лежить товар. */
function boxOf(alpha: Buffer, width: number, height: number): Box | null {
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((alpha[y * width + x] ?? 0) <= 24) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = y;
    }
  }
  return right < 0 ? null : { left, top, width: right - left + 1, height: bottom - top + 1 };
}

/** Куди в кадрі стане товар: по центру, низом на поверхні, не вищий і не ширший за свою частку. */
function placeOf(box: Box, format: Format): Box {
  const { tall, wide, floor } = PLACES[format];
  const scale = Math.min(tall / box.height, wide / box.width);
  const width = Math.round(box.width * scale);
  const height = Math.round(box.height * scale);
  const left = Math.round((FORMATS[format].width - width) / 2);
  return { left, top: Math.round(floor - height), width, height };
}

/** Де й у яких межах стоїть товар на готовій картинці: тексту й тіням туди не можна. */
export async function productPlace(
  cutout: Uint8Array,
  format: Format,
): Promise<Box & { alpha: Buffer }> {
  const { data, info } = await sharp(cutout)
    .extractChannel('alpha')
    .raw()
    .toBuffer({ resolveWithObject: true });
  const box = boxOf(data, info.width, info.height);
  if (!box) throw new Error('На вирізаному фото немає товару');
  const place = placeOf(box, format);
  const alpha = await plane(data, info.width, info.height)
    .extract(box)
    .resize({ width: place.width, height: place.height, fit: 'fill' })
    .raw()
    .toBuffer();
  return { ...place, alpha };
}

/** Чи є на вирізаному фото товар: порожня маска або маска на весь кадр це помилка вирізання. */
export function looksCut(alpha: Buffer): boolean {
  let kept = 0;
  for (const value of alpha) if (value > 128) kept += 1;
  const share = kept / alpha.length;
  return share > 0.01 && share < 0.97;
}

/**
 * Ставить вирізаний товар на рівне тло потрібного формату. Низ тла темніший, а під товаром
 * мʼяка тінь: із цією підказкою модель ставить товар на поверхню, а не підвішує в повітрі.
 * Товар, знятий згори, лежить, тож у нього тінь довкола.
 */
export async function placeProduct(
  cutout: Uint8Array,
  format: Format,
  view?: Scene['view'],
): Promise<Canvas> {
  const { width: W, height: H } = FORMATS[format];
  const { data, info } = await sharp(cutout).raw().toBuffer({ resolveWithObject: true });
  // Колір і маску зменшуємо окремо: разом sharp домішав би до країв темне з прозорих місць.
  const pixels = info.width * info.height;
  const colours = Buffer.alloc(pixels * 3);
  const mask = Buffer.alloc(pixels);
  for (let i = 0; i < pixels; i++) {
    data.copy(colours, i * 3, i * 4, i * 4 + 3);
    mask[i] = data[i * 4 + 3] ?? 0;
  }
  const box = boxOf(mask, info.width, info.height);
  if (!box) throw new Error('На вирізаному фото немає товару');

  const { left: x0, top: y0, width: w, height: h } = placeOf(box, format);
  const size = { width: w, height: h, fit: 'fill' as const };
  const raw = { width: info.width, height: info.height, channels: 3 as const };
  const [product, alpha] = await Promise.all([
    sharp(colours, { raw }).extract(box).resize(size).raw().toBuffer(),
    plane(mask, info.width, info.height).extract(box).resize(size).raw().toBuffer(),
  ]);

  const shades =
    view === 'above'
      ? await shadeAround({ alpha, left: x0, top: y0, width: w, height: h }, W, H)
      : shadeBelow({ alpha, left: x0, top: y0, width: w, height: h }, W, H);
  const canvas = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    canvas.fill(Math.round(BACKDROP * (shades[i] ?? 1)), i * 4, i * 4 + 3);
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const source = y * w + x;
      // Маска трохи ширша за сам товар: підтискаємо її на пів пікселя.
      const kept = clamp(((alpha[source] ?? 0) / 255 - 0.4) / 0.5);
      if (kept === 0) continue;
      const target = ((y0 + y) * W + x0 + x) * 4;
      product.copy(canvas, target, source * 3, source * 3 + 3);
      canvas[target + 3] = Math.round(kept * 255);
    }
  }
  return { data: canvas, width: W, height: H };
}

type Placed = Box & { alpha: Buffer };

/** Підлога темніша за стіну, а найтемніше там, де товар її торкається. */
function shadeBelow({ alpha, left, top, width: w, height: h }: Placed, W: number, H: number) {
  const base = top + h;
  let [from, to] = [w, 0];
  for (let y = Math.floor(h * 0.95); y < h; y++) {
    for (let x = 0; x < w; x++) {
      if ((alpha[y * w + x] ?? 0) <= 128) continue;
      from = Math.min(from, x);
      to = Math.max(to, x);
    }
  }
  const foot = { x: left + (from + to) / 2, width: Math.max(1, to - from) };
  const shades = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const t = clamp((y - (base - 0.16 * h)) / (0.05 * H));
    const ground = 1 - 0.15 * t * t * (3 - 2 * t);
    const dy = (y - base) / Math.max(18, foot.width * 0.13);
    for (let x = 0; x < W; x++) {
      const dx = (x - foot.x) / (foot.width * 0.6);
      shades[y * W + x] = ground * (1 - 0.5 * Math.exp(-1.8 * (dx * dx + dy * dy)));
    }
  }
  return shades;
}

/** Товар лежить: темніє вузька смуга довкола нього, трохи більше знизу. */
async function shadeAround(placed: Placed, W: number, H: number) {
  const { alpha, left, top, width, height } = placed;
  const drop = Math.round(H * 0.008);
  const shape = Buffer.alloc(W * H);
  for (let y = 0; y < height; y++) {
    if (top + y + drop < H) {
      alpha.copy(shape, (top + y + drop) * W + left, y * width, (y + 1) * width);
    }
  }
  const soft = await plane(shape, W, H)
    .blur(H * 0.012)
    .raw()
    .toBuffer();
  return Float32Array.from(soft, (value) => 1 - 0.45 * (value / 255));
}

/** Нічого не тримати: усе, разом із товаром, малює модель. */
export function letGo({ data, width, height }: Canvas): Canvas {
  const free = Buffer.from(data);
  for (let i = 3; i < free.length; i += 4) free[i] = 0;
  return { data: free, width, height };
}

/** Готова картинка, у якій недоторканний лише товар. Потрібна, щоб оживити її. */
export async function holdProduct(picture: Uint8Array, placed: Canvas): Promise<Canvas> {
  const { data, info } = await rgb(picture);
  const { width, height } = info;
  if (width !== placed.width || height !== placed.height) {
    throw new Error('Картинка іншого розміру, ніж полотно з товаром');
  }
  const canvas = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data.copy(canvas, i * 4, i * 3, i * 3 + 3);
    canvas[i * 4 + 3] = placed.data[i * 4 + 3] ?? 0;
  }
  return { data: canvas, width, height };
}

type Point = readonly [y: number, x: number];

/** Натягнута ліворуч від точок нитка: де вона пройде в кожному рядку. */
function threadLeftOf(points: Point[]): (y: number) => number {
  const bends: Point[] = [];
  for (const [y, x] of points) {
    for (;;) {
      const [before, last] = bends.slice(-2);
      if (!before || !last) break;
      const [y0, x0] = before;
      // Остання точка лежить праворуч від прямої між сусідніми: нитка її не торкнеться.
      if ((last[1] - x0) * (y - y0) < (x - x0) * (last[0] - y0)) break;
      bends.pop();
    }
    bends.push([y, x]);
  }
  return (y) => {
    const next = Math.max(
      1,
      bends.findIndex((bend) => bend[0] >= y),
    );
    const [y0, x0] = bends[next - 1] ?? [y, 0];
    const [y1, x1] = bends[next] ?? [y0, x0];
    return y1 === y0 ? x0 : x0 + ((x1 - x0) * (y - y0)) / (y1 - y0);
  };
}

/** Рівень прозорості просвіту. Графи читають його так: це не товар, але й тут нічого не рухати. */
const GAP = 64;

/**
 * Позначає просвіти в товарі: між стійками, у ручці, за петлею. Якщо пустити рух і туди, модель
 * домальовує товару зайві деталі.
 */
export function markGaps({ data, width, height }: Canvas): Canvas {
  const alpha = (x: number, y: number) => (y * width + x) * 4 + 3;
  const left: Point[] = [];
  const right: Point[] = [];
  for (let y = 0; y < height; y++) {
    const solid: number[] = [];
    for (let x = 0; x < width; x++) if ((data[alpha(x, y)] ?? 0) >= 128) solid.push(x);
    const [first, last] = [solid[0], solid.at(-1)];
    if (first === undefined || last === undefined) continue;
    left.push([y, first]);
    right.push([y, -last]);
  }
  const marked = Buffer.from(data);
  const [from, to] = [threadLeftOf(left), threadLeftOf(right)];
  for (let y = left[0]?.[0] ?? height; y <= (left.at(-1)?.[0] ?? -1); y++) {
    for (let x = Math.ceil(from(y)); x <= -to(y); x++) {
      marked[alpha(x, y)] = Math.max(GAP, marked[alpha(x, y)] ?? 0);
    }
  }
  return { data: marked, width, height };
}

/** Картинка 4:5 посередині кадру 9:16: згори й знизу сірі смуги, які домалює модель. */
export async function stretchTall(picture: Uint8Array): Promise<Canvas> {
  const { width, height } = FORMATS['9x16'];
  const { data } = await rgb(picture);
  const { top, middle, feather } = TALL;
  const canvas = Buffer.alloc(width * height * 4, 128);
  for (let y = 0; y < height; y++) {
    const row = y - top;
    const inside = row >= 0 && row < middle;
    const edge = inside ? Math.min(row, middle - row) : 0;
    const paint = edge < feather ? ((feather - edge) / feather) ** 2 : 0;
    const kept = inside ? Math.round((1 - paint) * 255) : 0;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (inside) data.copy(canvas, i, (row * width + x) * 3, (row * width + x) * 3 + 3);
      canvas[i + 3] = kept;
    }
  }
  return { data: canvas, width, height };
}

/** Чи лишилися незмінними непрозорі пікселі полотна. Два рівні різниці дає саме округлення. */
export async function isUntouched(canvas: Canvas, result: Uint8Array): Promise<boolean> {
  const { data, info } = await rgb(result);
  if (info.width !== canvas.width || info.height !== canvas.height) return false;
  let kept = 0;
  let changed = 0;
  for (let i = 0; i < canvas.width * canvas.height; i++) {
    if (canvas.data[i * 4 + 3] !== 255) continue;
    kept += 1;
    for (let c = 0; c < 3; c++) {
      if (Math.abs((canvas.data[i * 4 + c] ?? 0) - (data[i * 3 + c] ?? 0)) <= 2) continue;
      changed += 1;
      break;
    }
  }
  return changed <= kept / 1000;
}

const average = (data: Buffer, width: number, from: number, to: number, channel: number) =>
  Array.from({ length: width }, (_, x) => {
    let sum = 0;
    for (let y = from; y < to; y++) sum += data[(y * width + x) * 3 + channel] ?? 0;
    return sum / (to - from);
  });

function smooth(values: number[], radius: number): number[] {
  const sums = [0];
  for (const value of values) sums.push((sums.at(-1) ?? 0) + value);
  return values.map((_, x) => {
    const low = Math.max(0, x - radius);
    const high = Math.min(values.length, x + radius + 1);
    return ((sums[high] ?? 0) - (sums[low] ?? 0)) / (high - low);
  });
}

/**
 * Домальоване модель інколи робить трохи іншого відтінку, і видно межу. Знімаємо лише загальну
 * різницю кольору, плавно до краю кадру: деталі лишаються такими, як їх намальовано.
 */
export async function evenSeams(tall: Uint8Array, picture: Uint8Array): Promise<Buffer> {
  const [{ data: drawn, info }, { data: middle }] = await Promise.all([rgb(tall), rgb(picture)]);
  const { width: W, height: H } = info;
  const { top, middle: rows, feather } = TALL;
  const out = Buffer.from(drawn);
  for (const upper of [true, false]) {
    const seam = upper ? top : top + rows;
    for (let c = 0; c < 3; c++) {
      const wanted = upper ? average(middle, W, 0, 8, c) : average(middle, W, rows - 8, rows, c);
      const actual = upper
        ? average(drawn, W, seam - 8, seam, c)
        : average(drawn, W, seam, seam + 8, c);
      const shift = smooth(
        wanted.map((value, x) => value - (actual[x] ?? 0)),
        220,
      );
      const put = (y: number, weight: number) => {
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 3 + c;
          out[i] = clamp(Math.round((drawn[i] ?? 0) + (shift[x] ?? 0) * weight), 0, 255);
        }
      };
      if (upper) for (let y = 0; y < seam; y++) put(y, (y + 1) / seam);
      else for (let y = seam; y < H; y++) put(y, (H - y) / (H - seam));
      for (let d = 0; d < feather; d++) {
        put(upper ? seam + d : seam - 1 - d, ((feather - d) / feather) ** 2);
      }
    }
  }
  return sharp(out, { raw: { width: W, height: H, channels: 3 } })
    .png()
    .toBuffer();
}
