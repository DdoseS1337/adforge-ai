import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import { MAIN_PHOTO, type Motion, type ScriptShot, THEMES, type Theme } from '@/domain/script';
import { drawStill, type FilmSource, isSketch, makeFilm } from '@/server/film/make';
import { storeCover, storeUpload } from '@/server/media';
import { ffmpeg, framesOf, inFolder } from '@/server/video';
import { makeClip, productPhoto } from './fake-comfy';
import { PITCH, withVoice } from './fake-voice';
import { COMFY, PHONE, sampleScript } from './sample-script';

/** Файли тут справжні, а простору в базі немає: малюванню вистачає його номера. */
const workspaceId = randomUUID();
const photos = new Map<string, string>();
let take: { kind: 'take'; mime: string; sha256: string };

beforeAll(async () => {
  for (const [index, label] of [MAIN_PHOTO, 'Кришка', 'Дно'].entries()) {
    const file = await storeUpload(workspaceId, await productPhoto({ hue: index * 90 }));
    photos.set(label, file.sha256);
  }
  const plain = sharp({ create: { width: 720, height: 1280, channels: 3, background: '#7d9a86' } });
  const picture = await plain.png().toBuffer();
  const file = await storeUpload(workspaceId, await makeClip(picture, { frames: 16 }));
  await storeCover(workspaceId, file.sha256, picture);
  take = { kind: 'take', mime: file.mime, sha256: file.sha256 };
});

const shotOf = (make: ScriptShot['make'], changes: Partial<ScriptShot> = {}): ScriptShot => ({
  ...(sampleScript().shots[0] as ScriptShot),
  ...{ text: ['450 мл'], make },
  ...changes,
});
const code = (motion: Motion, labels: string[]) => ({
  way: 'code' as const,
  motion,
  photos: labels,
});

const sourceOf = (
  shots: ScriptShot[],
  { theme = 'clean', files = [], rules = 'none' }: Partial<FilmSource> & { theme?: Theme } = {},
): FilmSource => ({
  ...{ workspaceId, photos, rules },
  script: sampleScript({ theme, shots }),
  files: shots.map((_, index) => files[index] ?? null),
});

/** Наскільки картинка строката: рівне поле дає майже нуль. */
const varied = async (image: Buffer) => {
  const { channels } = await sharp(image).stats();
  return Math.max(...channels.map(({ stdev }) => stdev));
};

describe('кадр сценарію', () => {
  it.each<[Motion, string[]]>([
    ['drop', [MAIN_PHOTO]],
    ['zoom', [MAIN_PHOTO]],
    ['scan', [MAIN_PHOTO, 'Кришка', 'Дно']],
    ['guess', [MAIN_PHOTO]],
    ['swap', [MAIN_PHOTO, 'Кришка']],
    ['burst', [MAIN_PHOTO, 'Кришка', 'Дно']],
    ['price', [MAIN_PHOTO]],
  ])('рух %s малюється', async (motion, labels) => {
    const still = await drawStill(sourceOf([shotOf(code(motion, labels))]), 0, 200);
    expect(await sharp(still).metadata()).toMatchObject({ format: 'webp', width: 200 });
    expect(await varied(still)).toBeGreaterThan(20);
  });

  it('у кожній темі інший', async () => {
    const themes = Object.keys(THEMES) as Theme[];
    const stills = await Promise.all(
      themes.map((theme) =>
        drawStill(sourceOf([shotOf(code('drop', [MAIN_PHOTO]))], { theme }), 0, 200),
      ),
    );
    expect(new Set(stills.map((still) => still.toString('base64'))).size).toBe(themes.length);
  });

  it('без файла стоїть ескізом, а з відео показує саме його', async () => {
    const shot = shotOf(PHONE, { text: [] });
    expect(isSketch(shot, null)).toBe(true);
    expect(isSketch(shot, take)).toBe(false);
    expect(isSketch(shotOf(COMFY), null)).toBe(true);
    const footage = await drawStill(sourceOf([shot], { files: [take] }), 0, 200);
    expect(await varied(footage)).toBeLessThan(5);
    expect(await varied(await drawStill(sourceOf([shot]), 0, 200))).toBeGreaterThan(20);
  });

  it('останній несе попередження категорії', async () => {
    const shots = [shotOf(code('price', [MAIN_PHOTO]), { text: ['1 290 грн'] })];
    const [plain, medical] = await Promise.all(
      (['none', 'medical'] as const).map((rules) => drawStill(sourceOf(shots, { rules }), 0, 200)),
    );
    expect(plain?.equals(medical as Buffer)).toBe(false);
  });

  it('не малюється, якщо фото з таким підписом немає', async () => {
    await expect(drawStill(sourceOf([shotOf(code('zoom', ['Ручка']))]), 0)).rejects.toThrow(
      'Фото «Ручка» немає',
    );
  });
});

/** Скільки в уривку звуку тієї висоти, якою говорить диктор: від 0 до 1. */
function heard(waves: Int16Array, from: number, to: number, pitch: number) {
  let [sin, cos, count] = [0, 0, 0];
  for (let i = Math.round(from * 48_000); i < to * 48_000; i++) {
    const wave = (waves[i * 2] ?? 0) / 32_768;
    sin += wave * Math.sin((2 * Math.PI * pitch * i) / 48_000);
    cos += wave * Math.cos((2 * Math.PI * pitch * i) / 48_000);
    count += 1;
  }
  return (2 * Math.hypot(sin, cos)) / count;
}
const soundOf = (video: Buffer) =>
  inFolder(async (folder) => {
    const file = path.join(folder, 'film.mp4');
    await writeFile(file, video);
    const sound = await ffmpeg(['-i', file, '-vn', '-f', 's16le', '-ac', '2', 'pipe:1']);
    return new Int16Array(sound.buffer, sound.byteOffset, sound.length / 2);
  });

describe('ролик', () => {
  it('складається з кадрів застосунку, відео й ескізів, має звук і точну тривалість', async () => {
    const shots = [
      shotOf(code('drop', [MAIN_PHOTO]), { seconds: 1 }),
      shotOf(PHONE, { seconds: 1.5, text: [] }),
      shotOf(PHONE, { seconds: 1 }),
    ];
    const { video, cover, sketches } = await makeFilm(sourceOf(shots, { files: [null, take] }));
    expect(sketches).toEqual([2]);
    expect(await sharp(cover).metadata()).toMatchObject({ width: 1080, height: 1920 });
    // Повні кадри стоять щосекунди: нульова, перша, друга й третя.
    const frames = await framesOf(video, '9x16');
    expect(frames).toHaveLength(4);
    const looks = await Promise.all(
      frames.map(({ data, width, height }) =>
        sharp(data, { raw: { width, height, channels: 3 } })
          .png()
          .toBuffer()
          .then(varied),
      ),
    );
    // Відео коротше за кадр, тож на другій секунді стоїть його останній кадр.
    expect(looks.map((look) => look > 20)).toEqual([true, false, false, true]);
    const waves = await soundOf(video);
    expect(waves.length / 2 / 48_000).toBeCloseTo(3.5, 1);
    const loudest = waves.reduce((top, wave) => Math.max(top, Math.abs(wave)), 0);
    expect(loudest).toBeGreaterThan(3000);
    // Запас до межі, 1 дБ: інакше після стиснення у стрічці звук хрипів би.
    expect(loudest).toBeLessThan(32_768 * 0.89);
  });

  it('озвучує репліки разом із їхніми кадрами, а музика під ними тихішає', async () => {
    const source = sourceOf([
      shotOf(code('drop', [MAIN_PHOTO]), { seconds: 2, voice: '' }),
      shotOf(code('zoom', [MAIN_PHOTO]), { seconds: 2, voice: 'Кришка на клямці.' }),
    ]);
    const silent = await makeFilm(source);
    expect(silent.voice).toBeNull();
    const { video, voice } = await withVoice(() => makeFilm(source), { seconds: 1 });
    expect(voice).toBe('oksana');
    const [before, after] = await Promise.all([silent.video, video].map(soundOf));
    if (!before || !after) throw new Error('Звуку немає');
    expect(after.length).toBe(before.length);
    // Кадр починається на другій секунді, а репліка трохи згодом і триває секунду.
    expect(heard(after, 2.3, 3, PITCH)).toBeGreaterThan(0.1);
    for (const [from, to] of [
      [0, 1.9],
      [3.3, 3.9],
    ] as const) {
      expect(heard(after, from, to, PITCH)).toBeLessThan(0.01);
    }
    /** Голосність усього, крім диктора: його висоту в музиці майже не чути. */
    const bass = (waves: Int16Array, from: number, to: number) => {
      let [sum, count, low] = [0, 0, 0];
      for (let i = Math.round(from * 48_000); i < to * 48_000; i++) {
        low += ((waves[i * 2] ?? 0) / 32_768 - low) * 0.02;
        sum += low ** 2;
        count += 1;
      }
      return Math.sqrt(sum / count);
    };
    expect(bass(after, 2.3, 3) / bass(before, 2.3, 3)).toBeLessThan(0.5);
    expect(bass(after, 0.3, 1.9) / bass(before, 0.3, 1.9)).toBeCloseTo(1, 1);
  });

  it('спиняється одразу, як попросили', async () => {
    const stop = new AbortController();
    const film = makeFilm(sourceOf([shotOf(code('drop', [MAIN_PHOTO]))]), stop.signal);
    setTimeout(() => stop.abort(new Error('Досить')), 300);
    await expect(film).rejects.toThrow('Досить');
  });
});
