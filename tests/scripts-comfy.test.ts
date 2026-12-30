import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { launchScript, redrawFrame } from '@/server/scripts';
import { updateProduct } from '@/server/studio';
import { studioIdle } from '@/server/studio-run';
import { drawPlainly, makeClip, productPhoto } from './fake-comfy';
import { COMFY, withShots } from './sample-script';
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
    expect(comfy.jobs.map(({ kind }) => kind)).toEqual(['scene', 'scene', 'clip']);
    expect(film).toMatchObject({ status: 'done', sketches: [], stale: false });
    expect(frames[1]).toMatchObject({ drawing: false, error: null, file: { kind: 'clip' } });
    const rows = await rowsOf(id);
    const clip = rows.find(({ kind }) => kind === 'clip');
    const [made] = await filmsOf(id);
    expect(made?.recipe.film?.files).toEqual([null, clip?.sha256, null, null, null]);

    // Намальоване вже є, тож друга збірка нічого не коштує.
    await launch();
    expect(comfy.jobs).toHaveLength(3);
  });

  it('без сервера стоять ескізами, без вирізаного товару чи його назви не починаються', async () => {
    const { id, productId, scriptId, launch } = await scripted(drawn);
    expect((await launch()).film.sketches).toEqual([1]);
    withServer();
    await updateProduct(id, productId, { phrase: '' });
    await expect(launchScript(id, scriptId, randomUUID())).rejects.toThrow('як назвати товар');
    expect(comfy.jobs).toEqual([]);
  });

  it('якщо оживити не вийшло, у ролик іде картинка, а якщо не вийшло нічого, ескіз', async () => {
    withServer();
    const { launch } = await scripted(drawn);
    const broken = { code: 'execution_error', message: 'boom' };
    comfy.finish = ({ kind }) => (kind === 'clip' ? broken : 'done');
    const half = await launch();
    expect(half.frames[1]).toMatchObject({ file: { kind: 'tall' }, drawing: false });
    expect(half.frames[1]?.error).toBeTruthy();
    expect(half.film.sketches).toEqual([]);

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
});
