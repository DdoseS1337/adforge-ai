import { randomUUID } from 'node:crypto';
import { beforeEach, expect, vi } from 'vitest';
import type { Script } from '@/domain/script';
import { isSketch, makeFilm } from '@/server/film/make';
import { launchScript, readBrief, saveScript } from '@/server/scripts';
import { updateProduct } from '@/server/studio';
import { studioIdle } from '@/server/studio-run';
import { fakeVideo, makeClip, productPhoto } from './fake-comfy';
import { PRODUCT } from './sample-script';
import { comfy, rowsOf, studio } from './studio-kit';

/**
 * Справжній ролик збирається пів хвилини, і його перевіряє film.test.ts, а тут досить файла. Тому
 * кожен файл, який цим користується, сам підміняє makeFilm із server/film/make.
 */
let built = 0;
export const film: typeof makeFilm = async ({ script, files }) => {
  built += 1;
  const different = Buffer.from(`\0\0\0\x10free${String(built).padStart(8, '0')}`, 'latin1');
  return {
    video: Buffer.concat([fakeVideo(), different]),
    cover: await productPhoto(),
    sketches: script.shots.flatMap((shot, index) =>
      isSketch(shot, files[index] ?? null) ? [index] : [],
    ),
    voice: null,
  };
};
/** Збирає, доки не попросять спинитися. */
export const endless: typeof makeFilm = (_source, signal) =>
  new Promise((_resolve, reject) => {
    signal?.addEventListener('abort', () => reject(signal.reason));
  });

export function withFilms() {
  beforeEach(() => {
    vi.mocked(makeFilm).mockReset().mockImplementation(film);
    // Сервера немає, доки тест не попросить інакше.
    process.env.COMFY_BASE_URL = '';
  });
}

export const withServer = () => {
  process.env.COMFY_BASE_URL = comfy.url;
};

/** Простір із товаром, який має ціну й опис, і збереженими сценаріями. */
export async function scripted(...written: Script[]) {
  const made = await studio();
  const { id, productId } = made;
  await updateProduct(id, productId, { price: PRODUCT.price, about: PRODUCT.about });
  // Останній збережений стоїть першим.
  for (const script of written.toReversed()) {
    expect(await saveScript(id, productId, script, { author: 'claude' })).toEqual([]);
  }
  const read = async () => (await readBrief(id, productId)).scripts;
  const [script] = await read();
  if (!script) throw new Error('Сценарію немає');
  /** Запускає перший сценарій і чекає, доки все зробиться. */
  const launch = async (batch = randomUUID()) => {
    await launchScript(id, script.id, batch);
    await studioIdle(id);
    const [now] = await read();
    if (!now?.film) throw new Error('Ролика немає');
    return { ...now, film: now.film };
  };
  return { ...made, scriptId: script.id, read, launch };
}

export const filmsOf = async (workspaceId: string) =>
  (await rowsOf(workspaceId)).filter(({ kind }) => kind === 'film');

/** Відео з телефона на півтори секунди. */
export const footage = async (background = '#c8d2c4') =>
  makeClip(await productPhoto({ background }), { width: 360, height: 640, frames: 24 });
