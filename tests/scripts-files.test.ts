import { readFile } from 'node:fs/promises';
import { describe, expect, it, vi } from 'vitest';
import { GET as getStill } from '@/app/api/[workspace]/script/[id]/still/route';
import { POST as postPhoto } from '@/app/api/[workspace]/upload/product-photo/route';
import { POST as postTake } from '@/app/api/[workspace]/upload/take/route';
import { createAd } from '@/server/ads';
import { storeUpload } from '@/server/media';
import {
  addProductPhoto,
  addTake,
  deleteProductPhoto,
  judgeScript,
  readBrief,
  saveScript,
} from '@/server/scripts';
import { PLACE, productPhoto } from './fake-comfy';
import { newWorkspace } from './helpers';
import { PHONE, sampleScript, withShots } from './sample-script';
import { footage, scripted, withFilms } from './scripts-kit';
import { fileOf, isStored, rowsOf, studio, withComfy } from './studio-kit';

vi.mock('@/server/film/make', async (original) => ({
  ...(await original<typeof import('@/server/film/make')>()),
  makeFilm: vi.fn(),
}));

withComfy();
withFilms();

const HOST = '127.0.0.1:3100';
const formOf = (fields: Record<string, string | File>) => {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return form;
};
const upload = (fields: Record<string, string | File>, origin = `http://${HOST}`) =>
  new Request(`http://${HOST}/`, {
    ...{ method: 'POST', body: formOf(fields) },
    headers: { host: HOST, origin },
  });
const fileFrom = (bytes: Buffer, name: string) => new File([new Uint8Array(bytes)], name);

describe('відео з телефона', () => {
  const filmed = () => scripted(withShots({ 1: { make: PHONE }, 2: { make: PHONE } }));

  it('стає на місце свого кадру, а перезняте прибирає попереднє', async () => {
    const { id, scriptId, read } = await filmed();
    const source = await footage();
    await addTake(id, scriptId, 1, source);
    const [first] = await rowsOf(id);
    const bytes = await fileOf(id, first?.sha256);
    // Місце зйомки й модель телефона у файлі не лишаються.
    for (const trace of ['spruce', PLACE]) {
      expect(source.includes(trace)).toBe(true);
      expect(bytes.includes(trace)).toBe(false);
    }
    await addTake(id, scriptId, 2, await footage('#33415c'));
    await addTake(id, scriptId, 1, await footage('#5a4636'));
    expect(await rowsOf(id)).toHaveLength(2);
    expect(await isStored(id, first?.sha256)).toBe(false);
    const kinds = (await read())[0]?.frames.map(({ file }) => file?.kind ?? null);
    expect(kinds).toEqual([null, 'take', 'take', null, null]);
  });

  it('не приймає того, що не є відео, і не лишає сміття, якщо кадру немає', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { id, scriptId } = await filmed();
    await expect(addTake(id, scriptId, 1, await productPhoto())).rejects.toThrow('Потрібне відео');
    const cut = (await footage()).subarray(0, 900);
    await expect(addTake(id, scriptId, 1, cut)).rejects.toThrow('Не вдалося прочитати відео');
    await expect(addTake(id, scriptId, 5, await footage())).rejects.toThrow('Такого кадру');
    expect(await rowsOf(id)).toEqual([]);
    log.mockRestore();
  });

  it('приходить зі сторінки, а чужий сайт чи простір його не покладе', async () => {
    const { id, slug, scriptId } = await filmed();
    const video = fileFrom(await footage(), 'IMG_0001.MOV');
    const send = async (workspace: string, fields: Record<string, string | File>, from?: string) =>
      (await postTake(upload(fields, from), { params: Promise.resolve({ workspace }) })).status;
    const fields = { script: scriptId, shot: '1', video };
    expect(await send(slug, fields, 'https://evil.example')).toBe(403);
    expect(await send((await newWorkspace()).slug, fields)).toBe(400);
    expect(await send(slug, { script: scriptId, shot: '1' })).toBe(400);
    expect(await send(slug, { ...fields, shot: '9' })).toBe(400);
    expect(await rowsOf(id)).toEqual([]);
    expect(await send(slug, fields)).toBe(200);
    expect(await rowsOf(id)).toMatchObject([{ kind: 'take', scriptShot: 1, scriptId }]);
  });
});

describe('ще фото товару', () => {
  it('мають різні підписи, і жоден не зветься як основне', async () => {
    const { id, productId } = await studio();
    const photo = await productPhoto({ background: '#d9d9d9', hue: 60 });
    await addProductPhoto(id, productId, { label: 'Кришка', photo });
    const another = await productPhoto({ hue: 120 });
    await expect(
      addProductPhoto(id, productId, { label: 'Кришка', photo: another }),
    ).rejects.toThrow('Фото «Кришка» у товару вже є');
    await expect(
      addProductPhoto(id, productId, { label: 'товар', photo: another }),
    ).rejects.toThrow('це основне фото');
    const tiny = await productPhoto({ hue: 30 }, [200, 250]);
    await expect(addProductPhoto(id, productId, { label: 'Дно', photo: tiny })).rejects.toThrow();
    expect((await readBrief(id, productId)).photos).toMatchObject([{ label: 'Кришка' }]);
  });

  it('чужої реклами з дошки не беруть', async () => {
    const { id, productId } = await studio();
    const theirs = await readFile('demo/ads/k1.webp');
    await createAd(id, { source: 'meta', files: [await storeUpload(id, theirs)] });
    await expect(addProductPhoto(id, productId, { label: 'Ззаду', photo: theirs })).rejects.toThrow(
      'чужа реклама',
    );
    expect((await readBrief(id, productId)).photos).toEqual([]);
  });

  it('фото, яке показує сценарій, видалити можна, лише відхиливши його', async () => {
    const { id, productId, scriptId } = await scripted(sampleScript());
    const photoId = await addProductPhoto(id, productId, {
      label: 'Кришка',
      photo: await productPhoto({ hue: 60 }),
    });
    const lid = withShots({ 1: { make: { way: 'code', motion: 'zoom', photos: ['Кришка'] } } });
    const lidScript = { ...lid, title: 'Кришка' };
    expect(await saveScript(id, productId, lidScript, { author: 'claude' })).toEqual([]);
    await expect(deleteProductPhoto(id, photoId)).rejects.toThrow('є в сценарії «Кришка»');
    const { scripts } = await readBrief(id, productId);
    const using = scripts.find(({ id }) => id !== scriptId);
    await judgeScript(id, using?.id ?? '', { verdict: 'rejected', reason: 'taste' });
    await deleteProductPhoto(id, photoId);
    const left = await readBrief(id, productId);
    expect(left.photos).toEqual([]);
    // Кадру без фото картинки немає, і сторінка про це знає.
    expect(left.scripts.find(({ id }) => id === using?.id)?.frames[1]?.still).toBeNull();
  });

  it('приходять зі сторінки разом із підписом', async () => {
    const { id, slug, productId } = await studio();
    const photo = fileFrom(await productPhoto({ hue: 90 }), 'lid.png');
    const send = async (fields: Record<string, string | File>) => {
      const response = await postPhoto(upload(fields), {
        params: Promise.resolve({ workspace: slug }),
      });
      return { status: response.status, ...(await response.json()) };
    };
    expect(await send({ product: productId, label: ' ', photo })).toMatchObject({
      status: 400,
      error: 'Підпиши, що на фото.',
    });
    expect(await send({ product: productId, label: 'Кришка' })).toMatchObject({ status: 400 });
    expect((await send({ product: productId, label: 'Кришка', photo })).status).toBe(200);
    expect((await readBrief(id, productId)).photos).toMatchObject([{ label: 'Кришка' }]);
  });
});

describe('картинка кадру за адресою', () => {
  it('віддається своєму простору, а зі змістом у адресі ще й запамʼятовується', async () => {
    const { slug, scriptId, read } = await scripted(sampleScript());
    const still = (await read())[0]?.frames[0]?.still;
    const ask = (workspace: string, query: string, id = scriptId) =>
      getStill(new Request(`http://${HOST}/${query}`), {
        params: Promise.resolve({ workspace, id }),
      });
    const shown = await ask(slug, `?shot=0&v=${still}`);
    expect(shown.status).toBe(200);
    expect(shown.headers.get('content-type')).toBe('image/webp');
    expect(shown.headers.get('cache-control')).toContain('immutable');
    expect((await ask(slug, '?shot=0')).headers.get('cache-control')).toContain('no-cache');

    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await ask(slug, '?shot=5')).status).toBe(404);
    expect((await ask(slug, '?shot=усі')).status).toBe(404);
    expect((await ask(slug, '?shot=0', 'не-номер')).status).toBe(404);
    expect((await ask((await newWorkspace()).slug, '?shot=0')).status).toBe(404);
    log.mockRestore();
  });
});
