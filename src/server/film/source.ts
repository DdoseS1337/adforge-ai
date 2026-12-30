import { and, desc, eq, inArray, isNull, or } from 'drizzle-orm';
import { type AdCard, isOurs } from '@/domain/ad';
import { bestFile, type Grounds, MAIN_PHOTO, type Script } from '@/domain/script';
import { problemsOf } from '@/domain/script-check';
import { inWorkspace, type Tx } from '../db';
import { UserError } from '../errors';
import {
  type Product,
  type ProductPhoto,
  productPhotos,
  products,
  scripts,
  shots,
} from '../schema';
import { type FilmSource, photosOf, type ShotFile } from './make';

export type KeptFile = ShotFile & { id: string; length: number | null };

/** Файл кожного кадру в кожному з цих сценаріїв. Відхилене не рахуємо. */
export async function filesOf(
  tx: Tx,
  scriptIds: string[],
): Promise<Map<string, Map<number, KeptFile>>> {
  if (scriptIds.length === 0) return new Map();
  const rows = await tx
    .select()
    .from(shots)
    .where(
      and(
        inArray(shots.scriptId, scriptIds),
        ...[inArray(shots.kind, ['take', 'clip', 'scene', 'tall']), eq(shots.format, '9x16')],
        eq(shots.status, 'done'),
        or(isNull(shots.verdict), eq(shots.verdict, 'accepted')),
      ),
    )
    .orderBy(desc(shots.createdAt));
  const found = new Map<string, Map<number, KeptFile>>();
  for (const [scriptId, files] of Map.groupBy(rows, (row) => row.scriptId ?? '')) {
    const best = new Map<number, KeptFile>();
    for (const [index, options] of Map.groupBy(files, ({ scriptShot }) => scriptShot ?? -1)) {
      const file = bestFile(options);
      if (!file?.sha256) continue;
      const { id, kind, mime, sha256, recipe } = file;
      best.set(index, { id, kind, mime, sha256, length: recipe.length ?? null });
    }
    found.set(scriptId, best);
  }
  return found;
}

export const photosFor = (tx: Tx, productId: string) =>
  tx
    .select()
    .from(productPhotos)
    .where(eq(productPhotos.productId, productId))
    .orderBy(productPhotos.createdAt, productPhotos.id);

/** З чим звіряємо сценарій: опис товару, підписи фото й номери реклам на дошці. */
export const groundsOf = (product: Product, more: ProductPhoto[], board: AdCard[]): Grounds => ({
  product,
  photos: [MAIN_PHOTO, ...more.map(({ label }) => label)],
  ads: board.map((ad) => ({ no: ad.no, own: isOurs(ad) })),
});

/** Ролик збирається лише за сценарієм без зауважень. */
export function requireClean(words: Script, grounds: Grounds) {
  const [problem] = problemsOf(words, grounds);
  if (problem) throw new UserError(`Спершу виправ сценарій: ${problem}.`);
}

/** Усе, з чого складається ролик. Якщо дано рекламу з дошки, сценарій ще й перевіряється. */
export function sourceOf(
  workspaceId: string,
  scriptId: string,
  board?: AdCard[],
): Promise<FilmSource> {
  return inWorkspace(workspaceId, async (tx) => {
    const [found] = await tx
      .select({ script: scripts, product: products })
      .from(scripts)
      .innerJoin(products, eq(products.id, scripts.productId))
      .where(eq(scripts.id, scriptId))
      .limit(1);
    if (!found) throw new UserError('Такого сценарію вже немає.');
    const { product } = found;
    const script = found.script.words;
    const more = await photosFor(tx, product.id);
    if (board) requireClean(script, groundsOf(product, more, board));
    const files = (await filesOf(tx, [scriptId])).get(scriptId);
    return {
      workspaceId,
      script,
      rules: product.rules,
      photos: photosOf(product, more),
      files: script.shots.map((_, index) => files?.get(index) ?? null),
    };
  });
}
