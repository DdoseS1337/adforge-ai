import { and, desc, eq, inArray, isNull, or } from 'drizzle-orm';
import { bestFile, type Script } from '@/domain/script';
import { inWorkspace, type Tx } from '../db';
import { UserError } from '../errors';
import { productPhotos, products, scripts, shots } from '../schema';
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
        inArray(shots.kind, ['take', 'clip', 'tall']),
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

/** Усе, з чого складається ролик. Слова можна передати свої: ролик збираємо за тими, що були. */
export function sourceOf(
  workspaceId: string,
  scriptId: string,
  words?: Script,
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
    const script = words ?? found.script.words;
    const more = await tx
      .select()
      .from(productPhotos)
      .where(eq(productPhotos.productId, product.id));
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
