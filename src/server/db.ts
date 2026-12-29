import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { env } from './env';

function openPool() {
  const pool = new pg.Pool({ connectionString: env.databaseUrl, max: 10 });
  // Коли база перезапускається, пул сам відкриє нове зʼєднання. Без обробника впав би застосунок.
  pool.on('error', (error) => console.warn(`Зʼєднання з базою обірвалося: ${error.message}`));
  return pool;
}

// Під час розробки модулі перезавантажуються: пул на процес лишається один.
const shared = globalThis as typeof globalThis & { adforgePool?: pg.Pool };
shared.adforgePool ??= openPool();

export const db = drizzle(shared.adforgePool);

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Єдиний шлях до даних простору. Номер простору діє лише до кінця транзакції;
 * запит без нього не бачить жодного рядка, бо так налаштовані політики бази.
 */
export function inWorkspace<T>(workspaceId: string, work: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.workspace_id', ${workspaceId}, true)`);
    return work(tx);
  });
}
