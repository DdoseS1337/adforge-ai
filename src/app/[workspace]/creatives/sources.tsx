import type { Creative, Measure } from '@/domain/results';
import { dateLabel, plural } from '@/domain/time';
import { listOtherOrders, type OtherOrders } from '@/server/orders';
import type { AdAccount, Crm, Workspace } from '@/server/schema';
import { Connect } from './connect';
import { CrmForm, UnlinkCrm } from './crm';
import { Unlink } from './unlink';

/** Звідки взялися цифри, що ще можна підключити й що відʼєднати. */
export async function Sources({
  workspace,
  accounts,
  account,
  creatives,
  crm,
  by,
}: {
  workspace: Workspace;
  accounts: AdAccount[];
  account: AdAccount;
  creatives: Creative[];
  crm: Crm | null;
  by: Measure;
}) {
  const others = crm ? await listOtherOrders(workspace.id) : [];
  return (
    <section className="mt-12 max-w-2xl border-t border-line pt-5 text-sm text-muted">
      <h2 className="font-semibold text-ink">Звідки цифри</h2>
      {by === 'orders' ? (
        <p className="mt-1">
          Витрати рахує Meta, а замовлення CRM. Замовлення належить тому креативу, чию мітку utm
          воно має, і стоїть у дні, коли людина його зробила. Скасованих тут немає, проте частину
          свіжих іще можуть скасувати. Покупки за Meta рахує сама Meta, разом зі скасованими.
        </p>
      ) : (
        <p className="mt-1">
          Витрати й покупки рахує Meta. Покупку вона дописує ще кілька днів після показу, тому
          останній тиждень може поліпшитися. Скасовані замовлення вона теж рахує: точний продаж знає
          лише CRM.
        </p>
      )}
      {!workspace.isDemo && (
        <>
          <p className="mt-2">
            Кабінет «{account.name}»{crm && ' і CRM'} AdForge лише читає: змінити там він нічого не
            може.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Unlink
              workspace={workspace.slug}
              account={{ id: account.id, name: account.name }}
              creatives={creatives.length}
            />
            {crm && <UnlinkCrm workspace={workspace.slug} />}
          </div>
        </>
      )}
      <div className="mt-4 grid gap-3">
        {others.length > 0 && <Others rows={others} />}
        {!workspace.isDemo && (
          <>
            <details>
              <summary className="font-medium text-ink">
                {crm ? 'Змінити запит до CRM' : 'Підключити замовлення з CRM'}
              </summary>
              <CrmForm
                workspace={workspace.slug}
                current={crm && { connector: crm.connector, tool: crm.tool, query: crm.query }}
              />
            </details>
            <details>
              <summary className="font-medium text-ink">Підключити ще один кабінет</summary>
              <Connect
                workspace={workspace.slug}
                linked={accounts.map(({ externalId }) => externalId)}
              />
            </details>
          </>
        )}
      </div>
    </section>
  );
}

const SHOWN = 20;
const count = new Intl.NumberFormat('uk-UA');

/** Замовлення, які є в CRM, але не належать жодному оголошенню: видно, якої реклами ще бракує. */
function Others({ rows }: { rows: OtherOrders[] }) {
  const rest = rows.length - SHOWN;
  return (
    <details>
      <summary className="font-medium text-ink">
        Замовлення з іншими мітками,{' '}
        {count.format(rows.reduce((sum, { orders }) => sum + orders, 0))}
      </summary>
      <p className="mt-1.5">
        Таких міток у підключених кабінетах немає: замовлення привела інша реклама, або мітка
        дорогою змінилася. На картках їх не враховано.
      </p>
      <table className="mt-2 w-full tabular-nums">
        <thead>
          <tr className="text-right text-xs">
            <th scope="col" className="py-1 text-left font-normal">
              Мітка
            </th>
            <th scope="col" className="py-1 pl-3 font-normal">
              Замовлення
            </th>
            <th scope="col" className="py-1 pl-3 font-normal">
              Скасовано
            </th>
            <th scope="col" className="py-1 pl-3 font-normal">
              Останнє
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, SHOWN).map(({ source, medium, campaign, content, ...row }) => (
            <tr
              key={JSON.stringify([source, medium, campaign, content])}
              className="border-t border-line text-right text-ink"
            >
              <th scope="row" className="py-1.5 text-left font-normal wrap-anywhere">
                {campaign || 'Без назви кампанії'}
                <span className="block text-xs text-muted">
                  {[source, medium, content].filter(Boolean).join(', ')}
                </span>
              </th>
              <td className="py-1.5 pl-3">{count.format(row.orders)}</td>
              <td className="py-1.5 pl-3">{count.format(row.cancelled)}</td>
              <td className="py-1.5 pl-3 sm:whitespace-nowrap">{dateLabel(row.last)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rest > 0 && (
        <p className="mt-2">
          І ще {rest} {plural(rest, 'мітка', 'мітки', 'міток')}, де замовлень менше.
        </p>
      )}
    </details>
  );
}
