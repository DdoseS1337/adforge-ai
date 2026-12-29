import {
  and,
  arrayContains,
  asc,
  desc,
  eq,
  inArray,
  isNull,
  l1Distance,
  lte,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import type { AdCard, AdDetail, AdTag } from '@/domain/ad';
import type { Analysis } from '@/domain/analysis';
import { matchBrand } from '@/domain/brand';
import { metaAdUrl, type Source } from '@/domain/links';
import { DIMENSIONS, type Dimension, isValue, type Tags } from '@/domain/taxonomy';
import { type IsoDate, runningDays, today } from '@/domain/time';
import { inWorkspace, type Tx } from './db';
import { UserError } from './errors';
import { deleteFiles, type StoredFile } from './media';
import {
  ads,
  adTags,
  analyses,
  brands,
  creatives,
  ideaAds,
  ideas,
  media,
  PREVIEW_SIDE,
  products,
  shots,
  workspaces,
} from './schema';

type TagRow = typeof adTags.$inferSelect;

const effective = (tag: TagRow) => (tag.humanSetAt ? tag.humanValue : tag.value);

const createdDay = sql<string>`(${ads.createdAt} at time zone 'Europe/Kyiv')::date::text`;

async function loadCards(tx: Tx, no?: number): Promise<AdCard[]> {
  const chosen = no === undefined ? undefined : eq(ads.no, no);
  const rows = await tx
    .select({ ad: ads, brand: brands, addedAt: createdDay, accountId: creatives.accountId })
    .from(ads)
    .leftJoin(brands, eq(brands.id, ads.brandId))
    .leftJoin(creatives, eq(creatives.adId, ads.id))
    .where(chosen)
    .orderBy(desc(ads.no));
  const files = await tx
    .select({
      id: media.id,
      adId: media.adId,
      kind: media.kind,
      width: media.width,
      height: media.height,
    })
    .from(media)
    .innerJoin(ads, eq(ads.id, media.adId))
    .where(chosen)
    .orderBy(asc(media.position));
  const tags = await tx
    .select({ tag: adTags })
    .from(adTags)
    .innerJoin(ads, eq(ads.id, adTags.adId))
    .where(chosen);
  const latest = await tx
    .selectDistinctOn([analyses.adId], { adId: analyses.adId, payload: analyses.payload })
    .from(analyses)
    .innerJoin(ads, eq(ads.id, analyses.adId))
    .where(chosen)
    .orderBy(analyses.adId, desc(analyses.createdAt));

  const filesByAd = Map.groupBy(files, (file) => file.adId);
  const tagsByAd = Map.groupBy(tags, (row) => row.tag.adId);
  const analysisByAd = new Map(latest.map((row) => [row.adId, row.payload]));

  return rows.map(({ ad, brand, addedAt, accountId }) => {
    const own = filesByAd.get(ad.id) ?? [];
    const cover = own.find((file) => file.kind !== 'video');
    const analysis = analysisByAd.get(ad.id) ?? null;
    const values: Tags = {};
    for (const { tag } of tagsByAd.get(ad.id) ?? []) values[tag.dimension] = effective(tag);
    return {
      id: ad.id,
      no: ad.no,
      brand: brand && { id: brand.id, name: brand.name, kind: brand.kind },
      source: ad.source,
      link: ad.link,
      externalId: ad.externalId,
      title: ad.title,
      copies: ad.copies,
      startedAt: ad.startedAt,
      lastSeenAt: ad.lastSeenAt,
      endedAt: ad.endedAt,
      days: runningDays(ad),
      starred: ad.starred,
      addedAt,
      accountId,
      copyText: ad.copyText,
      note: ad.note,
      cover: cover ? { id: cover.id, width: cover.width ?? 1, height: cover.height ?? 1 } : null,
      hasVideo: own.some((file) => file.kind !== 'image'),
      tags: values,
      analyzed: analysis !== null,
      summary: analysis?.summary ?? null,
      headline: analysis?.headline ?? null,
      offer: analysis?.offer ?? null,
      advertiser: analysis?.advertiser ?? null,
    };
  });
}

export function listAds(workspaceId: string): Promise<AdCard[]> {
  return inWorkspace(workspaceId, (tx) => loadCards(tx));
}

export function getAd(workspaceId: string, no: number): Promise<AdDetail | null> {
  return inWorkspace(workspaceId, async (tx) => {
    const [card] = await loadCards(tx, no);
    if (!card) return null;

    const files = await tx
      .select()
      .from(media)
      .where(eq(media.adId, card.id))
      .orderBy(asc(media.position));
    const tags = await tx.select().from(adTags).where(eq(adTags.adId, card.id));
    const [latest] = await tx
      .select({
        payload: analyses.payload,
        day: sql<string>`(${analyses.createdAt} at time zone 'Europe/Kyiv')::date::text`,
      })
      .from(analyses)
      .where(eq(analyses.adId, card.id))
      .orderBy(desc(analyses.createdAt))
      .limit(1);
    const usedIn = await tx
      .select({ no: ideas.no, title: ideas.title })
      .from(ideaAds)
      .innerJoin(ideas, eq(ideas.id, ideaAds.ideaId))
      .where(eq(ideaAds.adId, card.id))
      .orderBy(desc(ideas.no));

    const byDimension = new Map(tags.map((tag) => [tag.dimension, tag]));
    return {
      ...card,
      media: files.map(({ id, kind, timeMs, width, height }) => ({
        id,
        kind,
        timeMs,
        width,
        height,
      })),
      tagDetails: DIMENSIONS.map((dimension): AdTag => {
        const tag = byDimension.get(dimension);
        return {
          dimension,
          value: tag ? effective(tag) : null,
          evidence: tag?.evidence ?? '',
          corrected: Boolean(latest && tag?.humanSetAt) && tag?.humanValue !== tag?.value,
          modelValue: tag?.value ?? null,
        };
      }),
      analysis: latest?.payload ?? null,
      analyzedAt: latest?.day ?? null,
      ideas: usedIn,
    };
  });
}

export type UploadedFile = StoredFile & { frame?: { timeMs: number } };

export type NewAd = {
  brandId?: string | null;
  source?: Source;
  link?: string | null;
  externalId?: string | null;
  title?: string;
  copies?: string[];
  startedAt?: IsoDate | null;
  copyText?: string;
  files?: UploadedFile[];
};

export type CreatedAd = {
  no: number;
  /** Така сама реклама вже була: нової не створили, лише оновили дату, коли її бачили. */
  existed: boolean;
  /** Номер схожої картинки, якщо є. Рішення лишаємо людині. */
  similarNo: number | null;
};

export function createAd(workspaceId: string, input: NewAd): Promise<CreatedAd> {
  const files = input.files ?? [];
  return inWorkspace(workspaceId, async (tx) => {
    const known = await findExisting(tx, input.source ?? 'other', input.externalId, files);
    if (known) {
      await tx.update(ads).set({ lastSeenAt: today(), endedAt: null }).where(eq(ads.id, known.id));
      if (files.length) await attachFiles(tx, workspaceId, known.id, files);
      return { no: known.no, existed: true, similarNo: null };
    }

    const similarNo = await findSimilar(tx, files);
    const ad = await insertAd(tx, workspaceId, input);
    await attachFiles(tx, workspaceId, ad.id, files);
    return { no: ad.no, existed: false, similarNo };
  });
}

/** Нова картка з наступним номером, навіть якщо схожа вже є. */
export async function insertAd(tx: Tx, workspaceId: string, input: Omit<NewAd, 'files'>) {
  const [counter] = await tx
    .update(workspaces)
    .set({ adCounter: sql`${workspaces.adCounter} + 1` })
    .where(eq(workspaces.id, workspaceId))
    .returning({ no: workspaces.adCounter });
  if (!counter) throw new Error('Простір не знайдено');

  const [ad] = await tx
    .insert(ads)
    .values({
      workspaceId,
      no: counter.no,
      brandId: input.brandId ?? null,
      source: input.source ?? 'other',
      link: input.link ?? null,
      externalId: input.externalId ?? null,
      title: input.title ?? '',
      copies: input.copies ?? null,
      startedAt: input.startedAt ?? null,
      copyText: input.copyText ?? '',
      lastSeenAt: today(),
    })
    .returning({ id: ads.id, no: ads.no });
  if (!ad) throw new Error('Реклама не збереглася');
  return ad;
}

/** Реклама за номером у бібліотеці: власним або однієї з копій, запущених разом. */
async function findByNumber(tx: Tx, source: Source, number: string) {
  const [found] = await tx
    .select()
    .from(ads)
    .where(
      and(
        eq(ads.source, source),
        or(eq(ads.externalId, number), arrayContains(ads.copies, [number])),
      ),
    )
    .limit(1);
  return found ?? null;
}

async function findExisting(
  tx: Tx,
  source: Source,
  externalId: string | null | undefined,
  files: UploadedFile[],
) {
  const byNumber = externalId ? await findByNumber(tx, source, externalId) : null;
  if (byNumber) return byNumber;
  const first = files[0];
  if (!first) return null;
  const [byFile] = await tx
    .select({ id: ads.id, no: ads.no })
    .from(media)
    .innerJoin(ads, eq(ads.id, media.adId))
    .where(eq(media.sha256, first.sha256))
    .orderBy(asc(ads.no))
    .limit(1);
  return byFile ?? null;
}

/** До 8 рівнів яскравості з 255 на клітинку: інший розмір, стиснення або трохи обрізаний край. */
const SAME_IMAGE_DISTANCE = 8 * PREVIEW_SIDE ** 2;

async function findNearest(tx: Tx, preview: number[], foreign: boolean): Promise<number | null> {
  const distance = l1Distance(media.preview, preview);
  const [nearest] = await tx
    .select({ no: ads.no })
    .from(media)
    .innerJoin(ads, eq(ads.id, media.adId))
    .leftJoin(brands, eq(brands.id, ads.brandId))
    .where(
      and(
        lte(distance, SAME_IMAGE_DISTANCE),
        foreign ? or(isNull(brands.kind), ne(brands.kind, 'own')) : undefined,
      ),
    )
    .orderBy(distance)
    .limit(1);
  return nearest?.no ?? null;
}

async function findSimilar(tx: Tx, files: UploadedFile[]): Promise<number | null> {
  const preview = files.find((file) => file.preview)?.preview;
  return preview ? findNearest(tx, preview, false) : null;
}

/** Чужа реклама з такою самою картинкою. У генерацію її не беремо: права на неї не наші. */
export const findForeign = (tx: Tx, preview: number[]) => findNearest(tx, preview, true);

async function attachFiles(tx: Tx, workspaceId: string, adId: string, files: UploadedFile[]) {
  if (!files.length) return;
  const present = await tx
    .select({ sha256: media.sha256, position: media.position })
    .from(media)
    .where(eq(media.adId, adId));
  const known = new Set(present.map((file) => file.sha256));
  const start = Math.max(-1, ...present.map((file) => file.position)) + 1;
  const fresh = files.filter((file) => !known.has(file.sha256));
  if (!fresh.length) return;
  await tx.insert(media).values(
    fresh.map(({ frame, ...file }, index) => ({
      ...file,
      workspaceId,
      adId,
      kind: frame ? ('frame' as const) : file.kind,
      timeMs: frame?.timeMs ?? null,
      position: start + index,
    })),
  );
}

async function idOf(tx: Tx, no: number): Promise<string> {
  const [ad] = await tx.select({ id: ads.id }).from(ads).where(eq(ads.no, no)).limit(1);
  if (!ad) throw new UserError(`Реклами з номером ${no} немає в цьому просторі`);
  return ad.id;
}

export function addFiles(workspaceId: string, no: number, files: UploadedFile[]) {
  return inWorkspace(workspaceId, async (tx) => {
    await attachFiles(tx, workspaceId, await idOf(tx, no), files);
  });
}

export type AdChanges = Partial<{
  brandId: string | null;
  source: Source;
  link: string | null;
  externalId: string | null;
  title: string;
  copies: string[];
  startedAt: IsoDate | null;
  lastSeenAt: IsoDate;
  endedAt: IsoDate | null;
  copyText: string;
  note: string;
  starred: boolean;
}>;

export async function updateAd(workspaceId: string, no: number, changes: AdChanges) {
  await inWorkspace(workspaceId, (tx) => tx.update(ads).set(changes).where(eq(ads.no, no)));
}

export async function setTag(
  workspaceId: string,
  no: number,
  dimension: Dimension,
  value: string | null,
) {
  if (value !== null && !isValue(dimension, value)) throw new Error('Такої мітки немає в словнику');
  await inWorkspace(workspaceId, async (tx) => {
    const adId = await idOf(tx, no);
    const human = { humanValue: value, humanSetAt: new Date() };
    await tx
      .insert(adTags)
      .values({ workspaceId, adId, dimension, ...human })
      .onConflictDoUpdate({
        target: [adTags.workspaceId, adTags.adId, adTags.dimension],
        set: human,
      });
  });
}

export async function deleteMedia(workspaceId: string, mediaId: string) {
  const orphan = await inWorkspace(workspaceId, async (tx) => {
    const [removed] = await tx
      .delete(media)
      .where(eq(media.id, mediaId))
      .returning({ sha256: media.sha256 });
    return removed && !(await isUsed(tx, removed.sha256)) ? removed.sha256 : null;
  });
  if (orphan) await deleteFiles(workspaceId, orphan);
}

export async function deleteAd(workspaceId: string, no: number) {
  const orphans = await inWorkspace(workspaceId, async (tx) => {
    const [ad] = await loadCards(tx, no);
    if (!ad) throw new UserError(`Реклами з номером ${no} немає в цьому просторі`);
    if (ad.accountId) {
      throw new UserError('Ця картка з кабінету: без неї не зійдуться витрати на «Креативах».');
    }
    const numbers = ad.copies ?? (ad.externalId ? [ad.externalId] : []);
    if (ad.brand && numbers.length > 0) {
      const added = sql.param(numbers, brands.hiddenAds);
      await tx
        .update(brands)
        .set({ hiddenAds: sql`array_cat(${brands.hiddenAds}, ${added})` })
        .where(eq(brands.id, ad.brand.id));
    }
    return deleteCards(tx, [ad.id]);
  });
  await Promise.all(orphans.map((sha256) => deleteFiles(workspaceId, sha256)));
}

/** Видаляє картки й повертає файли, які більше ніде не потрібні. */
export async function deleteCards(tx: Tx, adIds: string[]): Promise<string[]> {
  const files = await tx
    .selectDistinct({ sha256: media.sha256 })
    .from(media)
    .where(inArray(media.adId, adIds));
  await tx.delete(ads).where(inArray(ads.id, adIds));
  const unused: string[] = [];
  for (const { sha256 } of files) if (!(await isUsed(tx, sha256))) unused.push(sha256);
  return unused;
}

/** Той самий файл може стояти і в рекламі, і в студії: сховище тримає його один раз. */
export async function isUsed(tx: Tx, sha256: string): Promise<boolean> {
  const { rows } = await tx.execute<{ used: boolean }>(sql`
    select exists (select from ${media} where ${media.sha256} = ${sha256})
      or exists (select from ${shots} where ${shots.sha256} = ${sha256})
      or exists (
        select from ${products}
        where ${sha256} in (${products.photoSha256}, ${products.cutoutSha256})
      ) as used
  `);
  return rows[0]?.used ?? true;
}

export function findMedia(workspaceId: string, mediaId: string) {
  return inWorkspace(workspaceId, async (tx) => {
    const [found] = await tx.select().from(media).where(eq(media.id, mediaId)).limit(1);
    return found ?? null;
  });
}

export function listMedia(workspaceId: string, no: number) {
  return inWorkspace(workspaceId, (tx) =>
    tx
      .select({ media })
      .from(media)
      .innerJoin(ads, eq(ads.id, media.adId))
      .where(eq(ads.no, no))
      .orderBy(asc(media.position)),
  ).then((rows) => rows.map((row) => row.media));
}

export type SavedAnalysis = { filled: string[]; advertiserUnknown: string | null };

/**
 * Зберігає розбір і дозаповнює лише порожні поля реклами: введене людиною має перевагу.
 * Виправлені людиною мітки повторний розбір не чіпає.
 */
export function saveAnalysis(
  workspaceId: string,
  no: number,
  analysis: Analysis,
  author: string,
): Promise<SavedAnalysis> {
  return inWorkspace(workspaceId, async (tx) => {
    const adId = await idOf(tx, no);
    const [ad] = await tx.select().from(ads).where(eq(ads.id, adId)).limit(1);
    if (!ad) throw new UserError(`Реклами з номером ${no} немає в цьому просторі`);

    await tx.insert(analyses).values({ workspaceId, adId, payload: analysis, author });
    await tx
      .insert(adTags)
      .values(
        DIMENSIONS.map((dimension) => ({
          workspaceId,
          adId,
          dimension,
          value: analysis.tags[dimension].value,
          evidence: analysis.tags[dimension].evidence,
        })),
      )
      .onConflictDoUpdate({
        target: [adTags.workspaceId, adTags.adId, adTags.dimension],
        set: { value: sql`excluded.value`, evidence: sql`excluded.evidence` },
      });

    const changes: AdChanges = {};
    const filled: string[] = [];
    let advertiserUnknown: string | null = null;

    if (!ad.brandId && analysis.advertiser) {
      const brand = matchBrand(await tx.select().from(brands), analysis.advertiser);
      if (brand) {
        changes.brandId = brand.id;
        filled.push('бренд');
      } else {
        advertiserUnknown = analysis.advertiser;
      }
    }
    if (!ad.startedAt && analysis.startedAt && analysis.startedAt <= ad.lastSeenAt) {
      changes.startedAt = analysis.startedAt;
      filled.push('дата початку');
    }
    if (!ad.copyText && analysis.body) {
      changes.copyText = analysis.body;
      filled.push('текст');
    }
    const libraryId = ad.externalId ? null : analysis.libraryId;
    const twin = libraryId ? await findByNumber(tx, 'meta', libraryId) : null;
    if (libraryId && (!twin || (await isBlank(tx, twin)))) {
      changes.source = 'meta';
      changes.externalId = twin?.externalId ?? libraryId;
      changes.link = ad.link ?? twin?.link ?? metaAdUrl(libraryId);
      filled.push('номер у бібліотеці');
      if (twin) {
        // «Знайти нове» вже завело картку без картинки. Лишаємо цю, зі знімком, а бренд і дату
        // беремо звідти: бібліотека знає їх точно.
        await tx.delete(ads).where(eq(ads.id, twin.id));
        changes.title = twin.title;
        if (twin.copies) changes.copies = twin.copies;
        if (!ad.startedAt && twin.startedAt) changes.startedAt = twin.startedAt;
        if (!ad.brandId && twin.brandId) {
          changes.brandId = twin.brandId;
          advertiserUnknown = null;
        }
      }
    }
    if (filled.length) await tx.update(ads).set(changes).where(eq(ads.id, adId));
    return { filled, advertiserUnknown };
  });
}

/** Картка, якої ще ніхто не торкався: у ній лише те, що дала бібліотека. */
async function isBlank(tx: Tx, ad: typeof ads.$inferSelect): Promise<boolean> {
  if (ad.note || ad.starred || ad.copyText) return false;
  const traces =
    (await tx.$count(media, eq(media.adId, ad.id))) +
    (await tx.$count(analyses, eq(analyses.adId, ad.id))) +
    (await tx.$count(adTags, eq(adTags.adId, ad.id))) +
    (await tx.$count(ideaAds, eq(ideaAds.adId, ad.id)));
  return traces === 0;
}
