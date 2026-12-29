import clsx from 'clsx';
import Link from 'next/link';
import type { Matrix, MatrixCell } from '@/domain/insights';
import { type Dimension, TAXONOMY, valueDefinition } from '@/domain/taxonomy';
import { LONG_RUN_DAYS, plural } from '@/domain/time';
import { boardUrl } from '@/ui/urls';

const MAX_DOTS = 18;

/** Крапка на рекламу: видно і скільки їх, і скільки з них тримаються довго. */
export function MatrixTable({
  workspace,
  dimension,
  matrix,
  ownKnown,
}: {
  workspace: string;
  dimension: Dimension;
  matrix: Matrix;
  /** Наших реклам досить, щоб порожня клітинка щось означала. */
  ownKnown: boolean;
}) {
  return (
    <>
      {/* relative тримає приховані підписи клітинок усередині прокрутки. */}
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-2xl border-collapse text-left">
          <thead>
            <tr className="border-b border-line-strong align-bottom">
              <th scope="col" className="w-52 py-2 pr-4 text-sm font-medium text-muted">
                {TAXONOMY[dimension].label}
              </th>
              {matrix.columns.map((brand) => (
                <th
                  key={brand.id}
                  scope="col"
                  className={clsx(
                    'px-3 py-2 text-sm font-medium',
                    brand.kind === 'own' && 'bg-surface',
                  )}
                >
                  <span className="block truncate">{brand.name}</span>
                  <span className="block text-xs font-normal text-muted">
                    {brand.kind === 'own' ? 'наш бренд, ' : ''}
                    {brand.ads} {plural(brand.ads, 'реклама', 'реклами', 'реклам')}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.rows.map((row) => {
              const rivals = matrix.columns.filter(
                (brand) => brand.kind === 'competitor' && row.cells[brand.id],
              ).length;
              return (
                <tr key={row.value} className="border-b border-line">
                  <th
                    scope="row"
                    title={valueDefinition(dimension, row.value)}
                    className="py-2 pr-4 text-sm font-medium"
                  >
                    {row.label}
                  </th>
                  {matrix.columns.map((brand) => {
                    const cell = row.cells[brand.id];
                    const missing =
                      brand.kind === 'own' &&
                      !cell &&
                      ownKnown &&
                      rivals >= 2 &&
                      row.value !== 'none';
                    return (
                      <td
                        key={brand.id}
                        className={clsx('h-9 p-0', brand.kind === 'own' && 'bg-surface')}
                      >
                        {cell ? (
                          <Link
                            href={boardUrl(workspace, { brand: brand.id, [dimension]: row.value })}
                            title={cellLabel(cell)}
                            className="flex min-h-9 items-center px-3 hover:bg-accent-soft"
                          >
                            <Dots cell={cell} />
                            <span className="sr-only">{cellLabel(cell)}</span>
                          </Link>
                        ) : (
                          missing && (
                            <span className="px-3 text-sm">
                              <span className="marker ml-0">немає</span>
                            </span>
                          )
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted">
        <span className="flex items-center gap-1.5">
          <Dot long />
          крутиться {LONG_RUN_DAYS} днів і довше
        </span>
        <span className="flex items-center gap-1.5">
          <Dot />
          менше або початок невідомий
        </span>
      </p>
    </>
  );
}

function cellLabel({ ads, long }: MatrixCell): string {
  const total = `${ads} ${plural(ads, 'реклама', 'реклами', 'реклам')}`;
  return long ? `${total}, ${long} з них ${LONG_RUN_DAYS}+ днів` : total;
}

function Dot({ long = false }: { long?: boolean }) {
  return (
    <span
      aria-hidden
      className={clsx(
        'size-2.5 shrink-0 rounded-full border-[1.5px] border-accent',
        long && 'bg-accent',
      )}
    />
  );
}

function Dots({ cell }: { cell: MatrixCell }) {
  const shown = Math.min(cell.ads, MAX_DOTS);
  return (
    <span className="flex flex-wrap items-center gap-0.5 py-1.5">
      {Array.from({ length: shown }, (_, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: крапки однакові й не мають власного стану
        <Dot key={index} long={index < cell.long} />
      ))}
      {cell.ads > shown && (
        <span className="ml-1 text-xs text-muted tabular-nums">+{cell.ads - shown}</span>
      )}
    </span>
  );
}
