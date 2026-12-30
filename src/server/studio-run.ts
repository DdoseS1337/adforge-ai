import { readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { and, asc, eq, getTableColumns, inArray, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import sharp from 'sharp';
import { clipPrompt, scenePrompt, tallPrompt } from '@/domain/scenes';
import {
  FORMATS,
  type Format,
  isRemote,
  nextOf,
  OPEN_STATUSES,
  REMOTE_KINDS,
  type RemoteKind,
  type ShotStatus,
} from '@/domain/studio';
import { recordRun } from './budget';
import {
  type Canvas,
  cutOut,
  evenSeams,
  holdProduct,
  isUntouched,
  letGo,
  looksCut,
  markGaps,
  placeProduct,
  readMask,
  show,
  stretchTall,
  toPng,
} from './canvas';
import {
  AlreadySent,
  type ComfyOrder,
  type JobState,
  LostAnswer,
  NotSent,
  readJob,
  sendJob,
  stopJob,
  Unreachable,
} from './comfy';
import { inWorkspace } from './db';
import { UserError } from './errors';
import { startFilm, stopFilm } from './film/run';
import { type GraphName, graphVersion } from './graphs';
import { filePath, type StoredFile, storeCover, storeUpload } from './media';
import { type Origin, signImage, signVideo } from './provenance';
import { move, newKey } from './queue';
import { type Product, products, type Shot, shots } from './schema';
import { finishClip, framesOf, requireFfmpeg } from './video';

/**
 * Черга студії. Усе важливе лежить у таблиці shots, а цей цикл лише веде рядки від «у черзі» до
 * «готово», тож після перезапуску застосунку він підхоплює роботу з того місця, де спинився.
 * Картинки малює ComfyUI, а ролики за сценаріями застосунок збирає сам: src/server/film/run.ts.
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
/** Стільки секунд просить граф ролика. */
const CLIP_SECONDS = 5;

/**
 * Власний сервер не каже, скільки тривала робота, тож міряємо самі: від миті, коли вона ще точно
 * не почалася. Після довгої тиші (компʼютер спав, звʼязок зник) міряти вже нема від чого.
 */
type Clock = { from: number; heard: number };
const SILENCE_MS = 60_000;

type Task = { shot: Shot; product: Product; parent: Shot | null };

const GRAPH_OF: Record<RemoteKind, GraphName> = {
  cutout: 'cutout',
  scene: 'scene',
  tall: 'scene',
  clip: 'clip',
};
function graphOf({ kind }: Shot): GraphName {
  if (isRemote(kind)) return GRAPH_OF[kind];
  throw new Error(`Для «${kind}» графа немає: це робить сам застосунок`);
}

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

/**
 * Спершу картинки: вони вдесятеро дешевші за відео, і людина раніше бачить, що вийшло. Потім
 * відео, а в кінці ролики: вони чекають на свої кадри.
 */
const TURN = sql`case ${shots.kind} when 'film' then 2 when 'clip' then 1 else 0 end`;

function openTasks(workspaceId: string, limit = 50): Promise<Task[]> {
  return inWorkspace(workspaceId, (tx) =>
    tx
      .select({ shot: getTableColumns(shots), product: products, parent: parents })
      .from(shots)
      .innerJoin(products, eq(products.id, shots.productId))
      .leftJoin(parents, eq(parents.id, shots.parentId))
      .where(inArray(shots.status, [...OPEN_STATUSES]))
      .orderBy(asc(TURN), asc(shots.createdAt), asc(shots.key))
      .limit(limit),
  );
}

async function work(workspaceId: string) {
  const clocks = new Map<string, Clock>();
  for (;;) {
    const open = await openTasks(workspaceId);
    if (open.length === 0) return;
    startFilm(
      workspaceId,
      open.map(({ shot }) => shot),
    );
    const tasks = open.filter(({ shot }) => isRemote(shot.kind));
    const running = tasks.filter(({ shot }) => shot.status === 'running');
    await Promise.all(running.map((task) => watch(workspaceId, task, clocks)));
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
    for (const task of next) await send(workspaceId, task, clocks);
    await sleep(pace.askMs);
  }
}

/** Скільки секунд триває робота. null: не знаємо, коли вона почалася. */
export function timeOf(clocks: Map<string, Clock>, id: string, queued: boolean): number | null {
  const now = Date.now();
  const clock = clocks.get(id);
  if (queued) clocks.set(id, { from: now, heard: now });
  if (queued || !clock) return null;
  if (now - clock.heard > SILENCE_MS) {
    clocks.delete(id);
    return null;
  }
  clock.heard = now;
  return (now - clock.from) / 1000;
}

const LOST =
  'Відповідь ComfyUI загубилася: робота могла запуститися. Перевір чергу на сервері, перш ніж повторювати.';

async function send(workspaceId: string, task: Task, clocks: Map<string, Clock>) {
  const { shot } = task;
  const sends = shot.sends + 1;
  const finish = (status: ShotStatus, error: string) =>
    move(workspaceId, shot.id, ['sending'], { status, error });

  let order: ComfyOrder;
  try {
    order = await orderOf(task);
  } catch (error) {
    const known = error instanceof UserError;
    if (!known) console.error(error);
    await move(workspaceId, shot.id, ['waiting', 'sending'], {
      status: 'failed',
      error: known ? error.message : 'Не вдалося підготувати картинку для моделі.',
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
    const sent = { remoteId: await sendJob(order, shot.key), sentAt: new Date() };
    const started = await move(workspaceId, shot.id, ['sending'], {
      status: 'running',
      error: null,
      ...sent,
    });
    timeOf(clocks, shot.id, true);
    // Доки робота йшла до ComfyUI, її тут уже зупинили.
    if (!started) await halt({ ...shot, ...sent });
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

/** Спиняє роботу, яку в нас уже скасовано. */
export async function halt(shot: Shot) {
  const { id, workspaceId, kind, remoteId, sentAt } = shot;
  if (kind === 'film') return stopFilm(id);
  // Номера ще немає: робота саме надсилається, і спинить її той, хто надсилає.
  if (!remoteId) return;
  const begun = await stopJob(remoteId).catch(() => null);
  if (begun === false) return;
  await inWorkspace(workspaceId, async (tx) => {
    if (begun) {
      await recordRun(tx, shot, null);
      return;
    }
    // Чи спинилася робота, невідомо: людина спитає про неї ще раз або прибере.
    const error = 'ComfyUI не відповів, тож робота могла й не зупинитися.';
    await tx
      .update(shots)
      .set({ status: 'unknown', error, remoteId, sentAt })
      .where(eq(shots.id, id));
  });
}

/** Сервер вимкнено: решта черги чекала б його марно, тож кажемо про це одразу. */
async function failWaiting(workspaceId: string, error: string) {
  await inWorkspace(workspaceId, (tx) =>
    tx
      .update(shots)
      .set({ status: 'failed', error })
      .where(and(eq(shots.status, 'waiting'), inArray(shots.kind, [...REMOTE_KINDS]))),
  );
}

const GONE = 'ComfyUI про цю роботу вже не знає: сервер перезапустили або файл стерто.';

async function watch(workspaceId: string, task: Task, clocks: Map<string, Clock>) {
  const { shot } = task;
  let state: JobState | null = null;
  try {
    state = await readJob(graphOf(shot), shot.remoteId ?? '');
  } catch {
    // Звʼязок міг зникнути на хвилину, а робота триває: питаємо далі.
  }
  const measured = state && timeOf(clocks, shot.id, state.status === 'queued');
  if (state?.status === 'done') {
    const end = await ending(workspaceId, task, state.file);
    return finish(workspaceId, shot, state.seconds ?? measured, end);
  }
  if (state?.status === 'failed') {
    const { seconds, error } = state;
    return finish(workspaceId, shot, seconds ?? measured, { status: 'failed', error });
  }
  if (state?.status === 'canceled') {
    return finish(workspaceId, shot, state.seconds ?? measured, { status: 'canceled' });
  }
  if (state?.status === 'gone') {
    return move(workspaceId, shot.id, ['running'], { status: 'failed', error: GONE });
  }
  if (Date.now() - (shot.sentAt?.getTime() ?? 0) > pace.giveUpMs) {
    return move(workspaceId, shot.id, ['running'], {
      status: 'unknown',
      error: 'ComfyUI пів години не віддає результату. Можна спитати ще раз.',
    });
  }
}

type Ending = Partial<Shot> & { status: ShotStatus };

/** Готова робота закінчується файлом або причиною, чому він не підійшов. */
async function ending(workspaceId: string, task: Task, result: Uint8Array): Promise<Ending> {
  try {
    const { sha256, mime, bytes, width, height } = await receive(workspaceId, task, result);
    return { status: 'done', error: null, sha256, mime, bytes, width, height };
  } catch (error) {
    if (error instanceof UserError) return { status: 'failed', error: error.message };
    console.error(error);
    return { status: 'failed', error: 'Файл від ComfyUI не вдалося прочитати.' };
  }
}

/**
 * Новий стан файла й запис у журнал витрат зберігаються лише разом. Кадр сценарію одразу йде
 * далі, до готового ролика 9:16: гроші на весь цей шлях відкладено, коли сценарій запускали.
 */
async function finish(workspaceId: string, shot: Shot, measured: number | null, end: Ending) {
  await inWorkspace(workspaceId, async (tx) => {
    const run = await recordRun(tx, shot, measured);
    const [finished] = await tx
      .update(shots)
      .set(end.status === 'done' ? { ...end, ...run } : end)
      .where(and(eq(shots.id, shot.id), eq(shots.status, 'running')))
      .returning({ id: shots.id });
    const next = finished && end.status === 'done' && shot.scriptId ? nextOf(shot.kind) : null;
    if (next) {
      const { productId, ideaId, scriptId, scriptShot, recipe, seed } = shot;
      const { scene, thing } = recipe;
      await tx.insert(shots).values({
        ...{ workspaceId, productId, ideaId, scriptId, scriptShot, seed },
        parentId: shot.id,
        kind: next,
        format: '9x16',
        recipe: { scene, thing, camera: 'still' },
        key: newKey(),
      });
    }
    if (shot.kind === 'cutout' && end.sha256) {
      await tx
        .update(products)
        .set({ cutoutSha256: end.sha256 })
        .where(eq(products.id, shot.productId));
    }
  });
}

const read = (workspaceId: string, sha256: string | null | undefined) => {
  if (!sha256) throw new Error('Немає файла, з якого робити далі');
  return readFile(filePath(workspaceId, sha256, 'original'));
};

/** Чи лишається товар справжніми пікселями з фото, чи його разом зі сценою малює модель. */
export const originOf = ({ recipe }: Shot, { seeThrough }: Product): Origin =>
  seeThrough || recipe.camera === 'moving' ? 'drawn' : 'mixed';
const keepsProduct = ({ shot, product }: Task) => originOf(shot, product) === 'mixed';

/** Картинка, яку побачить модель, разом з тим, чого їй не можна чіпати. */
async function canvasOf(task: Task): Promise<Canvas> {
  const { shot, product, parent } = task;
  if (shot.kind === 'tall') return stretchTall(await read(shot.workspaceId, parent?.sha256));

  const cutout = await read(shot.workspaceId, shot.recipe.thing?.sha256 ?? product.cutoutSha256);
  const format = parent?.format ?? shot.format ?? '4x5';
  const placed = await placeProduct(cutout, format, shot.recipe.scene?.view);
  if (shot.kind === 'scene') return keepsProduct(task) ? placed : letGo(placed);

  const held = await holdProduct(await read(shot.workspaceId, parent?.sha256), placed);
  return keepsProduct(task) ? held : letGo(held);
}

async function orderOf(task: Task): Promise<ComfyOrder> {
  const { shot, product } = task;
  const graph = graphOf(shot);
  if (shot.kind === 'cutout') {
    const photo = await read(shot.workspaceId, product.photoSha256);
    return { graph, image: await sharp(photo).removeAlpha().png().toBuffer(), inputs: {} };
  }

  const { scene, thing, camera = 'still' } = shot.recipe;
  if (!scene || !shot.format) throw new Error('У замовленні немає сцени або формату');
  const phrase = thing?.phrase ?? product.phrase;
  // Без FFmpeg ролик не доробити: краще дізнатися про це, доки за нього не заплачено.
  if (shot.kind === 'clip') await requireFfmpeg();
  const canvas = await canvasOf(task);
  const image = await toPng(shot.kind === 'clip' ? markGaps(canvas) : canvas);
  const { seed } = shot;
  if (shot.kind === 'clip') {
    const size = CLIP_SIZES[shot.format];
    if (!size) throw new Error(`Роликів ${shot.format} студія не робить`);
    const [width, height] = size;
    // Товар і так стоїть на місці, а назва шкодить: модель домальовувала за нею те, чого на фото немає.
    const prompt = clipPrompt(keepsProduct(task) ? 'product' : phrase, scene, camera);
    return { graph, image, inputs: { prompt, seed, width, height } };
  }
  const [width, height] = SCENE_SIZES[shot.format];
  return {
    graph,
    image,
    inputs:
      shot.kind === 'tall'
        ? { prompt: tallPrompt(scene), seed, width, height, margin: 48 }
        : { prompt: scenePrompt(phrase, scene, shot.format), seed, width, height, margin: 8 },
  };
}

/** Перевіряє готовий файл, прибирає з нього граф і кладе в наше сховище. */
async function receive(
  workspaceId: string,
  task: Task,
  result: Uint8Array,
): Promise<Omit<StoredFile, 'preview'>> {
  const { shot, product, parent } = task;
  if (shot.kind === 'cutout') {
    const photo = await read(workspaceId, product.photoSha256);
    const mask = await readMask(result);
    if (!looksCut(mask)) {
      throw new UserError(
        'Модель не відділила товар від тла. Спробуй фото на рівному тлі або PNG без тла.',
      );
    }
    return storeUpload(workspaceId, await cutOut(photo, mask));
  }

  const origin = originOf(shot, product);
  const format = shot.format ?? '4x5';
  if (shot.kind === 'clip') {
    const held = keepsProduct(task) ? await canvasOf(task) : null;
    return storeClip(workspaceId, result, { format, origin, held });
  }

  if (!(await isUntouched(await canvasOf(task), result))) {
    throw new UserError('Товар на картинці не збігся з фото, тож її не прийнято.');
  }
  const picture =
    shot.kind === 'tall'
      ? await evenSeams(result, await read(workspaceId, parent?.sha256))
      : result;
  const file = await storeUpload(workspaceId, await signImage(picture, origin, 'png'));
  const { width, height } = FORMATS[format];
  if (file.width !== width || file.height !== height) {
    throw new UserError('ComfyUI віддав картинку іншого розміру.');
  }
  return file;
}

/** Доробляє ролик моделі й кладе в сховище разом з обкладинкою. */
export async function storeClip(
  workspaceId: string,
  result: Uint8Array,
  /** held: прийнята картинка, з якої на кожен кадр повертаємо справжній товар. */
  { format, origin, held }: { format: Format; origin: Origin; held: Canvas | null },
): Promise<StoredFile> {
  const { video, seconds } = await finishClip(result, format, held);
  if (Math.abs(seconds - CLIP_SECONDS) > 0.5) {
    const actual = seconds.toFixed(1).replace('.', ',');
    throw new UserError(`Ролик вийшов на ${actual} с замість ${CLIP_SECONDS}.`);
  }
  const file = await storeUpload(workspaceId, signVideo(video, origin));
  const [first] = await framesOf(video, format);
  if (first) await storeCover(workspaceId, file.sha256, await show(first));
  const { width, height } = FORMATS[format];
  return { ...file, width, height };
}
