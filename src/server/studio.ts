import { randomInt } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { and, asc, desc, eq, inArray, ne, sql } from 'drizzle-orm';
import sharp from 'sharp';
import { adCode } from '@/domain/codes';
import { isSceneKey, SCENES } from '@/domain/scenes';
import {
  type AdText,
  type Camera,
  type FirstFormat,
  type Format,
  isOpen,
  MAX_SHOTS_AT_ONCE,
  OPEN_STATUSES,
  type Recipe,
  type RejectReason,
  type Scene,
  type ShotKind,
  type ShotStatus,
  TYPICAL_SECONDS,
} from '@/domain/studio';
import { layoutAd } from './ad-text';
import { findForeign, isUsed } from './ads';
import { cutOut, maskInside } from './canvas';
import { engineOf, stopJob } from './comfy';
import { inWorkspace, type Tx } from './db';
import { describeProduct } from './describe';
import { databaseCode, UserError } from './errors';
import { deleteFiles, filePath, imageForModel, MediaError, storeUpload } from './media';
import { signImage } from './provenance';
import { ideas, type Product, products, type Shot, scenes, shots } from './schema';
import { CLIP_SIZES, newKey, wakeStudio } from './studio-run';

export type ProductCard = Omit<Product, 'workspaceId'> & {
  /** Останнє вирізання тла: поки товар не вирізано, видно, на чому спинилося. */
  cutting: { status: ShotStatus; error: string | null } | null;
};

export function listProducts(workspaceId: string): Promise<ProductCard[]> {
  return inWorkspace(workspaceId, async (tx) => {
    const rows = await tx.select().from(products).orderBy(asc(products.createdAt));
    const cuts = await tx
      .selectDistinctOn([shots.productId], {
        productId: shots.productId,
        status: shots.status,
        error: shots.error,
      })
      .from(shots)
      .where(eq(shots.kind, 'cutout'))
      .orderBy(shots.productId, desc(shots.createdAt));
    const cuttingOf = new Map(cuts.map(({ productId, ...cutting }) => [productId, cutting]));
    return rows.map(({ workspaceId: _, ...product }) => ({
      ...product,
      cutting: cuttingOf.get(product.id) ?? null,
    }));
  });
}

const SMALLEST_SIDE = 600;
const LARGEST_SIDE = 2400;

/** Повертає фото рівно й у розумному розмірі: модель і так зменшить його до тисячі пікселів. */
async function readPhoto(bytes: Uint8Array): Promise<Buffer> {
  try {
    const image = sharp(bytes, { limitInputPixels: 80_000_000 }).autoOrient();
    const { autoOrient, hasAlpha } = await image.metadata();
    if (Math.max(autoOrient.width, autoOrient.height) < SMALLEST_SIDE) {
      throw new MediaError(
        `Фото замале: довша сторона має бути від ${SMALLEST_SIDE} пікселів, інакше товар вийде розмитим.`,
      );
    }
    const photo = image
      .resize(LARGEST_SIDE, LARGEST_SIDE, { fit: 'inside', withoutEnlargement: true })
      .toColourspace('srgb');
    return await (hasAlpha
      ? photo.png()
      : photo.jpeg({ quality: 95, chromaSubsampling: '4:4:4' })
    ).toBuffer();
  } catch (error) {
    if (error instanceof MediaError) throw error;
    throw new MediaError('Не вдалося прочитати фото. Підходять JPEG, PNG, WebP та AVIF.');
  }
}

/** Стирає файли, на які більше ніщо не посилається. */
async function dropUnused(workspaceId: string, files: (string | null)[]) {
  const unused = await inWorkspace(workspaceId, async (tx) => {
    const found: string[] = [];
    for (const sha256 of new Set(files)) {
      if (sha256 && !(await isUsed(tx, sha256))) found.push(sha256);
    }
    return found;
  });
  await Promise.all(unused.map((sha256) => deleteFiles(workspaceId, sha256)));
}

/**
 * Додає товар. Чужу рекламу з дошки сюди не пропускаємо: права на неї не наші, тож у генерацію
 * вона не потрапляє навіть випадково.
 */
export async function addProduct(
  workspaceId: string,
  input: { name: string; photo: Uint8Array },
): Promise<string> {
  const photo = await readPhoto(input.photo);
  const file = await storeUpload(workspaceId, photo);
  const mask = await maskInside(photo);
  const cutout = mask && (await storeUpload(workspaceId, await cutOut(photo, mask)));
  try {
    const id = await inWorkspace(workspaceId, async (tx) => {
      const foreign = file.preview && (await findForeign(tx, file.preview));
      if (foreign) {
        throw new UserError(
          `Ця картинка вже є на дошці як чужа реклама ${adCode(foreign)}. Для студії потрібне власне фото товару.`,
        );
      }
      const [product] = await tx
        .insert(products)
        .values({
          workspaceId,
          name: input.name,
          photoSha256: file.sha256,
          photoMime: file.mime,
          cutoutSha256: cutout?.sha256 ?? null,
        })
        .returning({ id: products.id });
      if (!product) throw new Error('Товар не зберігся');
      if (!cutout && engineOf()) await place(tx, workspaceId, newKey(), [cutting(product.id)]);
      return product.id;
    });
    if (!cutout) wakeStudio(workspaceId);
    return id;
  } catch (error) {
    await dropUnused(workspaceId, [file.sha256, cutout?.sha256 ?? null]);
    if (databaseCode(error) === '23505') throw new UserError('Товар із цим фото вже є в студії.');
    throw error;
  }
}

const BUSY = 'Студія ще малює цей товар. Дочекайся або натисни «Зупинити».';

/** Що саме студія зараз робить із товаром. */
async function openKinds(tx: Tx, productId: string): Promise<ShotKind[]> {
  const rows = await tx
    .select({ kind: shots.kind })
    .from(shots)
    .where(and(eq(shots.productId, productId), inArray(shots.status, [...OPEN_STATUSES])));
  return rows.map(({ kind }) => kind);
}

/** Готову картинку звіряємо з вирізаним товаром, тож доки вона малюється, міняти його не можна. */
const isDrawn = (kinds: ShotKind[]) => kinds.some((kind) => kind !== 'cutout');

export type ProductChanges = Partial<Pick<Product, 'name' | 'phrase' | 'seeThrough' | 'warning'>>;

async function changeProduct(tx: Tx, product: Product, changes: ProductChanges) {
  const { seeThrough = product.seeThrough } = changes;
  if (seeThrough !== product.seeThrough && isDrawn(await openKinds(tx, product.id))) {
    throw new UserError(BUSY);
  }
  await tx.update(products).set(changes).where(eq(products.id, product.id));
}

export async function updateProduct(workspaceId: string, id: string, changes: ProductChanges) {
  await inWorkspace(workspaceId, async (tx) => changeProduct(tx, await productOf(tx, id), changes));
}

/** Питає Claude, як назвати товар моделі. Те, що людина тим часом вписала сама, лишається. */
export async function describeAgain(workspaceId: string, id: string) {
  const before = await inWorkspace(workspaceId, (tx) => productOf(tx, id));
  const words = await describeProduct(await imageForModel(workspaceId, before.photoSha256));
  await inWorkspace(workspaceId, async (tx) => {
    const product = await productOf(tx, id);
    const { warning } = words;
    await changeProduct(tx, product, product.phrase === before.phrase ? words : { warning });
  });
}

/** Вирізає тло ще раз: спершу могло не бути сервера або модель не впоралася. */
export async function cutProduct(workspaceId: string, id: string) {
  requireEngine();
  await inWorkspace(workspaceId, async (tx) => {
    const kinds = await openKinds(tx, id);
    if (isDrawn(kinds)) throw new UserError(BUSY);
    if (kinds.length === 0) await place(tx, workspaceId, newKey(), [cutting(id)]);
  });
  wakeStudio(workspaceId);
}

export async function deleteProduct(workspaceId: string, id: string) {
  const files = await inWorkspace(workspaceId, async (tx) => {
    if ((await openKinds(tx, id)).length > 0) throw new UserError(BUSY);
    const made = await tx
      .select({ sha256: shots.sha256 })
      .from(shots)
      .where(eq(shots.productId, id));
    const [product] = await tx.delete(products).where(eq(products.id, id)).returning();
    return [
      ...made.map(({ sha256 }) => sha256),
      product?.photoSha256 ?? null,
      product?.cutoutSha256 ?? null,
    ];
  });
  await dropUnused(workspaceId, files);
}

export type OwnScene = { id: string; scene: Scene };

export function listScenes(workspaceId: string): Promise<OwnScene[]> {
  return inWorkspace(workspaceId, (tx) =>
    tx.select({ id: scenes.id, scene: scenes.words }).from(scenes).orderBy(asc(scenes.createdAt)),
  );
}

export function addScene(workspaceId: string, words: Scene): Promise<string> {
  return inWorkspace(workspaceId, async (tx) => {
    const [scene] = await tx
      .insert(scenes)
      .values({ workspaceId, words })
      .returning({ id: scenes.id });
    if (!scene) throw new Error('Сцена не збереглася');
    return scene.id;
  });
}

/** Уже намальоване не зміниться: опис сцени збережено в кожному файлі. */
export async function deleteScene(workspaceId: string, id: string) {
  await inWorkspace(workspaceId, (tx) => tx.delete(scenes).where(eq(scenes.id, id)));
}

async function sceneOf(tx: Tx, key: string): Promise<Scene> {
  if (isSceneKey(key)) return SCENES[key];
  const [found] = await tx.select().from(scenes).where(eq(scenes.id, key)).limit(1);
  if (!found) throw new UserError('Такої сцени вже немає. Обери іншу.');
  return found.words;
}

function requireEngine() {
  if (!engineOf()) throw new UserError('Спершу підключи ComfyUI: без нього малювати нема чим.');
}

type Draft = Pick<Shot, 'kind' | 'productId'> &
  Partial<Pick<Shot, 'ideaId' | 'parentId' | 'format' | 'recipe'>>;

const cutting = (productId: string): Draft => ({ kind: 'cutout', productId });

/**
 * Ставить роботи в чергу. Номер партії приходить від сторінки, тож подвійний натиск або повторно
 * надісланий запит другої партії не створить: такі ключі в базі вже є.
 */
async function place(tx: Tx, workspaceId: string, batch: string, drafts: Draft[]) {
  await tx
    .insert(shots)
    .values(
      drafts.map((draft, index) => ({
        ...draft,
        workspaceId,
        key: `${batch}:${index}`,
        seed: randomInt(2 ** 31),
      })),
    )
    .onConflictDoNothing({ target: [shots.workspaceId, shots.key] });
}

export async function orderScenes(
  workspaceId: string,
  order: {
    batch: string;
    productId: string;
    scene: string;
    formats: FirstFormat[];
    count: number;
    ideaNo: number | null;
  },
) {
  requireEngine();
  const { formats, count, ideaNo } = order;
  if (formats.length * count > MAX_SHOTS_AT_ONCE) {
    throw new UserError(`За один раз студія малює до ${MAX_SHOTS_AT_ONCE} файлів.`);
  }
  await inWorkspace(workspaceId, async (tx) => {
    const [product] = await tx
      .select()
      .from(products)
      .where(eq(products.id, order.productId))
      .limit(1);
    if (!product) throw new UserError('Такого товару вже немає.');
    if (!product.cutoutSha256) throw new UserError('Тло цього товару ще не вирізано.');
    if (!product.phrase) throw new UserError('Впиши, як назвати товар моделі, кількома словами.');
    const scene = await sceneOf(tx, order.scene);
    const idea = ideaNo === null ? null : await startIdea(tx, ideaNo);
    await place(
      tx,
      workspaceId,
      order.batch,
      formats.flatMap((format) =>
        Array.from({ length: count }, () => ({
          kind: 'scene' as const,
          productId: product.id,
          ideaId: idea,
          format,
          recipe: { scene },
        })),
      ),
    );
  });
  wakeStudio(workspaceId);
}

/** Ідею, за якою почали малювати, далі видно серед тих, що в роботі. */
async function startIdea(tx: Tx, no: number): Promise<string> {
  const [idea] = await tx.select().from(ideas).where(eq(ideas.no, no)).limit(1);
  if (!idea) throw new UserError('Такої ідеї вже немає.');
  if (idea.status === 'new') {
    await tx.update(ideas).set({ status: 'making' }).where(eq(ideas.id, idea.id));
  }
  return idea.id;
}

async function shotById(tx: Tx, id: string): Promise<Shot> {
  const [shot] = await tx.select().from(shots).where(eq(shots.id, id)).limit(1);
  if (!shot) throw new UserError('Цього файла вже немає.');
  return shot;
}

/** Далі йдуть лише прийняті картинки: платити за продовження браку немає сенсу. */
async function acceptedPicture(tx: Tx, id: string): Promise<Shot & { sha256: string }> {
  const shot = await shotById(tx, id);
  const { sha256 } = shot;
  if (!sha256 || shot.verdict !== 'accepted' || !['scene', 'tall'].includes(shot.kind)) {
    throw new UserError('Спершу прийми картинку.');
  }
  return { ...shot, sha256 };
}

/** Домалювати прийняту картинку 4:5 до 9:16. */
export async function orderTall(
  workspaceId: string,
  order: { batch: string; parentId: string; count: number },
) {
  await orderNext(workspaceId, order, (parent) => {
    if (parent.format !== '4x5') throw new UserError('До 9:16 домальовуємо лише картинку 4:5.');
    return { kind: 'tall', format: '9x16', recipe: { scene: parent.recipe.scene } };
  });
}

/** Оживити прийняту картинку. */
export async function orderClip(
  workspaceId: string,
  order: { batch: string; parentId: string; count: number; camera: Camera },
) {
  const { camera } = order;
  await orderNext(workspaceId, order, ({ format, recipe }) => {
    if (!format || !CLIP_SIZES[format]) {
      throw new UserError('Ролик робимо з картинки 4:5 або 9:16.');
    }
    return { kind: 'clip', format, recipe: { scene: recipe.scene, camera } };
  });
}

async function orderNext(
  workspaceId: string,
  order: { batch: string; parentId: string; count: number },
  draftOf: (parent: Shot) => Pick<Draft, 'kind' | 'format' | 'recipe'>,
) {
  requireEngine();
  await inWorkspace(workspaceId, async (tx) => {
    const parent = await acceptedPicture(tx, order.parentId);
    const { productId, ideaId, id: parentId } = parent;
    const draft: Draft = { ...draftOf(parent), productId, ideaId, parentId };
    await place(
      tx,
      workspaceId,
      order.batch,
      Array.from({ length: order.count }, () => draft),
    );
  });
  wakeStudio(workspaceId);
}

/** Картинка з текстом без збереження: щоб підібрати слова, дивлячись на результат. */
export async function previewAd(
  workspaceId: string,
  parentId: string,
  text: AdText,
): Promise<{ parent: Shot; product: Product; image: Buffer }> {
  const { parent, product } = await inWorkspace(workspaceId, async (tx) => {
    const picture = await acceptedPicture(tx, parentId);
    return { parent: picture, product: await productOf(tx, picture.productId) };
  });
  if (!product.cutoutSha256) throw new UserError('Тло цього товару ще не вирізано.');
  const [picture, cutout] = await Promise.all(
    [parent.sha256, product.cutoutSha256].map((sha256) =>
      readFile(filePath(workspaceId, sha256, 'original')),
    ),
  );
  if (!picture || !cutout) throw new Error('Файлів картинки немає');
  const { image } = await layoutAd(picture, cutout, parent.format ?? '4x5', text);
  return { parent, product, image };
}

/** Зберігає рекламу з текстом. Її не схвалюють окремо: людина щойно бачила саме цей вигляд. */
export async function saveAd(
  workspaceId: string,
  order: { batch: string; parentId: string; text: AdText },
): Promise<string> {
  const { parent, product, image } = await previewAd(workspaceId, order.parentId, order.text);
  const origin = product.seeThrough ? 'drawn' : 'mixed';
  const file = await storeUpload(workspaceId, await signImage(image, origin, 'jpeg'));
  const { sha256, mime, bytes, width, height } = file;
  return inWorkspace(workspaceId, async (tx) => {
    const { productId, ideaId, id: parentId, format } = parent;
    const key = `${order.batch}:0`;
    await tx
      .insert(shots)
      .values({
        workspaceId,
        kind: 'ad',
        productId,
        ideaId,
        parentId,
        format,
        recipe: { scene: parent.recipe.scene, text: order.text },
        seed: 0,
        key,
        status: 'done',
        verdict: 'accepted',
        sha256,
        mime,
        bytes,
        width,
        height,
      })
      .onConflictDoNothing({ target: [shots.workspaceId, shots.key] });
    const [saved] = await tx.select({ id: shots.id }).from(shots).where(eq(shots.key, key));
    if (!saved) throw new Error('Реклама не збереглася');
    return saved.id;
  });
}

async function productOf(tx: Tx, id: string): Promise<Product> {
  const [product] = await tx.select().from(products).where(eq(products.id, id)).limit(1);
  if (!product) throw new UserError('Такого товару вже немає.');
  return product;
}

/** Рішення людини. null повертає файл на розгляд. */
export async function judgeShot(
  workspaceId: string,
  id: string,
  verdict: 'accepted' | 'rejected' | null,
  reason: RejectReason | null,
) {
  await inWorkspace(workspaceId, (tx) =>
    tx
      .update(shots)
      .set({ verdict, reason: verdict === 'rejected' ? reason : null })
      .where(and(eq(shots.id, id), eq(shots.status, 'done'))),
  );
}

/**
 * Повторює те, що не вийшло. Якщо ComfyUI роботу взяв, але замовк, спершу питаємо про неї ще раз,
 * а новий запуск робимо лише тоді, коли питати нема про що.
 */
export async function retryShots(workspaceId: string, ids: string[]) {
  requireEngine();
  await inWorkspace(workspaceId, async (tx) => {
    const rows = await tx
      .select()
      .from(shots)
      .where(and(inArray(shots.id, ids), inArray(shots.status, ['failed', 'unknown'])));
    for (const { id, status, remoteId } of rows) {
      const askAgain = status === 'unknown' && remoteId !== null;
      await tx
        .update(shots)
        .set(
          askAgain
            ? { status: 'running', sentAt: new Date(), error: null }
            : { status: 'waiting', key: newKey(), sends: 0, remoteId: null, error: null },
        )
        .where(eq(shots.id, id));
    }
  });
  wakeStudio(workspaceId);
}

/** Прибирає те, що не вийшло: файлів у таких рядків немає. */
export async function dropBroken(workspaceId: string, ids: string[]) {
  await inWorkspace(workspaceId, (tx) =>
    tx
      .delete(shots)
      .where(and(inArray(shots.id, ids), inArray(shots.status, ['failed', 'unknown']))),
  );
}

/** Ще один варіант того самого замовлення: інше зерно, решта без змін. */
export async function repeatShot(workspaceId: string, id: string, batch: string) {
  requireEngine();
  await inWorkspace(workspaceId, async (tx) => {
    const { kind, productId, ideaId, parentId, format, recipe } = await shotById(tx, id);
    if (kind === 'ad' || kind === 'cutout') throw new UserError('Цей файл повторити не можна.');
    await place(tx, workspaceId, batch, [{ kind, productId, ideaId, parentId, format, recipe }]);
  });
  wakeStudio(workspaceId);
}

/**
 * Зупиняє все, що ще не готове. Спершу пишемо це в себе: роботу, яка чекала в черзі, власний ComfyUI
 * просто забуває, і без цього вона виглядала б як невдала.
 */
export async function stopShots(workspaceId: string) {
  const open = await inWorkspace(workspaceId, async (tx) => {
    const rows = await tx
      .select({ id: shots.id, remoteId: shots.remoteId })
      .from(shots)
      .where(inArray(shots.status, [...OPEN_STATUSES]))
      .for('update');
    const ids = rows.map(({ id }) => id);
    await tx.update(shots).set({ status: 'canceled' }).where(inArray(shots.id, ids));
    return rows;
  });
  await Promise.all(
    open.map(async ({ id, remoteId }) => {
      if (!remoteId) return;
      try {
        await stopJob(remoteId);
      } catch {
        // Чи спинилася робота, невідомо: людина спитає про неї ще раз або прибере.
        const error = 'ComfyUI не відповів, тож робота могла й не зупинитися.';
        await inWorkspace(workspaceId, (tx) =>
          tx.update(shots).set({ status: 'unknown', error }).where(eq(shots.id, id)),
        );
      }
    }),
  );
}

export async function deleteShot(workspaceId: string, id: string) {
  const sha256 = await inWorkspace(workspaceId, async (tx) => {
    const shot = await shotById(tx, id);
    if (isOpen(shot.status)) throw new UserError('Цей файл ще малюється.');
    const [child] = await tx
      .select({ id: shots.id })
      .from(shots)
      .where(eq(shots.parentId, id))
      .limit(1);
    if (child) throw new UserError('З цієї картинки вже зроблено інші файли. Спершу видали їх.');
    await tx.delete(shots).where(eq(shots.id, id));
    return shot.sha256;
  });
  await dropUnused(workspaceId, [sha256]);
}

export type ShotCard = {
  id: string;
  kind: ShotKind;
  format: Format;
  status: ShotStatus;
  error: string | null;
  verdict: 'accepted' | 'rejected' | null;
  reason: RejectReason | null;
  recipe: Recipe;
  mime: string | null;
  seconds: number | null;
  costMicroUsd: number | null;
  remoteId: string | null;
  graph: string | null;
  seed: number;
  prompt: string | null;
  parentId: string | null;
  createdAt: Date;
  product: { id: string; name: string; seeThrough: boolean; photoSha256: string };
  idea: { no: number; title: string } | null;
};

/** Усі файли студії, крім зупинених. Вирізані товари видно в самих товарах. */
export function listShots(workspaceId: string): Promise<ShotCard[]> {
  return inWorkspace(workspaceId, async (tx) => {
    const rows = await tx
      .select({ shot: shots, product: products, idea: { no: ideas.no, title: ideas.title } })
      .from(shots)
      .innerJoin(products, eq(products.id, shots.productId))
      .leftJoin(ideas, eq(ideas.id, shots.ideaId))
      .where(and(ne(shots.kind, 'cutout'), ne(shots.status, 'canceled')))
      .orderBy(desc(shots.createdAt), asc(shots.key));
    return rows.map(({ shot, product, idea }) => ({
      ...shot,
      format: shot.format ?? '4x5',
      product: {
        id: product.id,
        name: product.name,
        seeThrough: product.seeThrough,
        photoSha256: product.photoSha256,
      },
      idea,
    }));
  });
}

export type Measured = {
  /** Скільки секунд зазвичай іде на один файл кожного виду. */
  seconds: typeof TYPICAL_SECONDS;
  /** Скільки витрачено за останні 30 днів, у мільйонних долара. */
  spentMicroUsd: number;
};

/** Власні заміри, а доки їх менше трьох, то цифри з проби. */
export async function measure(workspaceId: string): Promise<Measured> {
  const { rows } = await inWorkspace(workspaceId, (tx) =>
    tx.execute<{
      kind: keyof typeof TYPICAL_SECONDS;
      seconds: number;
      count: number;
      spent: number;
    }>(sql`
      select kind,
        percentile_cont(0.5) within group (order by seconds) as seconds,
        count(seconds)::int as count,
        coalesce(sum(cost_micro_usd), 0)::float8 as spent
      from shots
      where kind <> 'ad' and created_at > now() - interval '30 days'
      group by kind
    `),
  );
  const seconds = { ...TYPICAL_SECONDS };
  for (const row of rows) if (row.count >= 3) seconds[row.kind] = row.seconds;
  return { seconds, spentMicroUsd: rows.reduce((sum, { spent }) => sum + spent, 0) };
}

/** Файл студії разом із тим, що треба для його назви. */
export function findShot(workspaceId: string, id: string) {
  return inWorkspace(workspaceId, async (tx) => {
    const [found] = await tx
      .select({
        id: shots.id,
        sha256: shots.sha256,
        mime: shots.mime,
        format: shots.format,
        product: products.name,
        ideaNo: ideas.no,
      })
      .from(shots)
      .innerJoin(products, eq(products.id, shots.productId))
      .leftJoin(ideas, eq(ideas.id, shots.ideaId))
      .where(eq(shots.id, id))
      .limit(1);
    return found ?? null;
  });
}

/** Фото товару або його вирізаний вигляд за відбитком файла. */
export function findProductFile(workspaceId: string, sha256: string) {
  return inWorkspace(workspaceId, async (tx) => {
    const [found] = await tx
      .select({ photo: products.photoSha256, mime: products.photoMime })
      .from(products)
      .where(sql`${sha256} in (${products.photoSha256}, ${products.cutoutSha256})`)
      .limit(1);
    if (!found) return null;
    return { sha256, mime: found.photo === sha256 ? found.mime : 'image/png' };
  });
}
