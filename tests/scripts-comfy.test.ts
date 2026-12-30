import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import { makeFilm } from '@/server/film/make';
import {
  addProductPhoto,
  deleteProductPhoto,
  launchScript,
  redrawFrame,
  saveScript,
  updateScript,
} from '@/server/scripts';
import { updateProduct } from '@/server/studio';
import { studioIdle } from '@/server/studio-run';
import { drawPlainly, makeClip, productPhoto } from './fake-comfy';
import { COMFY, sampleScript, withShots } from './sample-script';
import { filmsOf, scripted, withFilms, withServer } from './scripts-kit';
import { comfy, rowsOf, withComfy } from './studio-kit';

vi.mock('@/server/film/make', async (original) => ({
  ...(await original<typeof import('@/server/film/make')>()),
  makeFilm: vi.fn(),
}));

withComfy();
withFilms();

describe('кадри від ComfyUI', () => {
  const drawn = withShots({ 1: { make: COMFY } });

  it('проходять від місця до відео, і лише тоді збирається ролик', async () => {
    withServer();
    const { id, launch } = await scripted(drawn);
    const { film, frames } = await launch();
    expect(comfy.jobs.map(({ kind }) => kind)).toEqual(['scene', 'clip']);
    expect(comfy.jobs[0]?.inputs).toMatchObject({ width: 928, height: 1664 });
    expect(film).toMatchObject({ status: 'done', sketches: [], stale: false });
    expect(frames[1]).toMatchObject({ drawing: false, error: null, file: { kind: 'clip' } });
    const rows = await rowsOf(id);
    const clip = rows.find(({ kind }) => kind === 'clip');
    const [made] = await filmsOf(id);
    expect(made?.recipe.film?.files).toEqual([null, clip?.sha256, null, null, null]);

    // Намальоване вже є, тож друга збірка нічого не коштує.
    await launch();
    expect(comfy.jobs).toHaveLength(2);
  });

  it('без сервера стоять ескізами, без вирізаного товару чи його назви не починаються', async () => {
    const { id, productId, scriptId, launch } = await scripted(drawn);
    expect((await launch()).film.sketches).toEqual([1]);
    withServer();
    await updateProduct(id, productId, { phrase: '' });
    await expect(launchScript(id, scriptId, randomUUID())).rejects.toThrow('як назвати товар');
    expect(comfy.jobs).toEqual([]);
  });

  it('дістають новий рух до тієї самої картинки', async () => {
    withServer();
    const { id, scriptId, read, launch } = await scripted(drawn);
    await expect(redrawFrame(id, scriptId, 1, randomUUID(), 'clip')).rejects.toThrow('ще немає');
    await launch();
    const old = (await read())[0]?.frames[1]?.file?.id;
    const brown = await makeClip(await productPhoto({ background: '#5a4636' }));
    comfy.draw = async () => ({ bytes: brown, type: 'video/mp4' });
    await redrawFrame(id, scriptId, 1, randomUUID(), 'clip');
    await studioIdle(id);
    expect(comfy.jobs.map(({ kind }) => kind)).toEqual(['scene', 'clip', 'clip']);
    const [was, now] = comfy.jobs.slice(1);
    expect(now?.image.equals(was?.image ?? Buffer.alloc(0))).toBe(true);
    expect(now?.inputs.prompt).toBe(was?.inputs.prompt);
    expect((await read())[0]?.frames[1]?.file).toMatchObject({ kind: 'clip' });
    expect((await read())[0]?.frames[1]?.file?.id).not.toBe(old);
  });

  it('можуть показати інше фото товару, якщо воно без тла', async () => {
    withServer();
    const { id, productId, read } = await scripted(sampleScript());
    const add = async (label: string, photo: Buffer) =>
      addProductPhoto(id, productId, { label, photo });
    await add('На столі', await productPhoto({ hue: 90, background: '#c8b090' }));
    // Кришка фіолетова, а сама кружка зелена: у сцені їх не сплутати.
    const lid = await add('Кришка', await productPhoto({ hue: 130 }));
    const standing = (photo: string) =>
      withShots({ 1: { make: { ...COMFY, thing: { photo, phrase: 'round violet lid' } } } });
    const save = (photo: string) =>
      saveScript(id, productId, standing(photo), { author: 'claude' });
    expect(await save('На столі')).toEqual([
      'кадр 2: фото «На столі» з тлом, а в сцену стає лише річ без тла',
    ]);
    expect(await save('Дно')).toEqual(['кадр 2: фото «Дно» в цього товару немає']);
    expect(await save('Кришка')).toEqual([]);

    const [script] = await read();
    await launchScript(id, script?.id ?? '', randomUUID());
    await studioIdle(id);
    const [scene, clip] = comfy.jobs;
    expect(scene?.inputs.prompt).toContain('Keep the round violet lid exactly as it is');
    expect(clip?.inputs.prompt).toContain('The product stands on');
    for (const job of [scene, clip]) {
      const { width = 0, height = 0 } = await sharp(job?.image).metadata();
      const [red = 0, green = 0, blue = 0] = await sharp(job?.image)
        .extract({
          left: Math.round(width / 2),
          top: Math.round(height * 0.4),
          width: 1,
          height: 1,
        })
        .removeAlpha()
        .raw()
        .toBuffer();
      expect(blue).toBeGreaterThan(green + 40);
      expect(red).toBeGreaterThan(green);
    }
    expect((await read())[0]?.film).toMatchObject({ status: 'done', sketches: [] });
    await expect(deleteProductPhoto(id, lid)).rejects.toThrow('Це фото є в сценарії');
  });

  it('якщо оживити не вийшло, у ролик іде картинка, а якщо не вийшло нічого, ескіз', async () => {
    withServer();
    const { launch } = await scripted(drawn);
    const broken = { code: 'execution_error', message: 'boom' };
    comfy.finish = ({ kind }) => (kind === 'clip' ? broken : 'done');
    const half = await launch();
    expect(half.frames[1]).toMatchObject({ file: { kind: 'scene' }, drawing: false });
    expect(half.frames[1]?.error).toBeTruthy();
    expect(half.film.sketches).toEqual([]);

    // Другий запуск картинку вдруге не малює, лише оживляє.
    comfy.finish = () => 'done';
    const count = comfy.jobs.length;
    const whole = await launch();
    expect(comfy.jobs.slice(count).map(({ kind }) => kind)).toEqual(['clip']);
    expect(whole.frames[1]).toMatchObject({ file: { kind: 'clip' }, error: null });

    const other = await scripted(drawn);
    comfy.finish = () => broken;
    expect((await other.launch()).film.sketches).toEqual([1]);
  });

  it('перемальовуються окремо: доки нового кадру немає, лишається попередній', async () => {
    withServer();
    const { id, scriptId, read, launch } = await scripted(drawn);
    await launch();
    const old = (await read())[0]?.frames[1]?.file?.id;
    comfy.finish = () => null;
    await redrawFrame(id, scriptId, 1, randomUUID());
    expect((await read())[0]?.frames[1]).toMatchObject({ drawing: true, file: { id: old } });
    await expect(redrawFrame(id, scriptId, 1, randomUUID())).rejects.toThrow('уже малюється');
    await expect(redrawFrame(id, scriptId, 0, randomUUID())).rejects.toThrow('не ComfyUI');
    comfy.finish = () => 'done';
    const brown = await makeClip(await productPhoto({ background: '#5a4636' }));
    comfy.draw = async (job) =>
      job.kind === 'clip' ? { bytes: brown, type: 'video/mp4' } : drawPlainly(job);
    await studioIdle(id);
    const [now] = await read();
    expect(now?.frames[1]?.file?.id).not.toBe(old);
    expect(now?.film?.stale).toBe(true);
  });

  it('перемальовуються, а ролик уже можна замовити: він їх зачекає', async () => {
    withServer();
    const { id, scriptId, read, launch } = await scripted(drawn);
    await launch();
    comfy.finish = () => null;
    await redrawFrame(id, scriptId, 1, randomUUID(), 'clip');
    await launchScript(id, scriptId, randomUUID());
    await expect(launchScript(id, scriptId, randomUUID())).rejects.toThrow('уже робиться');
    const brown = await makeClip(await productPhoto({ background: '#5a4636' }));
    comfy.draw = async () => ({ bytes: brown, type: 'video/mp4' });
    comfy.finish = () => 'done';
    await studioIdle(id);
    expect(comfy.jobs.map(({ kind }) => kind)).toEqual(['scene', 'clip', 'clip']);
    expect((await read())[0]?.film).toMatchObject({ status: 'done', stale: false });
  });

  it('малюються довго, тож ролик бере написи, які стоять, коли вони вже готові', async () => {
    withServer();
    const { id, scriptId, read } = await scripted(drawn);
    const edited = async (index: number, text: string[]) => {
      comfy.finish = () => null;
      await redrawFrame(id, scriptId, 1, randomUUID(), 'clip');
      await launchScript(id, scriptId, randomUUID());
      await updateScript(id, scriptId, { shot: { index, text } });
      comfy.finish = () => 'done';
      await studioIdle(id);
      return (await read())[0]?.film;
    };
    await launchScript(id, scriptId, randomUUID());
    await studioIdle(id);
    expect(await edited(0, ['Вгадай'])).toMatchObject({ status: 'done', stale: false });
    expect(vi.mocked(makeFilm).mock.lastCall?.[0].script.shots[0]?.text).toEqual(['Вгадай']);
    expect(await edited(1, ['12 годин'])).toMatchObject({
      status: 'failed',
      error: 'Спершу виправ сценарій: кадр 2: числа 12 немає в описі товару.',
    });
  });
});
