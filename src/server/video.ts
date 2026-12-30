import { execFile, spawn } from 'node:child_process';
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

export const FPS = 30;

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
const QUIET = ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y'];

export async function ffmpeg(args: string[]): Promise<Buffer> {
  try {
    const { stdout } = await execute(program(), [...QUIET, ...args], {
      encoding: 'buffer',
      windowsHide: true,
      timeout: 120_000,
      killSignal: 'SIGKILL',
      maxBuffer: 256 * 1024 * 1024,
    });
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
    await rm(folder, { recursive: true, force: true, maxRetries: 5 });
  }
}

/** Файл прийшов ззовні: читаємо його лише як MP4 і не даємо відкривати нічого, крім нього. */
const READ_FILE = ['-protocol_whitelist', 'file', '-f'];
const READ_MP4 = [...READ_FILE, 'mp4'];

const BT709 = ['-colorspace', '-color_primaries', '-color_trc'].flatMap((name) => [name, 'bt709']);
const WRITE_MP4 = [
  ...['-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p'],
  // Повний кадр щосекунди: ролик швидко гортається, а кадри з нього легко дістати.
  ...['-g', String(FPS), '-keyint_min', String(FPS), '-sc_threshold', '0'],
  ...[...BT709, '-color_range', 'tv'],
  ...['-map_metadata', '-1', '-map_chapters', '-1', '-movflags', '+faststart'],
];
/**
 * Після стиснення сплески вищі, найбільше на самому початку. З цим запасом звук не хрипить і тоді,
 * коли стрічка стисне його ще раз.
 */
const HEADROOM = 'alimiter=limit=0.84:level=0,afade=t=in:d=0.02';
const WRITE_SOUND = ['-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2'];
const TO_YUV = ['scale=out_color_matrix=bt709:out_range=tv', 'format=yuv420p'].join();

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
    const graph = layer
      ? `[0:v]${[...filters, 'format=gbrp'].join()}[clip];[clip][1:v]overlay=format=gbrp,${TO_YUV}`
      : `[0:v]${[...filters, TO_YUV].join()}`;
    const report = await ffmpeg([
      ...[...READ_MP4, '-i', from],
      ...(layer ? ['-i', over] : []),
      ...['-filter_complex', graph, '-an', ...WRITE_MP4, '-progress', 'pipe:1', to],
    ]);
    return { video: await readFile(to), seconds: secondsIn(report) };
  });
}

const secondsIn = (report: Buffer) =>
  Number([...report.toString().matchAll(/^frame=(\d+)/gm)].at(-1)?.[1] ?? 0) / FPS;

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

/** Що програма бачить у файлі. Без вихідного файла вона завжди завершується помилкою. */
async function describe(input: string[]): Promise<string> {
  const { stderr } = await execute(program(), ['-hide_banner', '-nostdin', ...input], {
    windowsHide: true,
    timeout: 30_000,
  }).catch((error: { stderr?: string }) => ({ stderr: error.stderr ?? '' }));
  return stderr;
}

export const hasSound = async (file: string) =>
  /Stream #.*: Audio:/.test(await describe([...READ_MP4, '-i', file]));

/** Довше за найдовший кадр сценарію не буває: решту запису відкидаємо. */
const TAKE_SECONDS = 15;

/** Телефони пишуть у HDR. На звичайному екрані такий запис без перетворення сірий і бляклий. */
const FROM_HDR = [
  'zscale=transfer=linear:npl=100',
  'format=gbrpf32le',
  'zscale=primaries=bt709',
  'tonemap=tonemap=hable:desat=0',
  'zscale=transfer=bt709:matrix=bt709:range=tv',
  'format=yuv420p',
];

/**
 * Доводить відео з телефона до вигляду кадру: 9:16 без полів, 30 кадрів на секунду, звичайні
 * кольори. Місце зйомки й модель телефона, записані у файлі, зникають.
 */
export function finishTake(video: Uint8Array, mime: string): Promise<Clip> {
  const { width, height } = FORMATS['9x16'];
  return inFolder(async (folder) => {
    const from = path.join(folder, 'take');
    const to = path.join(folder, 'ready.mp4');
    await writeFile(from, video);
    const input = [...READ_FILE, mime === 'video/webm' ? 'matroska' : 'mp4', '-i', from];
    const about = await describe(input);
    const filters = [
      ...(/arib-std-b67|smpte2084/.test(about) ? FROM_HDR : []),
      `fps=${FPS}`,
      `scale=${width}:${height}:force_original_aspect_ratio=increase:flags=lanczos`,
      `crop=${width}:${height}`,
      'setsar=1',
      TO_YUV,
    ];
    const report = await ffmpeg([
      ...['-t', String(TAKE_SECONDS), ...input],
      ...['-map', '0:v:0', '-map', '0:a:0?', '-vf', filters.join()],
      ...[...WRITE_MP4, ...WRITE_SOUND, '-progress', 'pipe:1', to],
    ]);
    return { video: await readFile(to), seconds: secondsIn(report) };
  });
}

/** Запускає програму, з якою обмінюємося кадрами на ходу: увесь ролик у памʼять не вмістився б. */
function open(args: string[], signal?: AbortSignal) {
  // Без цієї позначки збірка тягнула б за програмою, шлях якої відомий лише в роботі, увесь проєкт.
  const child = spawn(/* turbopackIgnore: true */ program(), [...QUIET, ...args], {
    windowsHide: true,
    stdio: 'pipe',
  });
  let errors = '';
  child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
    errors += chunk;
  });
  // Про закритий вхід розкаже сама програма, коли завершиться.
  child.stdin.on('error', () => {});
  const kill = () => child.kill('SIGKILL');
  signal?.addEventListener('abort', kill, { once: true });
  const closed = new Promise<void>((resolve, reject) => {
    child.on('error', (error: NodeJS.ErrnoException) =>
      reject(error.code === 'ENOENT' ? new NoFfmpeg() : error),
    );
    child.on('close', (code) => {
      signal?.removeEventListener('abort', kill);
      if (signal?.aborted) reject(signal.reason);
      else if (code === 0) resolve();
      else reject(new Error(`FFmpeg спинився: ${errors.trim().slice(0, 600)}`));
    });
  });
  // Помилку прочитає той, хто чекає на кінець. До того часу вона не має зупинити застосунок.
  const ended = closed.catch(() => {});
  /** Спиняє й чекає, доки програма справді завершиться: доти Windows не віддає її файлів. */
  const stop = async () => {
    kill();
    await ended;
  };
  return { child, stop, closed };
}

/**
 * Кадри готового файла по одному, у порядку показу. Памʼять під кадр спільна: до наступного кадру
 * попередній треба встигнути намалювати.
 */
export async function* readFrames(
  file: string,
  format: Format,
  signal?: AbortSignal,
): AsyncGenerator<Buffer, void> {
  const { width, height } = FORMATS[format];
  const { child, stop, closed } = open(
    [
      ...[...READ_MP4, '-i', file, '-an', '-vf', `scale=${width}:${height}`],
      ...['-sws_flags', 'accurate_rnd+full_chroma_int'],
      ...['-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1'],
    ],
    signal,
  );
  const frame = Buffer.allocUnsafe(width * height * 4);
  let filled = 0;
  try {
    for await (const chunk of child.stdout as AsyncIterable<Buffer>) {
      let read = 0;
      while (read < chunk.length) {
        const copied = chunk.copy(frame, filled, read);
        read += copied;
        filled += copied;
        if (filled < frame.length) continue;
        filled = 0;
        yield frame;
      }
    }
    await closed;
  } finally {
    await stop();
  }
}

/** Відео, звук якого чути в ролику, і мить, коли воно починається. */
export type Footage = { file: string; at: number; seconds: number };
/** Репліка диктора: де запис, коли він звучить, наскільки швидше й гучніше. */
export type Line = { file: string; at: number; tempo: number; gain: number };

export type FilmSound = {
  music: Uint8Array;
  /** Скільки триває музика, а з нею й ролик. */
  seconds: number;
  footage: Footage[];
  lines: Line[];
};

/** Зводить музику, звук відео й голос. Під словами диктора все інше тихішає саме. */
function mixing({ seconds: total, footage, lines }: FilmSound): string[] {
  const placed = (at: number) => `aresample=48000,adelay=${Math.round(at * 1000)}:all=1`;
  const together = (names: string[]) =>
    `${names.map((name) => `[${name}]`).join('')}amix=inputs=${names.length}:normalize=0`;
  // Перші два входи це кадри й музика.
  const clips = footage.map(
    ({ at, seconds }, index) =>
      `[${index + 2}:a]atrim=0:${seconds},asetpts=PTS-STARTPTS,${placed(at)}[clip${index}]`,
  );
  const bed = `${together(['1:a', ...clips.map((_, index) => `clip${index}`)])}:duration=first`;
  if (lines.length === 0) return [...clips, `${bed},${HEADROOM}[sound]`];
  const words = lines.map(
    ({ at, tempo, gain }, index) =>
      `[${index + 2 + footage.length}:a]atempo=${tempo.toFixed(3)},volume=${gain.toFixed(3)},pan=stereo|c0=c0|c1=c0,${placed(at)}[line${index}]`,
  );
  return [
    ...[...clips, `${bed},apad[bed]`, ...words],
    `${together(words.map((_, index) => `line${index}`))},apad,asplit[said][key]`,
    '[bed][key]sidechaincompress=threshold=0.02:ratio=3:attack=15:release=300[under]',
    `${together(['under', 'said'])},atrim=0:${total},${HEADROOM}[sound]`,
  ];
}

/** Складає ролик із кадрів, які малюються на ходу, і звуку. */
export function writeFilm(
  frames: AsyncIterable<Uint8Array>,
  format: Format,
  sound: FilmSound,
  signal?: AbortSignal,
): Promise<Buffer> {
  const { width, height } = FORMATS[format];
  const { music, footage, lines } = sound;
  return inFolder(async (folder) => {
    const under = path.join(folder, 'music.wav');
    const to = path.join(folder, 'film.mp4');
    await writeFile(under, music);
    const { child, stop, closed } = open(
      [
        ...['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${width}x${height}`],
        ...['-r', String(FPS), '-i', 'pipe:0', '-i', under],
        ...footage.flatMap(({ file }) => [...READ_MP4, '-i', file]),
        ...lines.flatMap(({ file }) => [...READ_FILE, 'wav', '-i', file]),
        ...['-filter_complex', [`[0:v]${TO_YUV}[picture]`, ...mixing(sound)].join(';')],
        ...['-map', '[picture]', '-map', '[sound]', ...WRITE_MP4, ...WRITE_SOUND, to],
      ],
      signal,
    );
    try {
      for await (const frame of frames) {
        const failure = await new Promise((settle) => child.stdin.write(frame, settle));
        if (failure) break;
      }
      child.stdin.end();
      await closed;
    } finally {
      await stop();
    }
    return readFile(to);
  });
}
