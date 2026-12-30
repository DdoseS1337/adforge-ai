import './load-env';
import { readFile } from 'node:fs/promises';
import { eq } from 'drizzle-orm';
import { analysisSchema } from '@/domain/analysis';
import { addDays, today } from '@/domain/time';
import { addFiles, createAd, saveAnalysis, updateAd } from '@/server/ads';
import { db, inWorkspace } from '@/server/db';
import { createIdea, updateIdea } from '@/server/ideas';
import { storeUpload } from '@/server/media';
import { ads, brands } from '@/server/schema';
import { createWorkspace, listWorkspaces } from '@/server/workspaces';
import { DEMO } from '../demo/demo';
import { addOrders, addResults } from '../demo/results';
import { addScripts } from '../demo/scripts';
import { addStudio } from '../demo/studio';
import { addTrial } from '../demo/trial';

/** Наповнює демонстраційний простір. Якщо він уже є, лише додає розділи, яких у ньому бракує. */
const existing = (await listWorkspaces()).find((workspace) => workspace.isDemo);
if (existing) {
  const added = [
    (await addResults(existing.id)) && 'результати реклами',
    (await addOrders(existing.id)) && 'замовлення',
    (await addTrial(existing.id)) && 'тест ідеї',
    (await addStudio(existing.id)) && 'студію',
    (await addScripts(existing.id)) && 'сценарії роликів',
  ].filter(Boolean);
  console.log(added.length > 0 ? `Демо вже є, додано: ${added.join(', ')}.` : 'Демо вже є.');
  await db.$client.end();
  process.exit(0);
}

const now = today();
const workspace = await createWorkspace({ ...DEMO.workspace, isDemo: true });
const { id } = workspace;

const brandIds = new Map(
  await inWorkspace(id, async (tx) => {
    const rows = await tx
      .insert(brands)
      .values(DEMO.brands.map((brand) => ({ ...brand, workspaceId: id })))
      .returning({ id: brands.id, name: brands.name });
    return rows.map((row) => [row.name, row.id] as const);
  }),
);

const numbers = new Map<string, number>();
for (const ad of DEMO.ads.toSorted((a, b) => b.addedDaysAgo - a.addedDaysAgo)) {
  const { no } = await createAd(id, {
    brandId: brandIds.get(ad.brand) ?? null,
    source: ad.source,
    startedAt: ad.startedDaysAgo === undefined ? null : addDays(now, -ad.startedDaysAgo),
    copyText: ad.copy,
  });
  numbers.set(ad.file, no);
  const image = await readFile(new URL(`../demo/ads/${ad.file}.webp`, import.meta.url));
  await addFiles(id, no, [await storeUpload(id, image)]);
  if (ad.analysis) await saveAnalysis(id, no, analysisSchema.parse(ad.analysis), 'claude');

  const endedAt = ad.endedDaysAgo === undefined ? null : addDays(now, -ad.endedDaysAgo);
  await updateAd(id, no, {
    starred: ad.starred ?? false,
    note: ad.note ?? '',
    lastSeenAt: endedAt ?? addDays(now, -(ad.seenDaysAgo ?? 0)),
    endedAt,
  });
  await inWorkspace(id, (tx) =>
    tx
      .update(ads)
      .set({ createdAt: new Date(Date.now() - ad.addedDaysAgo * 86_400_000) })
      .where(eq(ads.no, no)),
  );
}

for (const { sources, status, author, ...idea } of DEMO.ideas.toReversed()) {
  const adNos = sources.flatMap((file) => numbers.get(file) ?? []);
  const no = await createIdea(id, idea, { adNos, author });
  await updateIdea(id, no, { status });
}

await addResults(id);
await addOrders(id);
await addTrial(id);
await addStudio(id);
await addScripts(id);

console.log(`Демо готове: ${DEMO.ads.length} реклам. Далі: npm run dev`);
await db.$client.end();
