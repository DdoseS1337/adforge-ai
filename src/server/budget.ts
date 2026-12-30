import { count, eq, inArray, sql } from 'drizzle-orm';
import {
  costOf,
  isRemote,
  OPEN_STATUSES,
  overLimit,
  type Prices,
  pathOf,
  priceOf,
  type ShotKind,
  type ShotStatus,
  TYPICAL_SECONDS,
} from '@/domain/studio';
import { engineOf } from './comfy';
import { inWorkspace, type Tx } from './db';
import { UserError } from './errors';
import { type Shot, shots, spendings, workspaces } from './schema';

/**
 * Гроші студії за останні 30 днів, у мільйонних долара. Те, що замовлено, але ще не намальовано,
 * займає частину ліміту наперед: інакше кілька замовлень поспіль разом вийшли б за нього.
 */
export type Budget = Prices & {
  spent: number;
  /** Скільки приблизно піде на вже замовлене. */
  reserved: number;
  limit: number | null;
};

/** Робота, про яку невідомо, чи запустилася, теж могла коштувати грошей. */
const HOLDING = [...OPEN_STATUSES, 'unknown'] as const satisfies ShotStatus[];

/** Скільки витрачено й скільки триває один файл: за власними запусками, щойно їх стане три. */
async function readJournal(tx: Tx) {
  const { rows } = await tx.execute<{
    kind: ShotKind;
    seconds: number;
    runs: number;
    spent: number;
  }>(sql`
    select kind,
      percentile_cont(0.5) within group (order by seconds) as seconds,
      count(*)::int as runs,
      coalesce(sum(cost_micro_usd), 0)::float8 as spent
    from ${spendings}
    where created_at > now() - interval '30 days'
    group by kind
  `);
  const seconds = { ...TYPICAL_SECONDS };
  for (const row of rows) if (row.runs >= 3) seconds[row.kind] = row.seconds;
  return { seconds, spent: rows.reduce((sum, { spent }) => sum + spent, 0) };
}

async function budgetOf(tx: Tx, workspaceId: string): Promise<Budget> {
  const { seconds, spent } = await readJournal(tx);
  const forScript = sql<boolean>`${shots.scriptId} is not null`;
  const held = await tx
    .select({ kind: shots.kind, forScript, files: count() })
    .from(shots)
    .where(inArray(shots.status, HOLDING))
    .groupBy(shots.kind, forScript);
  const [workspace] = await tx
    .select({ limit: workspaces.studioLimitUsd })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId));
  const usdPerHour = engineOf()?.usdPerHour ?? null;
  const limit = workspace?.limit == null ? null : Math.round(workspace.limit * 1_000_000);
  const prices: Prices = { seconds, usdPerHour, left: null };
  const reserved = held.reduce(
    (sum, { kind, forScript, files }) => sum + files * priceOf(prices, pathOf(kind, forScript)),
    0,
  );
  const left = limit === null || usdPerHour === null ? null : limit - spent - reserved;
  return { ...prices, left, spent, reserved, limit };
}

export const readBudget = (workspaceId: string): Promise<Budget> =>
  inWorkspace(workspaceId, (tx) => budgetOf(tx, workspaceId));

/**
 * Не дає замовленню вийти за ліміт. Викликаємо, коли воно вже в черзі, у тій самій транзакції:
 * відмова скасує його цілком. Рядок простору беремо під замок, щоб два замовлення водночас не
 * поділили той самий залишок. Звичайний `for update` тут не годиться: сусіднє замовлення вже тримає
 * цей рядок своїм зовнішнім ключем, і обидва чекали б одне на одного. Те, що застосунок робить
 * сам, нічого не коштує, тож на ліміт не зважає.
 */
export async function requireBudget(tx: Tx, workspaceId: string, ordered: ShotKind[]) {
  if (!ordered.some(isRemote)) return;
  await tx
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .for('no key update');
  const budget = await budgetOf(tx, workspaceId);
  const cost = priceOf(budget, ordered);
  const refusal = overLimit(cost, budget.left === null ? null : budget.left + cost);
  if (refusal) throw new UserError(refusal);
}

/**
 * Записує в журнал запуск, який скінчився, навіть якщо невдало: відеокарта працювала, і за це
 * заплачено. Скільки він тривав, інколи не дізнатися, наприклад після перезапуску застосунку.
 * Тоді беремо звичайний час, але не більший, ніж минуло від надсилання.
 */
export async function recordRun(
  tx: Tx,
  { id, workspaceId, remoteId, kind, sentAt }: Shot,
  measured: number | null,
) {
  if (!remoteId) throw new Error('Роботу без номера в журнал не записати');
  const passed = (Date.now() - (sentAt?.getTime() ?? 0)) / 1000;
  const seconds = measured ?? Math.min((await readJournal(tx)).seconds[kind], passed);
  const usdPerHour = engineOf()?.usdPerHour ?? null;
  const costMicroUsd = usdPerHour === null ? null : costOf(seconds, usdPerHour);
  await tx
    .insert(spendings)
    .values({ workspaceId, shotId: id, remoteId, kind, seconds, costMicroUsd })
    .onConflictDoNothing({ target: [spendings.workspaceId, spendings.remoteId] });
  return { seconds, costMicroUsd };
}

/** null знімає ліміт. */
export async function setStudioLimit(workspaceId: string, usd: number | null) {
  await inWorkspace(workspaceId, (tx) =>
    tx
      .update(workspaces)
      .set({ studioLimitUsd: usd, revision: sql`${workspaces.revision} + 1` })
      .where(eq(workspaces.id, workspaceId)),
  );
}
