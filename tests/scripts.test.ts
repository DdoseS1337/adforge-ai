import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { UserError } from '@/server/errors';
import { makeFilm } from '@/server/film/make';
import { listIdeas, updateIdea } from '@/server/ideas';
import { loadCounts } from '@/server/overview';
import {
  addTake,
  judgeScript,
  launchScript,
  readBrief,
  requireWords,
  saveScript,
  updateScript,
} from '@/server/scripts';
import { judgeShot, stopShots, updateProduct } from '@/server/studio';
import { resumeStudio, studioIdle } from '@/server/studio-run';
import { PHONE, PRODUCT, sampleScript, withShots } from './sample-script';
import { endless, film, filmsOf, footage, scripted, withFilms } from './scripts-kit';
import { change, isStored, rowsOf, studio, withComfy } from './studio-kit';

vi.mock('@/server/film/make', async (original) => ({
  ...(await original<typeof import('@/server/film/make')>()),
  makeFilm: vi.fn(),
}));

withComfy();
withFilms();

describe('збереження сценаріїв', () => {
  it('із зауваженнями не зберігається: їх отримує той, хто писав', async () => {
    const { id, productId } = await studio();
    await updateProduct(id, productId, { price: PRODUCT.price, about: PRODUCT.about });
    const wrong = withShots({ 1: { text: ['12 годин'] } });
    expect(await saveScript(id, productId, wrong, { author: 'claude' })).toEqual([
      'кадр 2: числа 12 немає в описі товару',
    ]);
    expect((await readBrief(id, productId)).scripts).toEqual([]);
  });

  it('останній стоїть першим і порівнюється лише з тими, з якими попросили', async () => {
    const { id, productId, read } = await scripted(sampleScript({ title: 'Перший' }));
    const save = (title: string, beside: number) =>
      saveScript(id, productId, sampleScript({ title }), { author: 'claude', beside });
    expect(await save('Другий', 1)).toEqual([
      'такий самий хук уже має «Перший», візьми інший',
      'таку саму вигоду вже показує «Перший», візьми іншу',
    ]);
    expect(await save('Другий', 0)).toEqual([]);
    expect((await read()).map(({ words }) => words.title)).toEqual(['Другий', 'Перший']);
  });

  it('без ціни чи опису товару писати не береться', async () => {
    const { id, productId } = await studio();
    await expect(requireWords(id, productId)).rejects.toThrow('впиши ціну й опис');
    await updateProduct(id, productId, { price: PRODUCT.price, about: PRODUCT.about });
    await requireWords(id, productId);
  });
});

describe('рішення про сценарій', () => {
  it('відхилений памʼятає причину, і його можна повернути', async () => {
    const { id, scriptId, read } = await scripted(sampleScript());
    await judgeScript(id, scriptId, { verdict: 'rejected', reason: 'boring' });
    expect(await read()).toMatchObject([{ verdict: 'rejected', reason: 'boring', ideaNo: null }]);
    await judgeScript(id, scriptId, { verdict: null, reason: null });
    expect(await read()).toMatchObject([{ verdict: null, reason: null }]);
  });

  it('ідея, яка виросла зі сценарію, має ту саму долю, доки її не запустили', async () => {
    const { id, scriptId, launch } = await scripted(sampleScript());
    const { ideaNo } = await launch();
    const status = async () => (await listIdeas(id)).map((idea) => idea.status);
    expect(await status()).toEqual(['making']);
    await judgeScript(id, scriptId, { verdict: 'rejected', reason: 'taste' });
    expect(await status()).toEqual(['rejected']);
    await judgeScript(id, scriptId, { verdict: null, reason: null });
    expect(await status()).toEqual(['new']);
    await updateIdea(id, ideaNo ?? 0, { status: 'launched' });
    await judgeScript(id, scriptId, { verdict: 'rejected', reason: 'taste' });
    expect(await status()).toEqual(['launched']);
  });
});

describe('запуск без ComfyUI', () => {
  it('збирає ролик одразу, обирає сценарій і заводить для нього ідею', async () => {
    const { id, launch } = await scripted(sampleScript());
    const { verdict, ideaNo, film } = await launch();
    expect({ verdict, ideaNo }).toEqual({ verdict: 'chosen', ideaNo: 1 });
    expect(film).toMatchObject({ status: 'done', sketches: [], stale: false, verdict: null });
    expect(await listIdeas(id)).toMatchObject([
      {
        ...{ no: 1, status: 'making', author: 'claude', title: 'Що це за тінь' },
        ...{ hookText: 'Що це?', offer: PRODUCT.price, product: PRODUCT.name },
      },
    ]);
    const [row] = await filmsOf(id);
    expect(row).toMatchObject({ mime: 'video/mp4', format: '9x16', width: 1080, height: 1920 });
    expect(await isStored(id, row?.sha256)).toBe(true);
  });

  it('другий ролик стає на місце першого, а ідея лишається одна', async () => {
    const { id, launch } = await scripted(sampleScript());
    await launch();
    const [first] = await filmsOf(id);
    await launch();
    const films = await filmsOf(id);
    expect(films).toHaveLength(1);
    expect(films[0]?.id).not.toBe(first?.id);
    expect(await isStored(id, first?.sha256)).toBe(false);
    expect(await listIdeas(id)).toHaveLength(1);
  });

  it('подвійний натиск не збирає вдруге, а новий, доки йде старий, не проходить', async () => {
    vi.mocked(makeFilm).mockImplementation(endless);
    const { id, scriptId } = await scripted(sampleScript());
    const batch = randomUUID();
    await Promise.all([launchScript(id, scriptId, batch), launchScript(id, scriptId, batch)]);
    await expect(launchScript(id, scriptId, randomUUID())).rejects.toThrow('уже робиться');
    await expect(
      judgeScript(id, scriptId, { verdict: 'rejected', reason: 'hook' }),
    ).rejects.toThrow('Спершу зупини');
    expect(await filmsOf(id)).toHaveLength(1);
    await stopShots(id, scriptId);
    await studioIdle(id);
  });

  it('зупинений зникає, і сценарій можна запустити знову', async () => {
    vi.mocked(makeFilm).mockImplementation(endless);
    const { id, scriptId, read, launch } = await scripted(sampleScript());
    await launchScript(id, scriptId, randomUUID());
    await expect.poll(async () => (await read())[0]?.film?.status).toBe('running');
    await stopShots(id, scriptId);
    await studioIdle(id);
    expect(await read()).toMatchObject([{ verdict: 'chosen', film: null }]);
    vi.mocked(makeFilm).mockImplementation(film);
    expect((await launch()).film.status).toBe('done');
  });

  it('якщо збірка не вдалася, каже чому, а наступна спроба прибирає невдалу', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { id, launch } = await scripted(sampleScript());
    vi.mocked(makeFilm).mockRejectedValueOnce(new Error('ENOSPC: no space left on device'));
    expect((await launch()).film).toMatchObject({
      status: 'failed',
      error: 'Ролик не зібрався. Спробуй ще раз.',
    });
    vi.mocked(makeFilm).mockRejectedValueOnce(new UserError('Фото вже немає.'));
    expect((await launch()).film).toMatchObject({ status: 'failed', error: 'Фото вже немає.' });
    expect((await launch()).film).toMatchObject({ status: 'done', error: null });
    expect(await filmsOf(id)).toHaveLength(1);
    log.mockRestore();
  });

  it('після перезапуску застосунку ролик збирається спочатку', async () => {
    const { id, read, launch } = await scripted(sampleScript());
    await launch();
    await change(id, { status: 'running', sha256: null, mime: null });
    await resumeStudio(id);
    await studioIdle(id);
    expect((await read())[0]?.film).toMatchObject({ status: 'done', stale: false });
    expect(makeFilm).toHaveBeenCalledTimes(2);
  });

  it('чернетку не прийняти, а знятий кадр робить із неї справжній ролик', async () => {
    const { id, scriptId, read, launch } = await scripted(withShots({ 1: { make: PHONE } }));
    const draft = (await launch()).film;
    expect(draft.sketches).toEqual([1]);
    await expect(judgeShot(id, draft.id, 'accepted', null)).rejects.toThrow('Це чернетка');
    expect((await loadCounts(id)).undecided).toBe(0);

    await addTake(id, scriptId, 1, await footage());
    const [now] = await read();
    expect(now?.film?.stale).toBe(true);
    expect(now?.frames[1]?.file).toMatchObject({ kind: 'take', length: expect.closeTo(1.5, 1) });

    const ready = (await launch()).film;
    expect(ready).toMatchObject({ sketches: [], stale: false });
    expect((await loadCounts(id)).undecided).toBe(1);
    await judgeShot(id, ready.id, 'accepted', null);
    expect((await loadCounts(id)).undecided).toBe(0);
  });
});

describe('слова сценарію', () => {
  it('напис, який бреше про товар, зберігається, але запустити з ним не можна', async () => {
    const { id, scriptId, read } = await scripted(sampleScript());
    await updateScript(id, scriptId, { shot: { index: 1, text: ['12 годин'] } });
    const [script] = await read();
    expect(script?.words.shots[1]?.text).toEqual(['12 годин']);
    expect(script?.problems).toEqual(['кадр 2: числа 12 немає в описі товару']);
    await expect(launchScript(id, scriptId, randomUUID())).rejects.toThrow('Спершу виправ');
    expect(await rowsOf(id)).toEqual([]);
    await expect(updateScript(id, scriptId, { shot: { index: 9, text: [] } })).rejects.toThrow(
      'Такого кадру',
    );
  });

  it('після зміни ролик радить зібрати ще раз, а прийнятий старий лишається', async () => {
    const { id, scriptId, read, launch } = await scripted(sampleScript());
    const first = (await launch()).film;
    await judgeShot(id, first.id, 'accepted', null);
    const stills = async () => (await read())[0]?.frames.map(({ still }) => still) ?? [];
    const before = await stills();
    await updateScript(id, scriptId, { shot: { index: 0, text: ['Вгадай'] } });
    expect((await read())[0]?.film?.stale).toBe(true);
    // Браузер має взяти нову картинку лише того кадру, який змінився.
    expect((await stills()).map((still, index) => still === before[index])).toEqual([
      ...[false, true, true, true, true],
    ]);
    expect((await launch()).film).toMatchObject({ stale: false, verdict: null });
    expect((await filmsOf(id)).map(({ verdict }) => verdict)).toEqual(['accepted', null]);
  });
});
