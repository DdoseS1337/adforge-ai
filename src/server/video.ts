import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { FORMATS, type Format } from '@/domain/studio';
import { type Backdrop, type Canvas, toPng } from './canvas';
import { env } from './env';
import { UserError } from './errors';

/**
 * Доробляє ролики програмою FFmpeg: модель малює їх меншими за рекламу й лише 16 кадрів на
 * секунду, а текст накладаємо самі.
 */

const FPS = 30;

/** Ролик не зіпсований, просто доробити його тут нема чим. */
export class NoFfmpeg extends UserError {
  constructor() {
    super(
      'Ролики доробляє FFmpeg, а його тут немає. Онови Node до 22.18 або новішого й виконай npm install.',
    );
  }
}

/** FFmpeg приносить npm: окремий пакет на кожну систему. Свій можна вказати у FFMPEG_PATH. */
function program(): string {
  if (env.ffmpeg) return env.ffmpeg;
  const { platform, arch } = process;
  const packages = path.join(process.cwd(), 'node_modules/@seydx');
  const file = platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  const installed = ['', '-musl']
    .map((libc) => path.join(packages, `node-av-ffmpeg-${platform}-${arch}${libc}`, file))
    .find((candidate) => existsSync(candidate));
  return installed ?? 'ffmpeg';
}

const execute = promisify(execFile);

export async function ffmpeg(args: string[]): Promise<Buffer> {
  try {
    const { stdout } = await execute(
      program(),
      ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', ...args],
      {
        encoding: 'buffer',
        windowsHide: true,
        timeout: 120_000,
        killSignal: 'SIGKILL',
        maxBuffer: 256 * 1024 * 1024,
      },
    );
    return stdout;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new NoFfmpeg();
    throw error;
  }
}

/** Кидає NoFfmpeg, якщо програми немає. */
export async function requireFfmpeg() {
  await ffmpeg(['-version']);
}

/** MP4 потоком не прочитати й не записати: перелік його кадрів лежить окремо від них самих. */
export async function inFolder<T>(work: (folder: string) => Promise<T>): Promise<T> {
  const folder = await mkdtemp(path.join(tmpdir(), 'adforge-'));
  try {
    return await work(folder);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

/** Файл прийшов ззовні: читаємо його лише як MP4 і не даємо відкривати нічого, крім нього. */
const READ_MP4 = ['-protocol_whitelist', 'file', '-f', 'mp4'];

const BT709 = ['-colorspace', '-color_primaries', '-color_trc'].flatMap((name) => [name, 'bt709']);
const WRITE_MP4 = [
  ...['-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p'],
  // Повний кадр щосекунди: ролик швидко гортається, а кадри з нього легко дістати.
  ...['-g', String(FPS), '-keyint_min', String(FPS), '-sc_threshold', '0'],
  ...[...BT709, '-color_range', 'tv'],
  ...['-an', '-map_metadata', '-1', '-movflags', '+faststart'],
];

type Clip = { video: Buffer; seconds: number };

/** Проганяє ролик через фільтри й кладе на кожен кадр прозорий шар, якщо його дали. */
async function render(video: Uint8Array, filters: string[], layer: Canvas | null): Promise<Clip> {
  return inFolder(async (folder) => {
    const from = path.join(folder, 'clip.mp4');
    const over = path.join(folder, 'layer.png');
    const to = path.join(folder, 'ready.mp4');
    await writeFile(from, video);
    if (layer) await writeFile(over, await toPng(layer));
    // Змішуємо в RGB: колір у ролику зберігається вдвічі рідше за яскравість, і краї забруднились би.
    const last = ['scale=out_color_matrix=bt709:out_range=tv', 'format=yuv420p'].join();
    const graph = layer
      ? `[0:v]${[...filters, 'format=gbrp'].join()}[clip];[clip][1:v]overlay=format=gbrp,${last}`
      : `[0:v]${[...filters, last].join()}`;
    const report = await ffmpeg([
      ...[...READ_MP4, '-i', from],
      ...(layer ? ['-i', over] : []),
      ...['-filter_complex', graph, ...WRITE_MP4, '-progress', 'pipe:1', to],
    ]);
    const frames = [...report.toString().matchAll(/^frame=(\d+)/gm)].at(-1)?.[1];
    return { video: await readFile(to), seconds: Number(frames ?? 0) / FPS };
  });
}

/**
 * Доводить ролик моделі до розміру реклами й 30 кадрів на секунду: проміжні кадри змішує із
 * сусідніх. Товар, який у кадрі не рухається, кладе зверху з прийнятої картинки: вона чіткіша.
 */
export function finishClip(video: Uint8Array, format: Format, product: Canvas | null) {
  const { width, height } = FORMATS[format];
  return render(
    video,
    [
      `framerate=fps=${FPS}:scene=100`,
      `scale=${width}:${height}:flags=lanczos`,
      // Модель малює 4:5 як 720 × 896, тобто трохи не 4:5. Без цього плеєр повернув би ті пропорції.
      'setsar=1',
    ],
    product,
  );
}

/** Кладе на весь ролик шар із текстом. */
export const layOver = (video: Uint8Array, layer: Canvas) => render(video, [], layer);

/** Повні кадри готового ролика, по одному на секунду: на них видно, чи читається текст. */
export function framesOf(video: Uint8Array, format: Format): Promise<Backdrop[]> {
  const { width, height } = FORMATS[format];
  return inFolder(async (folder) => {
    const from = path.join(folder, 'clip.mp4');
    await writeFile(from, video);
    const pixels = await ffmpeg([
      ...['-skip_frame', 'nokey', ...READ_MP4, '-i', from],
      // Без точного округлення кадр вийшов би трохи темнішим, ніж у плеєрі.
      ...['-fps_mode', 'passthrough', '-sws_flags', 'accurate_rnd+full_chroma_int'],
      ...['-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'],
    ]);
    const size = width * height * 3;
    const count = Math.floor(pixels.length / size);
    if (count === 0) throw new Error('У ролику немає кадрів');
    return Array.from({ length: count }, (_, index) => ({
      data: pixels.subarray(index * size, (index + 1) * size),
      width,
      height,
    }));
  });
}
