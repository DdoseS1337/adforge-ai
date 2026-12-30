import { sql } from 'drizzle-orm';
import { inWorkspace } from './db';

export type Counts = {
  ads: number;
  competitors: number;
  ideas: number;
  /** Файли студії, які чекають на рішення людини. Окремі кадри сценаріїв і чернетки не рахуємо. */
  undecided: number;
  /** Скільки файлів студія ще малює. */
  drawing: number;
};

/** Лічильники для меню одним запитом. Реклама з кабінету живе на «Креативах», а не на дошці. */
export async function loadCounts(workspaceId: string): Promise<Counts> {
  const result = await inWorkspace(workspaceId, (tx) =>
    tx.execute<Counts>(sql`
      select
        (select count(*)::int from ads
          where not exists (select from creatives where creatives.ad_id = ads.id)) as ads,
        (select count(*)::int from brands where kind = 'competitor') as competitors,
        (select count(*)::int from ideas where status in ('new', 'making')) as ideas,
        (select count(*)::int from shots
          where status = 'done' and verdict is null and kind <> 'cutout'
            and (script_id is null
              or (kind = 'film' and recipe->'film'->'sketches' = '[]'::jsonb
                and exists (select from scripts
                  where scripts.id = shots.script_id and scripts.verdict = 'chosen')))) as undecided,
        (select count(*)::int from shots
          where status in ('waiting', 'sending', 'running') and kind <> 'cutout') as drawing
    `),
  );
  const [counts] = result.rows;
  if (!counts) throw new Error('База не повернула лічильники');
  return counts;
}
