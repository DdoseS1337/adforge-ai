import { randomInt, randomUUID } from 'node:crypto';
import { and, eq, inArray } from 'drizzle-orm';
import { pathOf, type ShotStatus } from '@/domain/studio';
import { requireBudget } from './budget';
import { inWorkspace, type Tx } from './db';
import { type Shot, shots } from './schema';

/** Черга студії це рядки таблиці shots. Тут їх ставлять у чергу й переводять зі стану в стан. */

export type Draft = Pick<Shot, 'kind' | 'productId'> &
  Partial<
    Pick<Shot, 'ideaId' | 'parentId' | 'scriptId' | 'scriptShot' | 'format' | 'recipe' | 'key'>
  >;

/** Новий ключ потрібен кожному новому запуску: старий ComfyUI міг уже використати. */
export const newKey = () => randomUUID();

/**
 * Ставить роботи в чергу, якщо вони вміщаються в ліміт. Номер партії приходить від сторінки, тож
 * подвійний натиск або повторно надісланий запит другої партії не створить: такі ключі вже є.
 */
export async function place(tx: Tx, workspaceId: string, batch: string, drafts: Draft[]) {
  const placed = await tx
    .insert(shots)
    .values(
      drafts.map((draft, index) => ({
        key: `${batch}:${index}`,
        ...draft,
        workspaceId,
        seed: randomInt(2 ** 31),
      })),
    )
    .onConflictDoNothing({ target: [shots.workspaceId, shots.key] })
    .returning({ kind: shots.kind, scriptId: shots.scriptId });
  await requireBudget(
    tx,
    workspaceId,
    placed.flatMap(({ kind, scriptId }) => pathOf(kind, scriptId !== null)),
  );
}

/** Міняє рядок, лише якщо він ще в очікуваному стані: тим часом роботу могли зупинити. */
export async function move(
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
