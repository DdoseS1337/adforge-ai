import { sql } from 'drizzle-orm';
import { inWorkspace, type Tx } from './db';
import { deleteFiles } from './media';
import { media, productPhotos, products, shots } from './schema';

/** Той самий файл може стояти і в рекламі, і в студії: сховище тримає його один раз. */
export async function isUsed(tx: Tx, sha256: string): Promise<boolean> {
  const { rows } = await tx.execute<{ used: boolean }>(sql`
    select exists (select from ${media} where ${media.sha256} = ${sha256})
      or exists (
        select from ${shots}
        where ${shots.sha256} = ${sha256} or ${shots.recipe}->'thing'->>'sha256' = ${sha256}
      )
      or exists (select from ${productPhotos} where ${productPhotos.sha256} = ${sha256})
      or exists (
        select from ${products}
        where ${sha256} in (${products.photoSha256}, ${products.cutoutSha256})
      ) as used
  `);
  return rows[0]?.used ?? true;
}

/** Стирає файли, на які більше ніщо не посилається. */
export async function dropUnused(workspaceId: string, files: (string | null)[]) {
  const unused = await inWorkspace(workspaceId, async (tx) => {
    const found: string[] = [];
    for (const sha256 of new Set(files)) {
      if (sha256 && !(await isUsed(tx, sha256))) found.push(sha256);
    }
    return found;
  });
  await Promise.all(unused.map((sha256) => deleteFiles(workspaceId, sha256)));
}
