import { access } from 'node:fs/promises';
import { makeZip } from 'client-zip';
import { and, asc, eq, isNull, ne, or, sql } from 'drizzle-orm';
import { launchPlan, NOTES, packName } from '@/domain/launch';
import { today } from '@/domain/time';
import { inWorkspace } from './db';
import { filePath } from './media';
import { ideas, products, shots, trials, type Workspace } from './schema';
import { readChunks } from './serve-file';

/** Одна ідея за номером, файли без ідеї або все прийняте. */
export type PackChoice = number | 'none' | 'all';

/**
 * Архів для запуску: прийняті файли, назви оголошень, тексти й мітки. Складається просто під час
 * завантаження, тож скільки б не важив, у памʼяті лежить лише шматок. null, якщо класти нічого.
 */
export async function launchPack(workspace: Workspace, choice: PackChoice) {
  const rows = await inWorkspace(workspace.id, (tx) =>
    tx
      .select({ shot: shots, product: products, idea: ideas, terms: trials })
      .from(shots)
      .innerJoin(products, eq(products.id, shots.productId))
      .leftJoin(ideas, eq(ideas.id, shots.ideaId))
      .leftJoin(trials, eq(trials.ideaId, ideas.id))
      .where(
        and(
          eq(shots.status, 'done'),
          eq(shots.verdict, 'accepted'),
          // Окремі кадри сценарію в кабінет не йдуть: вони вже всередині ролика.
          or(eq(shots.kind, 'film'), and(isNull(shots.scriptId), ne(shots.kind, 'take'))),
          choice === 'none' ? isNull(shots.ideaId) : undefined,
          typeof choice === 'number' ? eq(ideas.no, choice) : undefined,
        ),
      )
      // Спершу готова реклама, далі чисті кадри.
      .orderBy(
        asc(ideas.no),
        sql`${shots.kind} not in ('ad', 'film')`,
        asc(products.name),
        asc(shots.format),
        asc(shots.createdAt),
      ),
  );
  const accepted = rows.map(({ shot, product, idea, terms }) => ({
    id: shot.id,
    text: (shot.kind === 'ad' && shot.recipe.text) || null,
    script: shot.recipe.film?.script ?? null,
    rules: product.rules,
    format: shot.format ?? ('4x5' as const),
    mime: shot.mime ?? '',
    product: product.name,
    idea: idea && { ...idea, terms },
    path: filePath(workspace.id, shot.sha256 ?? '', 'original'),
    lastModified: shot.createdAt,
  }));
  // Неповного архіву не віддаємо: нестачу файла помітили б уже під час запуску.
  const stored = await Promise.allSettled(accepted.map(({ path }) => access(path)));
  if (accepted.length === 0 || stored.some(({ status }) => status === 'rejected')) return null;

  const date = today();
  const { paths, notes } = launchPlan(accepted, date);
  async function* entries() {
    yield { name: NOTES, input: notes, lastModified: new Date() };
    for (const [index, { path, lastModified }] of accepted.entries()) {
      yield { name: paths[index] ?? '', input: readChunks(path), lastModified };
    }
  }
  const idea = typeof choice === 'number' ? (accepted[0]?.idea ?? null) : null;
  return { name: packName(workspace.slug, idea, date), body: makeZip(entries()) };
}
