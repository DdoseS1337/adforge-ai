import { eq } from 'drizzle-orm';
import { ideaCode } from '@/domain/codes';
import { addDays } from '@/domain/time';
import { listAds } from '@/server/ads';
import { inWorkspace } from '@/server/db';
import { insertIdea } from '@/server/ideas';
import { accountAds, trials } from '@/server/schema';
import { cardOf, DEMO } from './demo';

/**
 * Додає в демо ідею, яку вже запустили: умови записано за день до показу, код стоїть у назві
 * оголошення, а висновок чекає на людину. Повертає false, якщо такого оголошення немає або в нього
 * вже є код.
 */
export async function addTrial(workspaceId: string): Promise<boolean> {
  const { ad: name, sources, idea, terms } = DEMO.trial;
  const board = await listAds(workspaceId);
  const adNos = sources.flatMap((file) => cardOf(board, file)?.no ?? []);
  const started = cardOf(board, DEMO.account.results[0]?.file ?? '')?.startedAt;
  if (!started) return false;
  return inWorkspace(workspaceId, async (tx) => {
    const [ad] = await tx
      .select({ id: accountAds.id })
      .from(accountAds)
      .where(eq(accountAds.name, name));
    if (!ad) return false;
    const options = { adNos, author: 'claude', status: 'launched' } as const;
    const { id, no } = await insertIdea(tx, workspaceId, idea, options);
    await tx
      .update(accountAds)
      .set({ name: `${ideaCode(no)} ${name}` })
      .where(eq(accountAds.id, ad.id));
    await tx.insert(trials).values({
      ...terms,
      ...{ workspaceId, ideaId: id, currency: DEMO.account.currency },
      registeredAt: new Date(`${addDays(started, -1)}T09:00:00Z`),
    });
    return true;
  });
}
