import { createHash } from 'node:crypto';
import { and, desc, eq, inArray, ne } from 'drizzle-orm';
import { type AdCard, isOurs, ownerName } from '@/domain/ad';
import type { IdeaInput } from '@/domain/analysis';
import {
  type Grounds,
  MAIN_PHOTO,
  MAX_PHOTOS,
  type Script,
  type ScriptReason,
  type ScriptShot,
} from '@/domain/script';
import { problemsBeside, problemsOf } from '@/domain/script-check';
import { isOpen, type ShotStatus } from '@/domain/studio';
import { findForeign, listAds } from './ads';
import { cutOut, maskInside, show } from './canvas';
import { engineOf } from './comfy';
import { inWorkspace, type Tx } from './db';
import { databaseCode, UserError } from './errors';
import { dropUnused } from './files';
import { drawStill, photosIn, photosOf } from './film/make';
import { filesOf, type KeptFile, sourceOf } from './film/source';
import { insertIdea } from './ideas';
import { MediaError, storeCover, storeUpload, videoType } from './media';
import { type Draft, newKey, place } from './queue';
import {
  ideas,
  type Product,
  type ProductPhoto,
  productPhotos,
  type ScriptRow,
  type Shot,
  scripts,
  shots,
} from './schema';
import { productOf, readPhoto, requireEngine } from './studio';
import { wakeStudio } from './studio-run';
import { finishTake, framesOf, requireFfmpeg } from './video';

/**
 * Сценарії роликів. Claude пише кілька варіантів, людина обирає й запускає, а студія збирає ролик
 * із того, що намалює застосунок, намалює ComfyUI і зніме телефон.
 */

export type ScriptFrame = {
  /** Відбиток усього, що видно в кадрі: за ним браузер тримає картинку. null: бракує фото. */
  still: string | null;
  /** Відео або картинка, яка стоїть на місці кадру. */
  file: Pick<KeptFile, 'id' | 'kind' | 'length'> | null;
  /** Для цього кадру просто зараз малює ComfyUI. */
  drawing: boolean;
  /** Чому намалювати його не вийшло. */
  error: string | null;
};

export type ScriptFilm = {
  id: string;
  status: ShotStatus;
  error: string | null;
  verdict: Shot['verdict'];
  /** Які кадри замінено ескізами. Якщо вони є, це чернетка. */
  sketches: number[];
  /** Відтоді змінилися слова або кадри, тож ролик варто зібрати ще раз. */
  stale: boolean;
};

export type ScriptCard = Pick<
  ScriptRow,
  'id' | 'words' | 'verdict' | 'reason' | 'author' | 'createdAt'
> & {
  ideaNo: number | null;
  /** Чому цей сценарій ще не можна запускати. */
  problems: string[];
  /** На яку рекламу з дошки спирається. */
  evidence: { no: number; takes: string; title: string; cover: AdCard['cover'] }[];
  frames: ScriptFrame[];
  film: ScriptFilm | null;
};

export type ProductBrief = {
  photos: Pick<ProductPhoto, 'id' | 'label' | 'sha256'>[];
  /** Найновіші перші. */
  scripts: ScriptCard[];
};

const photosFor = (tx: Tx, productId: string) =>
  tx
    .select()
    .from(productPhotos)
    .where(eq(productPhotos.productId, productId))
    .orderBy(productPhotos.createdAt, productPhotos.id);

/** З чим звіряємо сценарій: опис товару, підписи фото й номери реклам на дошці. */
const groundsOf = (product: Product, more: ProductPhoto[], board: AdCard[]): Grounds => ({
  product,
  photos: [MAIN_PHOTO, ...more.map(({ label }) => label)],
  ads: board.map((ad) => ({ no: ad.no, own: isOurs(ad) })),
});

/** Чужу рекламу впізнають за заголовком, а в наших він часто лише «Купити». */
const nameOf = (ad: AdCard | undefined) =>
  ad ? (!isOurs(ad) && ad.title) || ownerName(ad) : 'Уже немає на дошці';

/** Міняємо, коли кадри починають малюватися інакше: інакше браузер показував би старі. */
const DRAWING = 1;

function stillOf(
  script: Script,
  index: number,
  file: KeptFile | null,
  product: Product,
  photos: Map<string, string>,
): string | null {
  const shot = script.shots[index];
  if (!shot) return null;
  const shown = photosIn(shot, file).map((label) => photos.get(label));
  if (shown.includes(undefined)) return null;
  const last = index === script.shots.length - 1;
  const seen = [DRAWING, script.theme, shot, last && product.rules, shown, file?.sha256];
  return createHash('sha256').update(JSON.stringify(seen)).digest('hex').slice(0, 16);
}

/** Фото товару й усі його сценарії з тим, що для кожного вже зроблено. */
export async function readBrief(workspaceId: string, productId: string): Promise<ProductBrief> {
  const board = await listAds(workspaceId);
  const byNumber = new Map(board.map((ad) => [ad.no, ad]));
  return inWorkspace(workspaceId, async (tx) => {
    const product = await productOf(tx, productId);
    const more = await photosFor(tx, productId);
    const rows = await tx
      .select({ script: scripts, ideaNo: ideas.no })
      .from(scripts)
      .leftJoin(ideas, eq(ideas.id, scripts.ideaId))
      .where(eq(scripts.productId, productId))
      .orderBy(desc(scripts.createdAt));
    const ids = rows.map(({ script }) => script.id);
    const files = await filesOf(tx, ids);
    const made = ids.length
      ? await tx
          .select()
          .from(shots)
          .where(and(inArray(shots.scriptId, ids), ne(shots.status, 'canceled')))
          .orderBy(desc(shots.createdAt))
      : [];
    const grounds = groundsOf(product, more, board);
    const photos = photosOf(product, more);
    return {
      photos: more.map(({ id, label, sha256 }) => ({ id, label, sha256 })),
      scripts: rows.map(({ script, ideaNo }) => {
        const { id, words, verdict, reason, author, createdAt } = script;
        const kept = files.get(id);
        const mine = made.filter(({ scriptId }) => scriptId === id);
        const now = words.shots.map((_, index) => kept?.get(index) ?? null);
        return {
          ...{ id, words, verdict, reason, author, createdAt, ideaNo },
          problems: problemsOf(words, grounds),
          evidence: words.evidence.map(({ ad: no, takes }) => {
            const ad = byNumber.get(no);
            return { no, takes, title: nameOf(ad), cover: ad?.cover ?? null };
          }),
          frames: words.shots.map((_, index) => {
            const file = now[index] ?? null;
            const tries = mine.filter(({ scriptShot }) => scriptShot === index);
            const [last] = tries;
            return {
              still: stillOf(words, index, file, product, photos),
              file: file && { id: file.id, kind: file.kind, length: file.length },
              drawing: tries.some(({ status }) => isOpen(status)),
              error: last && !isOpen(last.status) ? last.error : null,
            };
          }),
          film: filmOf(mine.find(({ kind }) => kind === 'film') ?? null, words, now),
        };
      }),
    };
  });
}

function filmOf(film: Shot | null, words: Script, now: (KeptFile | null)[]): ScriptFilm | null {
  if (!film) return null;
  const { id, status, error, verdict, recipe } = film;
  const files = now.map((file) => file?.sha256 ?? null);
  const stale =
    status === 'done' &&
    (JSON.stringify(recipe.film?.script) !== JSON.stringify(words) ||
      JSON.stringify(recipe.film?.files) !== JSON.stringify(files));
  return { id, status, error, verdict, sketches: recipe.film?.sketches ?? [], stale };
}

/**
 * Зберігає сценарій, якщо він проходить перевірку. Інакше повертає, що виправити: той, хто його
 * писав, виправляє й надсилає ще раз. `beside`: на скільки попередніх він не має бути схожий.
 */
export async function saveScript(
  workspaceId: string,
  productId: string,
  words: Script,
  { author, beside = 0 }: { author: ScriptRow['author']; beside?: number },
): Promise<string[]> {
  const board = await listAds(workspaceId);
  return inWorkspace(workspaceId, async (tx) => {
    const product = await productOf(tx, productId);
    const before = await tx
      .select({ words: scripts.words })
      .from(scripts)
      .where(eq(scripts.productId, productId))
      .orderBy(desc(scripts.createdAt))
      .limit(beside);
    const problems = [
      ...problemsOf(words, groundsOf(product, await photosFor(tx, productId), board)),
      ...problemsBeside(
        words,
        before.map((script) => script.words),
      ),
    ];
    if (problems.length === 0) {
      await tx.insert(scripts).values({ workspaceId, productId, words, author });
    }
    return problems;
  });
}

/** Claude бере слова лише з опису товару, а ціна стоїть в останньому кадрі кожного ролика. */
export async function requireWords(workspaceId: string, productId: string) {
  const { price, about } = await inWorkspace(workspaceId, (tx) => productOf(tx, productId));
  if (!price || !about) {
    throw new UserError('Спершу впиши ціну й опис товару: сценарій спирається лише на них.');
  }
}

async function scriptOf(tx: Tx, id: string): Promise<ScriptRow> {
  const [script] = await tx.select().from(scripts).where(eq(scripts.id, id)).for('update');
  if (!script) throw new UserError('Такого сценарію вже немає.');
  return script;
}

export type ScriptVerdict = { verdict: 'chosen' | 'rejected' | null; reason: ScriptReason | null };

/** Рішення людини. Відхилене лишається: Claude бачить, що не підійшло й чому. */
export async function judgeScript(
  workspaceId: string,
  id: string,
  { verdict, reason }: ScriptVerdict,
) {
  await inWorkspace(workspaceId, async (tx) => {
    const { ideaId } = await scriptOf(tx, id);
    if ((await openFor(tx, id)).length > 0) {
      throw new UserError('Цей ролик ще робиться. Спершу зупини його.');
    }
    await tx.update(scripts).set({ verdict, reason }).where(eq(scripts.id, id));
    if (!ideaId) return;
    // Ідея виросла з цього сценарію, тож доля в них одна. Запущену вже не чіпаємо.
    const status = verdict === 'rejected' ? 'rejected' : verdict === 'chosen' ? 'making' : 'new';
    await tx
      .update(ideas)
      .set({ status })
      .where(and(eq(ideas.id, ideaId), ne(ideas.status, 'launched')));
  });
}

export type ScriptChanges = {
  shot?: { index: number; text: ScriptShot['text'] };
  ad?: Script['ad'];
};

/** Міняє слова: напис одного кадру або текст оголошення. */
export async function updateScript(workspaceId: string, id: string, { shot, ad }: ScriptChanges) {
  await inWorkspace(workspaceId, async (tx) => {
    const { words } = await scriptOf(tx, id);
    const next = structuredClone(words);
    if (ad) next.ad = ad;
    if (shot) {
      const target = next.shots[shot.index];
      if (!target) throw new UserError('Такого кадру в сценарії немає.');
      target.text = shot.text;
    }
    await tx.update(scripts).set({ words: next }).where(eq(scripts.id, id));
  });
}

/** Картинка одного кадру: такою вона буде в ролику. */
export async function drawScriptStill(
  workspaceId: string,
  id: string,
  index: number,
  width: number,
): Promise<Buffer> {
  return drawStill(await sourceOf(workspaceId, id), index, width);
}

const ideaFrom = ({ words }: ScriptRow, product: Product): IdeaInput => ({
  title: words.title,
  product: product.name,
  hookText: words.shots[0]?.text.join(' ') || words.ad.title,
  scene: words.shots.map(({ see }) => see.replace(/[.\s]*$/, '.')).join(' '),
  offer: product.price,
  cta: '',
  why: `${words.why} Перевіряємо: ${words.test}`,
});

const sceneDraft = (
  { id, productId, ideaId }: Pick<ScriptRow, 'id' | 'productId' | 'ideaId'>,
  scriptShot: number,
  { make }: ScriptShot,
): Draft[] =>
  make.way === 'comfy'
    ? [
        {
          ...{ kind: 'scene', format: '4x5', recipe: { scene: make.scene } },
          ...{ productId, ideaId, scriptId: id, scriptShot },
        },
      ]
    : [];

function requireCutout({ cutoutSha256, phrase }: Product) {
  if (!cutoutSha256) throw new UserError('Спершу виріж тло товару: без цього ComfyUI не почне.');
  if (!phrase) throw new UserError('Впиши, як назвати товар моделі, кількома словами.');
}

/**
 * Запускає сценарій: ComfyUI домальовує свої кадри, якщо він підключений, а потім застосунок
 * збирає ролик. Кадри, яких ще немає, стоять у ньому ескізами, і такий ролик лише чернетка.
 */
export async function launchScript(workspaceId: string, id: string, batch: string) {
  await requireFfmpeg();
  const board = await listAds(workspaceId);
  await inWorkspace(workspaceId, async (tx) => {
    const script = await scriptOf(tx, id);
    const { productId, words } = script;
    const open = await openFor(tx, id);
    // Той самий натиск, надісланий удруге: робота за ним уже йде.
    if (open.some(({ key }) => key.startsWith(batch))) return;
    if (open.length > 0) throw new UserError('Цей ролик уже робиться.');
    const product = await productOf(tx, productId);
    const more = await photosFor(tx, productId);
    const [problem] = problemsOf(words, groundsOf(product, more, board));
    if (problem) throw new UserError(`Спершу виправ сценарій: ${problem}.`);

    const adNos = words.evidence.map(({ ad }) => ad);
    const ideaId =
      script.ideaId ??
      (
        await insertIdea(tx, workspaceId, ideaFrom(script, product), {
          ...{ adNos, author: script.author, status: 'making' },
        })
      ).id;
    await tx
      .update(scripts)
      .set({ verdict: 'chosen', reason: null, ideaId })
      .where(eq(scripts.id, id));

    // Невдалі спроби попереднього запуску: файлів у них немає.
    await tx
      .delete(shots)
      .where(and(eq(shots.scriptId, id), inArray(shots.status, ['failed', 'unknown'])));
    const ready = (await filesOf(tx, [id])).get(id);
    const scenes = engineOf()
      ? words.shots.flatMap((shot, index) =>
          ready?.has(index) ? [] : sceneDraft({ id, productId, ideaId }, index, shot),
        )
      : [];
    if (scenes.length > 0) requireCutout(product);
    await place(tx, workspaceId, batch, [
      ...scenes,
      {
        ...{ kind: 'film', format: '9x16', key: `${batch}:film` },
        ...{ productId, ideaId, scriptId: id },
        recipe: { film: { script: words, files: [], sketches: [] } },
      },
    ]);
  });
  wakeStudio(workspaceId);
}

const openFor = async (tx: Tx, scriptId: string) =>
  (await tx.select().from(shots).where(eq(shots.scriptId, scriptId))).filter(({ status }) =>
    isOpen(status),
  );

/** Малює кадр заново. Доки нового немає, у ролику лишається попередній. */
export async function redrawFrame(workspaceId: string, id: string, index: number, batch: string) {
  requireEngine();
  await inWorkspace(workspaceId, async (tx) => {
    const script = await scriptOf(tx, id);
    const shot = script.words.shots[index];
    const draft = shot ? sceneDraft(script, index, shot) : [];
    if (draft.length === 0) throw new UserError('Цей кадр малює не ComfyUI.');
    if ((await openFor(tx, id)).some(({ scriptShot }) => scriptShot === index)) {
      throw new UserError('Цей кадр уже малюється.');
    }
    requireCutout(await productOf(tx, script.productId));
    await place(tx, workspaceId, batch, draft);
  });
  wakeStudio(workspaceId);
}

/** Приймає відео з телефона на місце кадру. Попереднє відео цього кадру зникає. */
export async function addTake(
  workspaceId: string,
  id: string,
  index: number,
  bytes: Uint8Array,
): Promise<string> {
  const mime = videoType(bytes);
  if (!mime) throw new MediaError('Потрібне відео: MP4, MOV або WebM.');
  const finished = await finishTake(bytes, mime).catch((error: unknown) => {
    if (error instanceof UserError) throw error;
    console.error(error);
    throw new MediaError('Не вдалося прочитати відео. Спробуй зберегти його як MP4.');
  });
  const file = await storeUpload(workspaceId, finished.video);
  const frames = await framesOf(finished.video, '9x16');
  const cover = frames[Math.floor(frames.length / 2)];
  if (cover) await storeCover(workspaceId, file.sha256, await show(cover));
  const { taken, old } = await inWorkspace(workspaceId, async (tx) => {
    const { productId, ideaId, words } = await scriptOf(tx, id);
    if (!words.shots[index]) throw new UserError('Такого кадру в сценарії немає.');
    const replaced = await tx
      .delete(shots)
      .where(and(eq(shots.scriptId, id), eq(shots.scriptShot, index), eq(shots.kind, 'take')))
      .returning({ sha256: shots.sha256 });
    const { sha256, mime, bytes } = file;
    const [row] = await tx
      .insert(shots)
      .values({
        ...{ workspaceId, productId, ideaId, scriptId: id, scriptShot: index },
        ...{ kind: 'take', format: '9x16', status: 'done', verdict: 'accepted', seed: 0 },
        ...{ sha256, mime, bytes, width: 1080, height: 1920 },
        recipe: { length: finished.seconds },
        key: newKey(),
      })
      .returning({ id: shots.id });
    if (!row) throw new Error('Відео не записано');
    return { taken: row.id, old: replaced };
  }).catch(async (error: unknown) => {
    await dropUnused(workspaceId, [file.sha256]);
    throw error;
  });
  await dropUnused(
    workspaceId,
    old.map(({ sha256 }) => sha256),
  );
  return taken;
}

/** Менших фото не беремо: у кадрі річ займає щонайменше третину ширини. */
const SMALLEST_PHOTO = 300;

/** Додає фото з підписом: деталь, вміст, інший бік. За підписом його бере сценарій. */
export async function addProductPhoto(
  workspaceId: string,
  productId: string,
  input: { label: string; photo: Uint8Array },
): Promise<string> {
  const { label } = input;
  if (label.toLowerCase() === MAIN_PHOTO.toLowerCase()) {
    throw new UserError(`«${MAIN_PHOTO}» це основне фото. Дай цьому інший підпис.`);
  }
  const photo = await readPhoto(input.photo, SMALLEST_PHOTO);
  const mask = await maskInside(photo);
  const file = await storeUpload(workspaceId, mask ? await cutOut(photo, mask) : photo);
  try {
    return await inWorkspace(workspaceId, async (tx) => {
      const foreign = file.preview && (await findForeign(tx, file.preview));
      if (foreign) throw new UserError('Ця картинка вже є на дошці як чужа реклама.');
      await productOf(tx, productId);
      if ((await photosFor(tx, productId)).length >= MAX_PHOTOS) {
        throw new UserError(`У товару може бути до ${MAX_PHOTOS} додаткових фото.`);
      }
      const { sha256, mime } = file;
      const [row] = await tx
        .insert(productPhotos)
        .values({ workspaceId, productId, label, sha256, mime })
        .returning({ id: productPhotos.id });
      if (!row) throw new Error('Фото не записано');
      return row.id;
    });
  } catch (error) {
    await dropUnused(workspaceId, [file.sha256]);
    if (databaseCode(error) === '23505') throw new UserError(`Фото «${label}» у товару вже є.`);
    throw error;
  }
}

/** Фото, на яке спирається сценарій, не прибираємо: у його кадрах лишилася б дірка. */
export async function deleteProductPhoto(workspaceId: string, id: string) {
  const sha256 = await inWorkspace(workspaceId, async (tx) => {
    const [photo] = await tx.select().from(productPhotos).where(eq(productPhotos.id, id));
    if (!photo) return null;
    const rows = await tx.select().from(scripts).where(eq(scripts.productId, photo.productId));
    const user = rows.find(
      ({ verdict, words }) =>
        verdict !== 'rejected' &&
        words.shots.some(({ make }) => 'photos' in make && make.photos.includes(photo.label)),
    );
    if (user) {
      throw new UserError(`Це фото є в сценарії «${user.words.title}». Спершу відхили його.`);
    }
    await tx.delete(productPhotos).where(eq(productPhotos.id, id));
    return photo.sha256;
  });
  await dropUnused(workspaceId, [sha256]);
}
