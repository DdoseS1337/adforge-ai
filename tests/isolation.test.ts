import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { linkAccount } from '@/server/account';
import { createAd, getAd, listAds, saveAnalysis } from '@/server/ads';
import { listAccounts, setTarget } from '@/server/creatives';
import { db, inWorkspace } from '@/server/db';
import { ads, analyses, spendings, workspaces } from '@/server/schema';
import { newWorkspace, sampleAnalysis } from './helpers';

/** Drizzle ховає причину всередині помилки запиту. */
const failure = (work: Promise<unknown>) =>
  work.then(
    () => 'запит пройшов',
    (error: Error) => `${error.message} ${(error.cause as Error | undefined)?.message ?? ''}`,
  );

describe('простори не бачать один одного', () => {
  it('номери реклами свої, а чужої реклами не видно', async () => {
    const [a, b] = await Promise.all([newWorkspace('Перший'), newWorkspace('Другий')]);
    await createAd(a.id, { copyText: 'реклама першого' });
    await createAd(b.id, { copyText: 'реклама другого' });

    expect((await listAds(a.id)).map((ad) => [ad.no, ad.copyText])).toEqual([
      [1, 'реклама першого'],
    ]);
    expect((await getAd(b.id, 1))?.copyText).toBe('реклама другого');
  });

  it('запит без простору не бачить жодного рядка', async () => {
    const { id } = await newWorkspace();
    await createAd(id, { copyText: 'є' });
    expect(await db.select().from(ads)).toEqual([]);
  });

  it('у чужий простір не можна записати, навіть знаючи його номер', async () => {
    const [mine, foreign] = await Promise.all([newWorkspace(), newWorkspace()]);
    const write = inWorkspace(mine.id, (tx) =>
      tx.insert(ads).values({ workspaceId: foreign.id, no: 1, lastSeenAt: '2026-12-01' }),
    );
    expect(await failure(write)).toMatch(/row-level security/);
    expect(await listAds(foreign.id)).toEqual([]);
  });

  it('роль застосунку не може стерти простір чи переписати збережений розбір', async () => {
    const { id } = await newWorkspace();
    const { no } = await createAd(id, {});
    await saveAnalysis(id, no, sampleAnalysis(), 'claude');
    expect(await failure(db.delete(workspaces))).toMatch(/permission denied/);
    const rewrite = inWorkspace(id, (tx) => tx.update(analyses).set({ author: 'хтось' }));
    expect(await failure(rewrite)).toMatch(/permission denied/);
  });

  it('журнал витрат лише доповнюється: витраченого не змінити й не стерти', async () => {
    const { id } = await newWorkspace();
    const rewrite = inWorkspace(id, (tx) => tx.update(spendings).set({ costMicroUsd: 0 }));
    expect(await failure(rewrite)).toMatch(/permission denied/);
    const erase = inWorkspace(id, (tx) => tx.delete(spendings));
    expect(await failure(erase)).toMatch(/permission denied/);
  });

  it('кожна таблиця з даними простору закрита політикою й повідомляє про зміни', async () => {
    const { rows } = await db.execute(sql`
      select relname from pg_class
      join pg_attribute on attrelid = pg_class.oid and attname = 'workspace_id'
      where relkind = 'r' and not (
        relrowsecurity and relforcerowsecurity
        and exists (select from pg_policy where polrelid = pg_class.oid)
        and exists (select from pg_trigger where tgrelid = pg_class.oid and tgname = 'bump_revision')
      )
    `);
    expect(rows).toEqual([]);
  });

  it('цифр чужого кабінету не видно, навіть коли в обох просторах той самий кабінет', async () => {
    const [mine, foreign] = await Promise.all([newWorkspace(), newWorkspace()]);
    const meta = { id: '500600700800', name: 'Кабінет', currency: 'USD' };
    await linkAccount(mine.id, meta);
    await linkAccount(foreign.id, { ...meta, name: 'Той самий, але чужий' });
    const [account] = await listAccounts(foreign.id);
    await setTarget(mine.id, account?.id ?? '', 1);
    expect(await listAccounts(mine.id)).toMatchObject([{ name: 'Кабінет', targetCost: null }]);
    expect(await listAccounts(foreign.id)).toMatchObject([{ targetCost: null }]);
  });

  it('роль застосунку не може обійти політики', async () => {
    const { rows } = await db.execute(
      sql`select rolsuper, rolbypassrls from pg_roles where rolname = current_user`,
    );
    expect(rows).toEqual([{ rolsuper: false, rolbypassrls: false }]);
  });
});
