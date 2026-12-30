import { desc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import type { IdeaInput, IdeaStatus } from '@/domain/analysis';
import { inWorkspace, type Tx } from './db';
import { UserError } from './errors';
import { ads, type Idea, ideaAds, ideas, media, scripts, workspaces } from './schema';

export type IdeaSource = {
  id: string;
  no: number;
  cover: { id: string; width: number; height: number } | null;
};

export type IdeaRow = Omit<Idea, 'workspaceId'> & {
  sources: IdeaSource[];
  /** Сценарій, з якого виросла ідея. */
  script: { id: string; productId: string } | null;
};

export function listIdeas(workspaceId: string): Promise<IdeaRow[]> {
  return inWorkspace(workspaceId, async (tx) => {
    const rows = await tx.select().from(ideas).orderBy(desc(ideas.no));
    const links = await tx
      .select({ ideaId: ideaAds.ideaId, adId: ads.id, no: ads.no })
      .from(ideaAds)
      .innerJoin(ads, eq(ads.id, ideaAds.adId))
      .orderBy(ads.no);
    const covers = await tx
      .selectDistinctOn([media.adId], {
        adId: media.adId,
        id: media.id,
        width: media.width,
        height: media.height,
      })
      .from(media)
      .innerJoin(ideaAds, eq(ideaAds.adId, media.adId))
      .where(inArray(media.kind, ['image', 'frame']))
      .orderBy(media.adId, media.position);
    const written = await tx
      .select({ ideaId: scripts.ideaId, id: scripts.id, productId: scripts.productId })
      .from(scripts)
      .where(isNotNull(scripts.ideaId));
    const scriptOf = new Map(written.map(({ ideaId, ...script }) => [ideaId, script]));
    const coverOf = new Map(covers.map((cover) => [cover.adId, cover]));
    const linksOf = Map.groupBy(links, (link) => link.ideaId);
    return rows.map(({ workspaceId: _, ...idea }) => ({
      ...idea,
      script: scriptOf.get(idea.id) ?? null,
      sources: (linksOf.get(idea.id) ?? []).map(({ adId, no }) => {
        const cover = coverOf.get(adId);
        return {
          id: adId,
          no,
          cover: cover
            ? { id: cover.id, width: cover.width ?? 1, height: cover.height ?? 1 }
            : null,
        };
      }),
    }));
  });
}

async function linkSources(tx: Tx, workspaceId: string, ideaId: string, adNos: number[]) {
  if (!adNos.length) return;
  const found = await tx.select({ id: ads.id, no: ads.no }).from(ads).where(inArray(ads.no, adNos));
  const missing = adNos.filter((no) => !found.some((ad) => ad.no === no));
  if (missing.length) throw new UserError(`Немає реклами з номером ${missing.join(', ')}`);
  await tx
    .insert(ideaAds)
    .values(found.map((ad) => ({ workspaceId, ideaId, adId: ad.id })))
    .onConflictDoNothing();
}

type IdeaOptions = { adNos: number[]; author: 'person' | 'claude'; status?: IdeaStatus };

export async function createIdea(
  workspaceId: string,
  input: IdeaInput,
  options: IdeaOptions,
): Promise<number> {
  return (await inWorkspace(workspaceId, (tx) => insertIdea(tx, workspaceId, input, options))).no;
}

export async function insertIdea(
  tx: Tx,
  workspaceId: string,
  input: IdeaInput,
  { adNos, author, status }: IdeaOptions,
): Promise<{ id: string; no: number }> {
  const [counter] = await tx
    .update(workspaces)
    .set({ ideaCounter: sql`${workspaces.ideaCounter} + 1` })
    .where(eq(workspaces.id, workspaceId))
    .returning({ no: workspaces.ideaCounter });
  if (!counter) throw new Error('Простір не знайдено');
  const [idea] = await tx
    .insert(ideas)
    .values({ ...input, workspaceId, no: counter.no, author, status })
    .returning({ id: ideas.id, no: ideas.no });
  if (!idea) throw new Error('Ідея не збереглася');
  await linkSources(tx, workspaceId, idea.id, [...new Set(adNos)]);
  return idea;
}

export async function updateIdea(
  workspaceId: string,
  no: number,
  changes: Partial<IdeaInput & { status: IdeaStatus }>,
) {
  await inWorkspace(workspaceId, (tx) => tx.update(ideas).set(changes).where(eq(ideas.no, no)));
}

export async function deleteIdea(workspaceId: string, no: number) {
  await inWorkspace(workspaceId, (tx) => tx.delete(ideas).where(eq(ideas.no, no)));
}
