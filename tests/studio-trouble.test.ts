import { describe, expect, it } from 'vitest';
import { dropBroken, listShots, retryShots, stopShots } from '@/server/studio';
import { pace, resumeStudio, studioIdle } from '@/server/studio-run';
import { change, comfy, loseComfy, rowsOf, studio, withComfy } from './studio-kit';

withComfy();

describe('коли щось іде не так', () => {
  it('загублена відповідь: один повтор із тим самим ключем, а далі вирішує людина', async () => {
    const { id, order } = await studio();
    comfy.submits.push('lost');
    await order({ formats: ['1x1'] });
    await studioIdle(id);
    // Робота запустилася рівно раз: другий запит ComfyUI відхилив за ключем.
    expect(comfy.jobs).toHaveLength(1);
    const [shot] = await rowsOf(id);
    expect(shot).toMatchObject({ status: 'unknown', sends: 2, remoteId: null });
    expect(shot?.error).toContain('могла запуститися');

    await retryShots(id, [shot?.id ?? '']);
    await studioIdle(id);
    expect(comfy.jobs).toHaveLength(2);
    expect(await rowsOf(id)).toMatchObject([{ status: 'done' }]);
  });

  it('якщо запит не дійшов, повтор усе виправляє сам', async () => {
    const { id, order } = await studio();
    comfy.submits.push('dropped');
    await order({ formats: ['1x1'] });
    await studioIdle(id);
    expect(comfy.jobs).toHaveLength(1);
    expect(await rowsOf(id)).toMatchObject([{ status: 'done', sends: 2 }]);
  });

  it('вимкнений сервер спиняє всю чергу одразу, а не по черзі', async () => {
    const { id, order } = await studio();
    await loseComfy();
    await order({ formats: ['4x5', '1x1'], count: 2 });
    await studioIdle(id);
    const rows = await rowsOf(id);
    expect(rows).toHaveLength(4);
    for (const { status, error } of rows) {
      expect([status, error]).toEqual([
        'failed',
        'ComfyUI не відповідає. Перевір, чи ввімкнено сервер.',
      ]);
    }
  });

  it('причину відмови каже людськими словами', async () => {
    const { id, order } = await studio();
    for (const [code, message] of [
      ['node_execution_error', 'CUDA out of memory'],
      ['invalid_prompt', "unet_name: 'qwen_image_edit_2511_fp8mixed.safetensors' not in []"],
      ['node_execution_error', 'Error while deserializing header: header too small'],
    ] as const) {
      comfy.finish = () => ({ code, message });
      await order({ formats: ['1x1'] });
      await studioIdle(id);
    }
    expect((await rowsOf(id)).map(({ error }) => error)).toEqual([
      'Відеокарті забракло памʼяті.',
      'На сервері немає файла моделі qwen_image_edit_2511_fp8mixed.safetensors.',
      'Файл моделі на сервері пошкоджений або не докачався. Завантаж моделі ще раз.',
    ]);
  });

  it('«Прибрати» стирає лише те, що не вийшло', async () => {
    const { id, order } = await studio();
    comfy.finish = (job) =>
      job === comfy.jobs[0] ? { code: 'node_execution_error', message: 'boom' } : 'done';
    await order({ formats: ['1x1'], count: 2 });
    await studioIdle(id);
    const rows = await rowsOf(id);
    expect(rows.map(({ status }) => status).sort()).toEqual(['done', 'failed']);
    await dropBroken(
      id,
      rows.map((row) => row.id),
    );
    expect(await rowsOf(id)).toMatchObject([{ status: 'done' }]);
  });

  it('після перезапуску застосунку дочікується того, що вже малюється', async () => {
    const { id, order } = await studio();
    comfy.finish = () => null;
    await order({ formats: ['1x1'] });
    await expect.poll(async () => (await rowsOf(id))[0]?.status).toBe('running');
    // Мовчання довше за межу: застосунок сам не вирішує, що сталося.
    pace.giveUpMs = 0;
    await studioIdle(id);
    pace.giveUpMs = 30 * 60_000;
    const [silent] = await rowsOf(id);
    expect(silent).toMatchObject({ status: 'unknown', remoteId: comfy.jobs[0]?.id });

    // Так виглядає база, коли застосунок вимкнули посеред роботи.
    await change(id, { status: 'running', sentAt: new Date() });
    comfy.finish = () => 'done';
    await resumeStudio(id);
    await studioIdle(id);
    expect(comfy.jobs).toHaveLength(1);
    expect(await rowsOf(id)).toMatchObject([{ status: 'done' }]);
  });

  it('те, що обірвалося під час надсилання, вдруге не запускає', async () => {
    const { id, order } = await studio();
    await order({ formats: ['1x1'] });
    await studioIdle(id);
    await change(id, { status: 'sending', sends: 1, remoteId: null, sha256: null });
    await resumeStudio(id);
    await studioIdle(id);
    expect(comfy.jobs).toHaveLength(1);
    expect(await rowsOf(id)).toMatchObject([{ status: 'unknown' }]);
  });

  it('«Зупинити» знімає чергу й просить сервер спинити розпочате', async () => {
    const { id, order } = await studio();
    comfy.finish = () => null;
    await order({ formats: ['1x1'], count: 4 });
    await expect.poll(() => comfy.jobs.length).toBe(2);
    await stopShots(id);
    await studioIdle(id);
    expect(comfy.jobs.map(({ status }) => status)).toEqual(['canceled', 'expired']);
    expect((await rowsOf(id)).map(({ status }) => status)).toEqual(Array(4).fill('canceled'));
    // Зупинене на сторінці не показуємо.
    expect(await listShots(id)).toEqual([]);
  });

  it('якщо сервер не відповів на «Зупинити», про роботу можна спитати ще раз', async () => {
    const { id, order } = await studio();
    comfy.finish = () => null;
    await order({ formats: ['1x1'], count: 3 });
    await expect.poll(() => comfy.jobs.length).toBe(2);
    await loseComfy();
    await stopShots(id);
    await studioIdle(id);
    const rows = await rowsOf(id);
    // Третя ще чекала в нашій черзі, тож про неї сервер і не знав.
    expect(rows.map(({ status }) => status).sort()).toEqual(['canceled', 'unknown', 'unknown']);
    expect(rows.find(({ status }) => status === 'unknown')?.error).toContain('не відповів');

    process.env.COMFY_BASE_URL = comfy.url;
    comfy.finish = () => 'done';
    await retryShots(
      id,
      rows.map((row) => row.id),
    );
    await studioIdle(id);
    expect(comfy.jobs).toHaveLength(2);
    const after = (await rowsOf(id)).map(({ status }) => status);
    expect(after.sort()).toEqual(['canceled', 'done', 'done']);
  });

  it('не губить і тієї роботи, яка під час «Зупинити» саме летіла до сервера', async () => {
    const { id, order } = await studio();
    const { promise, resolve } = Promise.withResolvers<void>();
    comfy.reply = () => promise;
    comfy.finish = () => null;
    await order({ formats: ['1x1'] });
    await expect.poll(() => comfy.jobs.length).toBe(1);
    await stopShots(id);
    await loseComfy();
    resolve();
    await studioIdle(id);
    expect(await rowsOf(id)).toMatchObject([{ status: 'unknown', remoteId: comfy.jobs[0]?.id }]);
  });
});
