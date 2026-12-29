import { eq, sql } from 'drizzle-orm';
import { SINCE } from '@/domain/order-query';
import { type Orders, readOrders } from '@/domain/orders';
import { addUp } from '@/domain/results';
import { addDays, type IsoDate, today } from '@/domain/time';
import type { Report } from './account';
import { askConnector } from './connector';
import { listAccounts } from './creatives';
import { inWorkspace } from './db';
import { readPastLabels } from './labels';
import { replaceOrders } from './orders';
import { adDays, type Crm, crms, orderDays, type Workspace } from './schema';

/**
 * Справжні замовлення з CRM. Застосунок не знає, як вона влаштована: запит складає людина, а він
 * лише питає її конектор на claude.ai і отримує готові суми за день, без імен і телефонів.
 */

export type CrmSettings = Pick<Crm, 'connector' | 'tool' | 'query'>;

export async function crmOf(workspaceId: string): Promise<Crm | null> {
  const [crm] = await inWorkspace(workspaceId, (tx) => tx.select().from(crms).limit(1));
  return crm ?? null;
}

/** Уже прочитані замовлення лишаються, доки новий запит не поверне свої. */
export async function linkCrm(workspaceId: string, settings: CrmSettings) {
  await inWorkspace(workspaceId, (tx) =>
    tx
      .insert(crms)
      .values({ workspaceId, ...settings })
      .onConflictDoUpdate({ target: crms.workspaceId, set: settings }),
  );
}

/** Прибирає налаштування разом із замовленнями. У самій CRM нічого не змінюється. */
export async function unlinkCrm(workspaceId: string) {
  await inWorkspace(workspaceId, async (tx) => {
    await tx.delete(orderDays).where(eq(orderDays.workspaceId, workspaceId));
    await tx.delete(crms).where(eq(crms.workspaceId, workspaceId));
  });
}

async function firstAdDay(workspaceId: string): Promise<IsoDate | null> {
  const [found] = await inWorkspace(workspaceId, (tx) =>
    tx.select({ day: sql<IsoDate | null>`min(${adDays.day})::text` }).from(adDays),
  );
  return found?.day ?? null;
}

async function askOrders({ connector, tool, query }: Crm, since: IsoDate): Promise<Orders> {
  const [orders] = await askConnector({ title: connector, name: 'CRM' }, [
    { tool, input: { sql: query.replaceAll(SINCE, since) }, read: readOrders },
  ]);
  if (!orders) throw new Error('CRM не відповіла. Спробуй ще раз.');
  return orders;
}

/** Чи прочиталися журнали змін усіх кабінетів. Без них працюють теперішні мітки. */
async function readLabels(workspaceId: string): Promise<boolean> {
  let complete = true;
  for (const account of await listAccounts(workspaceId)) {
    await readPastLabels(workspaceId, account).catch((error: unknown) => {
      console.warn('Старі мітки кабінету не прочиталися:', error);
      complete = false;
    });
  }
  return complete;
}

/** Перечитує замовлення, знаходить для них оголошення й коротко розповідає, що вийшло. */
export async function syncOrders(
  { id: workspaceId }: Workspace,
  crm: Crm,
  report: Report,
): Promise<string | null> {
  const since = await firstAdDay(workspaceId);
  if (!since) return null;
  report('Читаю замовлення з CRM', 0, null);
  const [labels, answer] = await Promise.allSettled([
    readLabels(workspaceId),
    askOrders(crm, since),
  ]);
  if (answer.status === 'rejected') throw answer.reason;

  // Сьогоднішній день ще триває, тож його немає і в цифрах реклами.
  const until = addDays(today(), -1);
  const days = answer.value.days.filter(({ day }) => since <= day && day <= until);
  const { currency, warning } = answer.value;
  const own = await inWorkspace(workspaceId, async (tx) => {
    await tx
      .update(crms)
      .set({ syncedAt: new Date(), currency, warning })
      .where(eq(crms.workspaceId, workspaceId));
    return replaceOrders(tx, workspaceId, days);
  });
  const { orders, cancelled } = addUp(own);
  return [
    own.length > 0
      ? `Замовлень із цієї реклами: ${orders}${cancelled > 0 ? `, і ще ${cancelled} скасовано` : ''}.`
      : 'У CRM немає жодного замовлення з мітками цієї реклами. Перевір запит і мітки utm.',
    (labels.status === 'rejected' || !labels.value) &&
      'Журнал змін у Meta не прочитався, тож замовлень зі старими мітками може бракувати.',
  ]
    .filter(Boolean)
    .join(' ');
}
