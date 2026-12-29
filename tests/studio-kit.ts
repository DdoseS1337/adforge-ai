import { randomUUID } from 'node:crypto';
import { access, readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach } from 'vitest';
import { inWorkspace } from '@/server/db';
import { filePath } from '@/server/media';
import { type Shot, shots } from '@/server/schema';
import { addProduct, judgeShot, listShots, orderScenes, updateProduct } from '@/server/studio';
import { pace, studioIdle } from '@/server/studio-run';
import { drawPlainly, type FakeComfy, productPhoto, startFakeComfy } from './fake-comfy';
import { newWorkspace } from './helpers';

/** Вигаданий сервер ComfyUI на весь файл тестів. Перед кожним тестом він знову порожній. */
export let comfy: FakeComfy;

/** Кожен запуск малює справжні картинки повного розміру, тож кільком поспіль треба час. */
export const SLOW = 30_000;

export function withComfy() {
  beforeAll(async () => {
    comfy = await startFakeComfy();
    pace.askMs = 10;
  });
  afterAll(() => comfy.close());
  beforeEach(() => {
    process.env.COMFY_BASE_URL = comfy.url;
    process.env.COMFY_API_KEY = 'test';
    process.env.COMFY_USD_PER_HOUR = '3,6';
    comfy.reply = async () => {};
    comfy.finish = () => 'done';
    comfy.draw = drawPlainly;
    comfy.submits.length = 0;
    comfy.jobs.length = 0;
  });
}

/** Відтепер застосунок стукає до сервера, якого вже немає. */
export async function loseComfy() {
  const off = await startFakeComfy();
  await off.close();
  process.env.COMFY_BASE_URL = off.url;
}

/** Простір із товаром, який уже вирізано: фото додано без тла. */
export async function studio(changes: { seeThrough?: boolean } = {}) {
  const { id, slug } = await newWorkspace();
  const productId = await addProduct(id, { name: 'Термокружка', photo: await productPhoto() });
  await updateProduct(id, productId, { phrase: 'green travel tumbler', ...changes });
  const order = (order: Partial<Parameters<typeof orderScenes>[1]> = {}) =>
    orderScenes(id, {
      batch: randomUUID(),
      productId,
      scene: 'forest',
      formats: ['4x5'],
      count: 1,
      ideaNo: null,
      ...order,
    });
  return { id, slug, productId, order };
}

/** Простір, у якому є прийнята картинка 4:5. */
export async function studioWithPicture(changes: { seeThrough?: boolean } = {}) {
  const made = await studio(changes);
  await made.order();
  await studioIdle(made.id);
  const [shot] = await listShots(made.id);
  if (!shot) throw new Error('Картинки немає');
  await judgeShot(made.id, shot.id, 'accepted', null);
  return { ...made, pictureId: shot.id };
}

export const rowsOf = (workspaceId: string) =>
  inWorkspace(workspaceId, (tx) => tx.select().from(shots).orderBy(shots.createdAt));

export const change = (workspaceId: string, changes: Partial<Shot>) =>
  inWorkspace(workspaceId, (tx) => tx.update(shots).set(changes));

export const fileOf = (workspaceId: string, sha256: string | null | undefined) =>
  readFile(filePath(workspaceId, sha256 ?? '', 'original'));

export const isStored = (workspaceId: string, sha256: string | null | undefined) =>
  access(filePath(workspaceId, sha256 ?? '', 'original')).then(
    () => true,
    () => false,
  );

/** Яка частка картинки недоторканна для моделі. */
export async function heldShare(image: Buffer) {
  const alpha = await sharp(image).extractChannel('alpha').raw().toBuffer();
  return alpha.filter((value) => value === 255).length / alpha.length;
}
