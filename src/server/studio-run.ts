import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { and, asc, eq, getTableColumns, inArray } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import sharp from 'sharp';
import { clipPrompt, scenePrompt, tallPrompt } from '@/domain/scenes';
import { costOf, FORMATS, type Format, OPEN_STATUSES, type ShotStatus } from '@/domain/studio';
import {
  type Canvas,
  cutOut,
  evenSeams,
  holdProduct,
  isUntouched,
  letGo,
  looksCut,
  placeProduct,
  readMask,
  stretchTall,
  toPng,
} from './canvas';
import {
  AlreadySent,
  type ComfyOrder,
  engineOf,
  type JobState,
  LostAnswer,
  NotSent,
  readJob,
  sendJob,
  stopJob,
  Unreachable,
} from './comfy';
import { inWorkspace } from './db';
import { type GraphName, graphVersion } from './graphs';
import { filePath, type StoredFile, storeUpload } from './media';
import { signImage, signVideo } from './provenance';
import { type Product, products, type Shot, shots } from './schema';

/**
 * Черга студії. Усе важливе лежить у таблиці shots, а цей цикл лише веде рядки від «у черзі» до
 * «готово», тож після перезапуску застосунку він підхоплює роботу з того місця, де спинився.
 */

/** Тести ставлять менші паузи, щоб не чекати. */
export const pace = { askMs: 1500, giveUpMs: 30 * 60_000 };

/** Скільки робіт тримати в ComfyUI: одна малюється, друга вже чекає, тож сервер не простоює. */
const AHEAD = 2;

/** Розміри, на яких модель малює сама. До розміру реклами граф доводить у кінці. */
const SCENE_SIZES: Record<Format, [number, number]> = {
  '1x1': [1088, 1088],
  '4x5': [1088, 1360],
  '9x16': [928, 1664],
};
export const CLIP_SIZES: Partial<Record<Format, [number, number]>> = {
  '4x5': [720, 896],
  '9x16': [720, 1280],
};

type Task = { shot: Shot; product: Product; parent: Shot | null };

const GRAPH_OF: Record<Exclude<Shot['kind'], 'ad'>, GraphName> = {
  cutout: 'cutout',
  scene: 'scene',
  tall: 'scene',
  clip: 'clip',
};
const graphOf = ({ kind }: Shot) => GRAPH_OF[kind === 'ad' ? 'scene' : kind];

// Під час розробки модулі перезавантажуються: цикл на простір усе одно лишається один.
const shared = globalThis as typeof globalThis & { adforgeStudio?: Map<string, Promise<void>> };
shared.adforgeStudio ??= new Map();
const loops = shared.adforgeStudio;

/** Запускає цикл простору, якщо він ще не йде. Повертається одразу. */
export function wakeStudio(workspaceId: string) {
  if (loops.has(workspaceId)) return;
  const loop = work(workspaceId)
    .catch((error) => console.error('Студія спинилася:', error))
    .finally(() => loops.delete(workspaceId));
  loops.set(workspaceId, loop);
}

/** Чекає, доки цикл простору все доробить. */
export const studioIdle = async (workspaceId: string) => loops.get(workspaceId);

/** Підхоплює роботу, яка лишилася від попереднього запуску застосунку. */
export async function resumeStudio(workspaceId: string) {
  if (!loops.has(workspaceId) && (await openTasks(workspaceId, 1)).length > 0) {
    wakeStudio(workspaceId);
  }
}

const parents = alias(shots, 'parents');

function openTasks(workspaceId: string, limit = 50): Promise<Task[]> {
  return inWorkspace(workspaceId, (tx) =>
    tx
      .select({ shot: getTableColumns(shots), product: products, parent: parents })
      .from(shots)
      .innerJoin(products, eq(products.id, shots.productId))
      .leftJoin(parents, eq(parents.id, shots.parentId))
      .where(inArray(shots.status, [...OPEN_STATUSES]))
      .orderBy(asc(shots.createdAt), asc(shots.key))
      .limit(limit),
  );
}

/** Міняє рядок, лише якщо він ще в очікуваному стані: тим часом роботу могли зупинити. */
async function move(
  workspaceId: string,
  id: string,
  from: ShotStatus[],
  changes: Partial<Shot>,
): Promise<boolean> {
  const moved = await inWorkspace(workspaceId, (tx) =>
    tx
      .update(shots)
      .set(changes)
      .where(and(eq(shots.id, id), inArray(shots.status, from)))
      .returning({ id: shots.id }),
  );
  return moved.length > 0;
}

async function work(workspaceId: string) {
  /** Коли побачили, що робота почалася: власний сервер її тривалості не каже. */
  const started = new Map<string, number>();
  for (;;) {
    const tasks = await openTasks(workspaceId);
    if (tasks.length === 0) return;
    const running = tasks.filter(({ shot }) => shot.status === 'running');
    await Promise.all(running.map((task) => watch(workspaceId, task, started)));
    const free = Math.max(0, AHEAD - running.length);
    // Готове звіряємо з вирізаним товаром, тож доки він вирізається, його картинки чекають.
    const cutting = new Set(
      tasks.filter(({ shot }) => shot.kind === 'cutout').map(({ product }) => product.id),
    );
    // Стан «надсилається» на початку кола лишила загублена відповідь або перезапуск застосунку.
    const next = tasks
      .filter(({ shot }) => shot.status !== 'running')
      .filter(({ shot }) => shot.kind === 'cutout' || !cutting.has(shot.productId))
      .slice(0, free);
    for (const task of next) await send(workspaceId, task);
    await sleep(pace.askMs);
  }
}

const LOST =
  'Відповідь ComfyUI загубилася: робота могла запуститися. Перевір чергу на сервері, перш ніж повторювати.';

async function send(workspaceId: string, task: Task) {
  const { shot } = task;
  const sends = shot.sends + 1;
  const finish = (status: ShotStatus, error: string) =>
    move(workspaceId, shot.id, ['sending'], { status, error });

  let order: ComfyOrder;
  try {
    order = await orderOf(task);
  } catch (error) {
    console.error(error);
    await move(workspaceId, shot.id, ['waiting', 'sending'], {
      status: 'failed',
      error: 'Не вдалося підготувати картинку для моделі.',
    });
    return;
  }
  const claimed = await move(workspaceId, shot.id, ['waiting', 'sending'], {
    status: 'sending',
    sends,
    graph: graphVersion(order.graph),
    prompt: typeof order.inputs.prompt === 'string' ? order.inputs.prompt : null,
  });
  if (!claimed) return;

  try {
    const remoteId = await sendJob(order, shot.key);
    const started = await move(workspaceId, shot.id, ['sending'], {
      status: 'running',
      remoteId,
      sentAt: new Date(),
      error: null,
    });
    // Доки робота йшла до ComfyUI, її тут уже зупинили.
    if (!started) await stopJob(remoteId).catch(() => {});
  } catch (error) {
    if (error instanceof LostAnswer && sends < 2) return;
    // Невдалий повтор не скасовує першої спроби: вона могла дійти.
    if (error instanceof AlreadySent || error instanceof LostAnswer || sends > 1) {
      await finish('unknown', LOST);
    } else if (error instanceof Unreachable) {
      await finish('failed', error.message);
      await failWaiting(workspaceId, error.message);
    } else if (error instanceof NotSent) {
      await finish('failed', error.message);
    } else {
      console.error(error);
      await finish('failed', 'Не вдалося передати роботу в ComfyUI.');
    }
  }
}

/** Сервер вимкнено: решта черги чекала б його марно, тож кажемо про це одразу. */
async function failWaiting(workspaceId: string, error: string) {
  await inWorkspace(workspaceId, (tx) =>
    tx.update(shots).set({ status: 'failed', error }).where(eq(shots.status, 'waiting')),
  );
}

async function watch(workspaceId: string, task: Task, started: Map<string, number>) {
  const { shot } = task;
  const fail = (error: string) =>
    move(workspaceId, shot.id, ['running'], { status: 'failed', error });

  let state: JobState | null = null;
  try {
    state = await readJob(graphOf(shot), shot.remoteId ?? '');
  } catch {
    // Звʼязок міг зникнути на хвилину, а робота триває: питаємо далі.
  }
  if (state?.status === 'failed') return fail(state.error);
  if (state?.status === 'canceled') {
    return move(workspaceId, shot.id, ['running'], { status: 'canceled' });
  }
  if (state?.status === 'done') {
    const from = started.get(shot.id) ?? shot.sentAt?.getTime() ?? Date.now();
    const seconds = state.seconds ?? (Date.now() - from) / 1000;
    try {
      const { file, cutout } = await receive(workspaceId, task, state.file);
      return await save(workspaceId, shot, file, seconds, cutout);
    } catch (error) {
      if (!(error instanceof BadResult)) console.error(error);
      return fail(
        error instanceof BadResult ? error.message : 'Файл від ComfyUI не вдалося прочитати.',
      );
    }
  }
  if (state?.status === 'running' && !started.has(shot.id)) started.set(shot.id, Date.now());
  if (Date.now() - (shot.sentAt?.getTime() ?? 0) > pace.giveUpMs) {
    return move(workspaceId, shot.id, ['running'], {
      status: 'unknown',
      error: 'ComfyUI пів години не віддає результату. Можна спитати ще раз.',
    });
  }
}

async function save(
  workspaceId: string,
  shot: Shot,
  file: Omit<StoredFile, 'preview'>,
  seconds: number,
  cutout: boolean,
) {
  const usdPerHour = engineOf()?.usdPerHour ?? null;
  await inWorkspace(workspaceId, async (tx) => {
    const { sha256, mime, bytes, width, height } = file;
    await tx
      .update(shots)
      .set({
        status: 'done',
        error: null,
        sha256,
        mime,
        bytes,
        width,
        height,
        seconds,
        costMicroUsd: usdPerHour === null ? null : costOf(seconds, usdPerHour),
      })
      .where(and(eq(shots.id, shot.id), eq(shots.status, 'running')));
    if (cutout) {
      await tx
        .update(products)
        .set({ cutoutSha256: sha256 })
        .where(eq(products.id, shot.productId));
    }
  });
}

const read = (workspaceId: string, sha256: string | null | undefined) => {
  if (!sha256) throw new Error('Немає файла, з якого робити далі');
  return readFile(filePath(workspaceId, sha256, 'original'));
};

/** Чи лишається товар справжніми пікселями з фото. */
const keepsProduct = ({ shot, product }: Task) =>
  !product.seeThrough && shot.recipe.camera !== 'moving';

/** Картинка, яку побачить модель, разом з тим, чого їй не можна чіпати. */
async function canvasOf(task: Task): Promise<Canvas> {
  const { shot, product, parent } = task;
  if (shot.kind === 'tall') return stretchTall(await read(shot.workspaceId, parent?.sha256));

  const cutout = await read(shot.workspaceId, product.cutoutSha256);
  const format = parent?.format ?? shot.format;
  const placed = await placeProduct(cutout, format === '1x1' ? '1x1' : '4x5');
  if (shot.kind === 'scene') return keepsProduct(task) ? placed : letGo(placed);

  const picture = await read(shot.workspaceId, parent?.sha256);
  const held = await holdProduct(picture, format ?? '4x5', placed);
  return keepsProduct(task) ? held : letGo(held);
}

async function orderOf(task: Task): Promise<ComfyOrder> {
  const { shot, product } = task;
  const graph = graphOf(shot);
  if (shot.kind === 'cutout') {
    const photo = await read(shot.workspaceId, product.photoSha256);
    return { graph, image: await sharp(photo).removeAlpha().png().toBuffer(), inputs: {} };
  }

  const { scene, camera = 'still' } = shot.recipe;
  if (!scene || !shot.format) throw new Error('У замовленні немає сцени або формату');
  const image = await toPng(await canvasOf(task));
  const { seed } = shot;
  if (shot.kind === 'clip') {
    const size = CLIP_SIZES[shot.format];
    if (!size) throw new Error(`Роликів ${shot.format} студія не робить`);
    const [width, height] = size;
    const prompt = clipPrompt(product.phrase, scene, camera);
    return { graph, image, inputs: { prompt, seed, width, height } };
  }
  const [width, height] = SCENE_SIZES[shot.format];
  return {
    graph,
    image,
    inputs:
      shot.kind === 'tall'
        ? { prompt: tallPrompt(scene), seed, width, height, margin: 48 }
        : { prompt: scenePrompt(product.phrase, scene), seed, width, height, margin: 8 },
  };
}

/** Результат прийшов, але такий, що показувати його не варто. Текст бачить людина. */
class BadResult extends Error {}

/** Перевіряє готовий файл, прибирає з нього граф і кладе в наше сховище. */
async function receive(
  workspaceId: string,
  task: Task,
  result: Uint8Array,
): Promise<{ file: Omit<StoredFile, 'preview'>; cutout: boolean }> {
  const { shot, product, parent } = task;
  if (shot.kind === 'cutout') {
    const photo = await read(workspaceId, product.photoSha256);
    const mask = await readMask(result);
    if (!looksCut(mask)) {
      throw new BadResult(
        'Модель не відділила товар від тла. Спробуй фото на рівному тлі або PNG без тла.',
      );
    }
    return { file: await storeUpload(workspaceId, await cutOut(photo, mask)), cutout: true };
  }

  const origin = keepsProduct(task) ? 'mixed' : 'drawn';
  if (shot.kind === 'clip') {
    const file = await storeUpload(workspaceId, signVideo(result, origin));
    if (file.kind !== 'video') throw new BadResult('ComfyUI віддав не ролик.');
    const [width, height] = CLIP_SIZES[shot.format ?? '4x5'] ?? [null, null];
    return { file: { ...file, width, height }, cutout: false };
  }

  if (!(await isUntouched(await canvasOf(task), result))) {
    throw new BadResult('Товар на картинці не збігся з фото, тож її не прийнято.');
  }
  const picture =
    shot.kind === 'tall'
      ? await evenSeams(result, await read(workspaceId, parent?.sha256))
      : result;
  const file = await storeUpload(workspaceId, await signImage(picture, origin, 'png'));
  const { width, height } = FORMATS[shot.format ?? '4x5'];
  if (file.width !== width || file.height !== height) {
    throw new BadResult('ComfyUI віддав картинку іншого розміру.');
  }
  return { file, cutout: false };
}

/** Новий ключ потрібен кожному новому запуску: старий ComfyUI міг уже використати. */
export const newKey = () => randomUUID();
