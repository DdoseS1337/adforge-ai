import { readFile } from 'node:fs/promises';
import { createCanvas, ImageData } from '@napi-rs/canvas';
import sharp from 'sharp';
import { type CategoryRules, rulesOf } from '@/domain/rules';
import {
  MAIN_PHOTO,
  type Motion,
  type Script,
  type ScriptShot,
  type Theme,
  WAYS,
} from '@/domain/script';
import { FORMATS, isVideo } from '@/domain/studio';
import { placeLines } from '@/domain/voice';
import { filePath } from '../media';
import type { Product, Shot } from '../schema';
import { type Footage, FPS, hasSound, type Line, readFrames, writeFilm } from '../video';
import { type Recording, type Speaker, speak, speakerOf } from '../voice';
import { drawFrame, type Film, type FilmShot, lengthOf } from './frame';
import { type Canvas, HEIGHT, loadFonts, PALETTES, type Photo, preparePhoto, WIDTH } from './kit';
import { soundtrack } from './sound';

/** Складає ролик за сценарієм: із фото товару, знятого телефоном і намальованого ComfyUI. */

const FORMAT = '9x16';

/** Файл, який став на місце кадру. */
export type ShotFile = Pick<Shot, 'kind' | 'mime'> & { sha256: string };

export type FilmSource = {
  workspaceId: string;
  script: Script;
  rules: Product['rules'];
  /** Фото товару за підписами. */
  photos: Map<string, string>;
  /** Файли кадрів по черзі. null: кадр малює застосунок або файла ще немає. */
  files: (ShotFile | null)[];
};

/** Підписи й файли фото товару. Основне беремо вже без тла, якщо його вирізано. */
export const photosOf = (
  { cutoutSha256, photoSha256 }: Pick<Product, 'cutoutSha256' | 'photoSha256'>,
  more: { label: string; sha256: string }[],
): Map<string, string> =>
  new Map([
    [MAIN_PHOTO, cutoutSha256 ?? photoSha256],
    ...more.map(({ label, sha256 }) => [label, sha256] as const),
  ]);

/** Готове фото важить до 15 МБ, а в кожному ролику їх до десятка: тримаємо останні. */
const KEEP = 30;
const prepared = new Map<string, Promise<Photo>>();

function photoFor(workspaceId: string, sha256: string, side: number, theme: Theme) {
  const key = [workspaceId, sha256, side, theme].join(':');
  const known = prepared.get(key);
  if (known) {
    // Пересуваємо в кінець черги: щойно потрібне зникне останнім.
    prepared.delete(key);
    prepared.set(key, known);
    return known;
  }
  const photo = readFile(filePath(workspaceId, sha256, 'original')).then((file) =>
    preparePhoto(file, side, PALETTES[theme]),
  );
  photo.catch(() => prepared.delete(key));
  prepared.set(key, photo);
  for (const old of prepared.keys()) {
    if (prepared.size <= KEEP) break;
    prepared.delete(old);
  }
  return photo;
}

/** Скільки пікселів займає довша сторона речі в кожному русі: більших не готуємо. */
const SIDES: Record<Motion, [first: number, rest: number]> = {
  drop: [960, 960],
  zoom: [1500, 1500],
  scan: [900, 420],
  guess: [900, 900],
  swap: [960, 960],
  burst: [560, 260],
  price: [520, 520],
};
const STICKER = 340;

/** Для чого готуємо кадри: ролик чи маленька картинка на сторінці. */
type Purpose = 'film' | 'still';

/** Доки кадру немає, на його місці стоїть ескіз. */
export const isSketch = ({ make }: ScriptShot, file: ShotFile | null) =>
  !file && make.way !== 'code';

/** Річ, яку показує ескіз. */
const mainIn = ({ make }: ScriptShot) =>
  (make.way === 'comfy' ? make.thing?.photo : null) ?? MAIN_PHOTO;

/** Підписи фото, які буде видно в кадрі. */
export function photosIn(shot: ScriptShot, file: ShotFile | null): string[] {
  const { make } = shot;
  if (file) return make.way === 'comfy' ? make.photos : [];
  return make.way === 'code' ? make.photos : [mainIn(shot)];
}

async function shotOf(
  { workspaceId, script, rules, photos, files }: FilmSource,
  index: number,
  purpose: Purpose,
): Promise<FilmShot> {
  const shot = script.shots[index];
  if (!shot) throw new Error(`Кадру ${index + 1} у сценарії немає`);
  const file = files[index] ?? null;
  const last = index === script.shots.length - 1;
  const load = (label: string, side: number) => {
    const sha256 = photos.get(label);
    if (!sha256) throw new Error(`Фото «${label}» немає`);
    return photoFor(
      workspaceId,
      sha256,
      purpose === 'film' ? side : Math.round(side / 2),
      script.theme,
    );
  };
  const { make } = shot;
  const content = async (): Promise<FilmShot['content']> => {
    if (file) {
      const over = make.way === 'comfy' ? make.photos : [];
      return {
        kind: 'footage',
        photos: await Promise.all(over.map((label) => load(label, STICKER))),
        drawn: make.way === 'comfy' && file.kind !== 'take',
      };
    }
    if (make.way === 'code') {
      const [first, rest] = SIDES[make.motion];
      return {
        kind: 'motion',
        motion: make.motion,
        photos: await Promise.all(make.photos.map((label, i) => load(label, i ? rest : first))),
      };
    }
    return {
      kind: 'sketch',
      photo: await load(mainIn(shot), 700),
      label: make.way === 'phone' ? 'Зняти телефоном' : `Намалює ${WAYS.comfy.label}`,
      note: purpose === 'film' ? shot.see : '',
    };
  };
  const { warning }: CategoryRules = rulesOf(rules);
  return {
    seconds: shot.seconds,
    lines: shot.text,
    textAt: shot.textAt,
    content: await content(),
    warning: last ? warning : null,
    // Ціна великими цифрами лягає лише на кадр застосунку: на відео вона закрила б саму річ.
    isPrice: make.way === 'code' && make.motion === 'price' && !file,
  };
}

/** Картинка як окремий аркуш, на весь кадр. */
async function pictureOf(bytes: Uint8Array): Promise<Canvas> {
  const { data } = await sharp(bytes)
    .resize(WIDTH, HEIGHT, { fit: 'cover' })
    .toColourspace('srgb')
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const canvas = createCanvas(WIDTH, HEIGHT);
  canvas.getContext('2d').putImageData(pixelsOf(data), 0, 0);
  return canvas;
}

const pixelsOf = (data: Uint8Array) =>
  new ImageData(new Uint8ClampedArray(data.buffer, data.byteOffset, data.length), WIDTH, HEIGHT);

/** На цю частку кадру в ньому вже все сталося: видно і відповідь, і напис. */
const SETTLED = 0.84;

/** Один кадр сценарію картинкою. */
export async function drawStill(source: FilmSource, index: number, width = WIDTH): Promise<Buffer> {
  const [shot] = await Promise.all([shotOf(source, index, 'still'), loadFonts()]);
  const file = source.files[index];
  const picture = file
    ? await pictureOf(
        await readFile(
          filePath(source.workspaceId, file.sha256, isVideo(file) ? 'thumbnail' : 'original'),
        ),
      )
    : null;
  const canvas = createCanvas(WIDTH, HEIGHT);
  const time = shot.seconds * SETTLED;
  const before = source.script.shots.slice(0, index);
  const overall = time + before.reduce((sum, { seconds }) => sum + seconds, 0);
  drawFrame(canvas.getContext('2d'), source.script.theme, shot, { time, overall, picture });
  return sharp(canvas.data(), { raw: { width: WIDTH, height: HEIGHT, channels: 4 } })
    .removeAlpha()
    .resize(width)
    .webp({ quality: 84 })
    .toBuffer();
}

/** Картинки кадру по одній: відео йде своїм темпом, а нерухома картинка повільно наближається. */
async function* picturesOf(
  workspaceId: string,
  file: ShotFile,
  frames: number,
  signal: AbortSignal | undefined,
): AsyncGenerator<Canvas, void> {
  const place = filePath(workspaceId, file.sha256, 'original');
  if (!isVideo(file)) {
    const picture = await pictureOf(await readFile(place));
    const canvas = createCanvas(WIDTH, HEIGHT);
    const pen = canvas.getContext('2d');
    for (let index = 0; index < frames; index++) {
      const zoom = 1 + 0.1 * (index / frames);
      const [width, height] = [WIDTH * zoom, HEIGHT * zoom];
      // Наближаємо від верхнього краю: так товар не заходить під напис.
      pen.drawImage(picture, (WIDTH - width) / 2, 0, width, height);
      yield canvas;
    }
    return;
  }
  const canvas = createCanvas(WIDTH, HEIGHT);
  const pen = canvas.getContext('2d');
  let shown = 0;
  for await (const frame of readFrames(place, FORMAT, signal)) {
    pen.putImageData(pixelsOf(frame), 0, 0);
    yield canvas;
    shown += 1;
    if (shown === frames) return;
  }
  if (shown === 0) throw new Error('У відео немає кадрів');
  // Відео коротше за кадр сценарію: останній його кадр лишається на екрані.
  for (; shown < frames; shown++) yield canvas;
}

/** Кадри цілого ролика по одному. Наступний малюється на тому самому аркуші. */
async function* framesFor(
  { workspaceId, files }: FilmSource,
  film: Film,
  signal: AbortSignal | undefined,
): AsyncGenerator<Uint8Array, void> {
  const canvas = createCanvas(WIDTH, HEIGHT);
  const pen = canvas.getContext('2d');
  let start = 0;
  for (const [index, shot] of film.shots.entries()) {
    const file = files[index];
    const count = Math.round(shot.seconds * FPS);
    const pictures = file ? picturesOf(workspaceId, file, count, signal) : null;
    try {
      for (let frame = 0; frame < count; frame++) {
        signal?.throwIfAborted();
        const picture = pictures ? (await pictures.next()).value : null;
        const time = frame / FPS;
        drawFrame(pen, film.theme, shot, { time, overall: start + time, picture: picture || null });
        yield canvas.data();
      }
    } finally {
      await pictures?.return();
    }
    start += shot.seconds;
  }
}

/** Відео, у яких є звук, і мить, з якої його чути. */
async function footageOf({ workspaceId, files }: FilmSource, { shots }: Film): Promise<Footage[]> {
  const heard: Footage[] = [];
  let at = 0;
  for (const [index, { seconds }] of shots.entries()) {
    const file = files[index];
    if (file && isVideo(file)) {
      const place = filePath(workspaceId, file.sha256, 'original');
      if (await hasSound(place)) heard.push({ file: place, at, seconds });
    }
    at += seconds;
  }
  return heard;
}

/** Начитує слова диктора й розкладає їх за кадрами. */
async function linesOf(
  { workspaceId, script }: FilmSource,
  speaker: Speaker,
  signal?: AbortSignal,
): Promise<Line[]> {
  const said: (Recording & { start: number })[] = [];
  let start = 0;
  for (const { voice, seconds } of script.shots) {
    if (voice) said.push({ ...(await speak(workspaceId, voice, speaker, signal)), start });
    start += seconds;
  }
  return placeLines(said, start);
}

export type MadeFilm = {
  video: Buffer;
  /** Кадр, за яким ролик упізнають. */
  cover: Buffer;
  /** Номери кадрів, замість яких стоїть ескіз. */
  sketches: number[];
  /** Чий голос звучить. null: ролик без диктора. */
  voice: string | null;
};

/** Малює й озвучує ролик. На звичайному компʼютері це довше за сам ролик, але без сервера. */
export async function makeFilm(source: FilmSource, signal?: AbortSignal): Promise<MadeFilm> {
  const { script, files } = source;
  await loadFonts();
  const shots: FilmShot[] = [];
  for (const index of script.shots.keys()) shots.push(await shotOf(source, index, 'film'));
  const film: Film = { theme: script.theme, shots };
  const speaker = speakerOf();
  const lines = speaker ? await linesOf(source, speaker, signal) : [];
  const seconds = lengthOf(film);
  const video = await writeFilm(
    framesFor(source, film, signal),
    FORMAT,
    {
      ...{ music: soundtrack(film, seconds), seconds },
      ...{ footage: await footageOf(source, film), lines },
    },
    signal,
  );
  return {
    ...{ video, voice: speaker && lines.length > 0 ? speaker.voice : null },
    cover: await drawStill(source, 0),
    sketches: script.shots.flatMap((shot, index) =>
      isSketch(shot, files[index] ?? null) ? [index] : [],
    ),
  };
}

export const FILM_SIZE = FORMATS[FORMAT];
