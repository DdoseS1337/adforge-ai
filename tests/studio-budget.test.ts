import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readBudget, setStudioLimit } from '@/server/budget';
import { inWorkspace } from '@/server/db';
import { spendings } from '@/server/schema';
import { deleteShot, retryShots, stopShots } from '@/server/studio';
import { pace, resumeStudio, studioIdle, timeOf } from '@/server/studio-run';
import { change, comfy, rowsOf, studio, withComfy } from './studio-kit';

withComfy();
afterEach(() => {
  vi.useRealTimers();
});

// Година тут коштує 3,6 $: секунда це 0,001 $, а картинка до перших власних замірів 0,005 $.

const journal = (workspaceId: string) =>
  inWorkspace(workspaceId, (tx) => tx.select().from(spendings).orderBy(spendings.createdAt));

/** Ніби студія вже щось намалювала. */
const spend = (workspaceId: string, seconds: number, createdAt = new Date()) =>
  inWorkspace(workspaceId, (tx) =>
    tx.insert(spendings).values({
      workspaceId,
      shotId: randomUUID(),
      remoteId: randomUUID(),
      kind: 'scene',
      seconds,
      costMicroUsd: seconds * 1000,
      createdAt,
    }),
  );

describe('ліміт', () => {
  it('спершу 10 $: студія не розженеться раніше, ніж людина згадає про гроші', async () => {
    const { id } = await studio();
    expect(await readBudget(id)).toMatchObject({ limit: 10_000_000, left: 10_000_000, spent: 0 });
  });

  it('замовлення, яке не вміщається, відхиляє цілком і нічого не надсилає', async () => {
    const { id, order } = await studio();
    await setStudioLimit(id, 0.01);
    await expect(order({ formats: ['1x1'], count: 3 })).rejects.toThrow(
      'Не вміщається в ліміт: лишилося 0,01 $, а треба ≈0,02 $.',
    );
    expect(await rowsOf(id)).toEqual([]);
    await order({ formats: ['1x1'], count: 2 });
    await studioIdle(id);
    expect(comfy.jobs).toHaveLength(2);
  });

  it('замовлене займає місце в ліміті ще до того, як намалюється', async () => {
    const { id, order } = await studio();
    await setStudioLimit(id, 0.01);
    comfy.finish = () => null;
    await order({ formats: ['1x1'], count: 2 });
    expect(await readBudget(id)).toMatchObject({ spent: 0, reserved: 10_000, left: 0 });
    await expect(order({ formats: ['1x1'] })).rejects.toThrow('лишилося 0,00 $');
    await stopShots(id);
    await studioIdle(id);
  });

  it('два замовлення водночас не поділять того самого залишку', async () => {
    const { id, order } = await studio();
    await setStudioLimit(id, 0.01);
    const orders = Array.from({ length: 5 }, () => order({ formats: ['1x1'], count: 2 }));
    const ends = await Promise.allSettled(orders);
    // Решті має відмовити саме ліміт, а не база, яка розриває взаємне блокування.
    const refusals = ends.flatMap((end) => (end.status === 'rejected' ? [String(end.reason)] : []));
    expect(refusals).toHaveLength(4);
    for (const refusal of refusals) expect(refusal).toContain('Не вміщається в ліміт');
    expect(await rowsOf(id)).toHaveLength(2);
    await studioIdle(id);
  });

  it('подвійний натиск не заважає сам собі, навіть коли ліміту більше не лишилося', async () => {
    const { id, order } = await studio();
    await setStudioLimit(id, 0.01);
    const same = { batch: randomUUID(), formats: ['1x1' as const], count: 2 };
    await Promise.all([order(same), order(same)]);
    await studioIdle(id);
    expect(comfy.jobs).toHaveLength(2);
  });

  it('повтор того, що не вийшло, теж мусить уміститися', async () => {
    const { id, order } = await studio();
    comfy.finish = () => ({ code: 'node_execution_error', message: 'boom' });
    await order({ formats: ['1x1'] });
    await studioIdle(id);
    await setStudioLimit(id, 0.01);
    await spend(id, 8);
    const [broken] = await rowsOf(id);
    await expect(retryShots(id, [broken?.id ?? ''])).rejects.toThrow('Не вміщається в ліміт');
    expect(await rowsOf(id)).toMatchObject([{ status: 'failed', key: broken?.key }]);
  });

  it('без ліміту або без ціни години не заважає', async () => {
    const { id, order } = await studio();
    await setStudioLimit(id, 0.01);
    await spend(id, 10);
    await expect(order({ formats: ['1x1'] })).rejects.toThrow('Не вміщається');
    process.env.COMFY_USD_PER_HOUR = '';
    await order({ formats: ['1x1'] });
    process.env.COMFY_USD_PER_HOUR = '3,6';
    await setStudioLimit(id, null);
    await order({ formats: ['1x1'] });
    await studioIdle(id);
    expect(comfy.jobs).toHaveLength(2);
  });
});

describe('журнал витрат', () => {
  it('памʼятає запуск і тоді, коли файл уже видалили', async () => {
    const { id, order } = await studio();
    await order({ formats: ['1x1'] });
    await studioIdle(id);
    const [shot] = await rowsOf(id);
    const { spent } = await readBudget(id);
    expect(spent).toBe(shot?.costMicroUsd);
    expect(await journal(id)).toMatchObject([
      { shotId: shot?.id, remoteId: comfy.jobs[0]?.id, kind: 'scene', costMicroUsd: spent },
    ]);
    await deleteShot(id, shot?.id ?? '');
    expect(await readBudget(id)).toMatchObject({ spent, reserved: 0 });
  });

  it('записує й ті запуски, з яких нічого не вийшло: відеокарта працювала', async () => {
    const { id, order } = await studio();
    comfy.finish = (job) =>
      job === comfy.jobs[0] ? { code: 'node_execution_error', message: 'boom' } : 'done';
    comfy.draw = async ({ image }) => {
      const { width, height } = await sharp(image).metadata();
      const other = { create: { width, height, channels: 3 as const, background: '#456' } };
      return { bytes: await sharp(other).png().toBuffer(), type: 'image/png' };
    };
    await order({ formats: ['1x1'], count: 2 });
    await studioIdle(id);
    expect((await rowsOf(id)).map(({ status }) => status)).toEqual(['failed', 'failed']);
    expect(await journal(id)).toHaveLength(2);
  });

  it('зупинене записує, лише якщо воно вже почалося', async () => {
    const { id, order } = await studio();
    comfy.finish = () => null;
    await order({ formats: ['1x1'], count: 3 });
    await expect.poll(() => comfy.jobs.length).toBe(2);
    await stopShots(id);
    await studioIdle(id);
    const runs = await journal(id);
    expect(runs).toMatchObject([{ remoteId: comfy.jobs[0]?.id }]);
    // Довше, ніж минуло від надсилання, робота тривати не могла.
    expect(runs[0]?.seconds).toBeLessThan(5);
  });

  it('записує й те, що зупинили, доки воно летіло до сервера', async () => {
    const { id, order } = await studio();
    const { promise, resolve } = Promise.withResolvers<void>();
    comfy.reply = () => promise;
    comfy.finish = () => null;
    await order({ formats: ['1x1'] });
    await expect.poll(() => comfy.jobs.length).toBe(1);
    await stopShots(id);
    resolve();
    await studioIdle(id);
    expect(comfy.jobs).toMatchObject([{ status: 'canceled' }]);
    expect(await rowsOf(id)).toMatchObject([{ status: 'canceled' }]);
    expect(await journal(id)).toMatchObject([{ remoteId: comfy.jobs[0]?.id }]);
  });

  it('те, що старше за 30 днів, ліміту не займає', async () => {
    const { id } = await studio();
    const days = (count: number) => new Date(Date.now() - count * 86_400_000);
    await spend(id, 700, days(31));
    await spend(id, 20, days(29));
    expect(await readBudget(id)).toMatchObject({ spent: 20_000, left: 9_980_000 });
  });

  it('звичайний час бере з власних запусків, щойно їх стане три', async () => {
    const { id } = await studio();
    await Promise.all([spend(id, 8), spend(id, 9)]);
    expect(await readBudget(id)).toMatchObject({ seconds: { scene: 5, clip: 78 } });
    await spend(id, 30);
    expect(await readBudget(id)).toMatchObject({ seconds: { scene: 9, clip: 78 }, spent: 47_000 });
  });
});

describe('скільки тривала робота', () => {
  it('час у черзі не рахується, а після довгої тиші здогадок немає', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const clocks = new Map();
    const after = (seconds: number, queued = false) => {
      vi.setSystemTime(Date.now() + seconds * 1000);
      return timeOf(clocks, 'job', queued);
    };
    expect(after(0, true)).toBeNull();
    expect(after(40, true)).toBeNull();
    expect(after(5)).toBe(5);
    expect(after(50)).toBe(55);
    expect(after(3 * 3600)).toBeNull();
    expect(after(1)).toBeNull();
  });

  it.each([
    [
      'після перезапуску застосунку',
      async (id: string) => {
        await change(id, { status: 'running' });
        await resumeStudio(id);
      },
    ],
    [
      'якщо про роботу спитали ще раз',
      async (id: string) => {
        await retryShots(
          id,
          (await rowsOf(id)).map((row) => row.id),
        );
      },
    ],
  ])('%s, ставить звичайний час, а не години чи мить', async (_, goOn) => {
    const { id, order } = await studio();
    comfy.finish = () => null;
    await order({ formats: ['1x1'] });
    await expect.poll(async () => (await rowsOf(id))[0]?.status).toBe('running');
    pace.giveUpMs = 0;
    await studioIdle(id);
    pace.giveUpMs = 30 * 60_000;
    await change(id, { sentAt: new Date(Date.now() - 5 * 3_600_000) });
    comfy.finish = () => 'done';
    await goOn(id);
    await studioIdle(id);
    expect(await rowsOf(id)).toMatchObject([{ status: 'done', seconds: 5, costMicroUsd: 5000 }]);
  });
});
