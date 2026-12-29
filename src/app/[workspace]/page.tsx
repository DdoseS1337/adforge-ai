import Link from 'next/link';
import { awaitsAnalysis, filterAds, isFiltered, parseFilter } from '@/domain/ad';
import { plural } from '@/domain/time';
import { getAd, listAds } from '@/server/ads';
import { listBrands } from '@/server/brands';
import { boardUrl } from '@/ui/urls';
import { AdPanel } from './ad-panel';
import { AnalyzeStrip } from './analyze-strip';
import { Grid } from './grid';
import { IntakeProvider } from './intake';
import { Toolbar } from './toolbar';
import { Welcome } from './welcome';
import { currentWorkspace } from './workspace';

/** Скільки карток малюємо одразу: далі сторінка важчає, а людина все одно фільтрує. */
const PAGE = 120;

export default async function Board({ params, searchParams }: PageProps<'/[workspace]'>) {
  const workspace = await currentWorkspace((await params).workspace);
  const query = await searchParams;
  const filter = parseFilter(query);
  const [all, brands] = await Promise.all([listAds(workspace.id), listBrands(workspace.id)]);
  const filtered = isFiltered(filter);
  // Реклама з нашого кабінету має свою сторінку. Тут вона потрібна, лише коли її шукають.
  const ours = all.filter((item) => item.accountId);
  const board = filtered ? all : all.filter((item) => !item.accountId);
  const chosen = filterAds(board, filter);

  const url = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(
      Object.entries(query).flatMap(([name, value]) =>
        typeof value === 'string' ? [[name, value]] : [],
      ),
    );
    for (const [name, value] of Object.entries(changes)) {
      if (value === null) next.delete(name);
      else next.set(name, value);
    }
    return `/${workspace.slug}${next.size ? `?${next}` : ''}`;
  };

  const selected = Number(query.ad) || null;
  const ad = selected ? await getAd(workspace.id, selected) : null;
  const place = chosen.findIndex((item) => item.no === selected);
  const step = (offset: number) => {
    const target = place === -1 ? undefined : chosen[place + offset];
    return target ? url({ ad: String(target.no) }) : null;
  };

  const shown = chosen.slice(0, Math.max(PAGE, Number(query.show) || 0));
  const waiting = all.filter(awaitsAnalysis);
  const names = brands.map(({ id, name }) => ({ id, name }));
  const known = names.some((brand) => brand.id === filter.brand);

  return (
    <IntakeProvider
      workspace={workspace.slug}
      brandId={known ? filter.brand : null}
      emptyAd={ad?.media.length === 0 ? ad.no : null}
    >
      <div className="flex flex-1 items-start">
        <main className="min-w-0 flex-1 px-4 py-5 md:px-6">
          <header className="mb-4 flex flex-wrap items-baseline gap-x-3">
            <h1 className="text-xl font-semibold tracking-tight">Дошка</h1>
            <p className="text-sm text-muted">
              {filtered
                ? `Знайдено ${chosen.length} із ${all.length}`
                : `${board.length} ${plural(board.length, 'реклама', 'реклами', 'реклам')}`}
              {!filtered && ours.length > 0 && (
                <>
                  , ще{' '}
                  <Link
                    href={boardUrl(workspace.slug, { brand: ours[0]?.brand?.id ?? 'none' })}
                    className="font-medium text-accent hover:underline"
                  >
                    {ours.length} {plural(ours.length, 'наша', 'наші', 'наших')} з кабінету
                  </Link>
                </>
              )}
            </p>
            {board.length > 0 && (
              <p className="ml-auto text-sm text-muted">
                Додати:{' '}
                <kbd className="code rounded border border-line bg-surface px-1.5 py-0.5">
                  Ctrl+V
                </kbd>{' '}
                зі знімком або посиланням
              </p>
            )}
          </header>
          {board.length === 0 && !filtered ? (
            <Welcome workspace={workspace.slug} hasCompetitors={brands.length > 0} />
          ) : (
            <div className="grid gap-4">
              <Toolbar filter={filter} brands={names} />
              <AnalyzeStrip
                workspace={workspace.slug}
                unread={waiting.length}
                ours={waiting.filter((item) => item.accountId).length}
              />
              {shown.length > 0 ? (
                <Grid
                  workspace={workspace.slug}
                  ads={shown}
                  selected={selected}
                  hrefFor={(no) => url({ ad: String(no) })}
                />
              ) : (
                <p className="py-16 text-center text-muted">
                  За цими фільтрами нічого немає.{' '}
                  <Link
                    href={`/${workspace.slug}`}
                    className="font-medium text-accent hover:underline"
                  >
                    Показати всю рекламу
                  </Link>
                </p>
              )}
              {chosen.length > shown.length && (
                <Link
                  href={url({ show: String(shown.length + PAGE) })}
                  scroll={false}
                  className="justify-self-center font-medium text-accent hover:underline"
                >
                  Показати ще {Math.min(PAGE, chosen.length - shown.length)}
                </Link>
              )}
            </div>
          )}
        </main>
        {ad && (
          <AdPanel
            key={ad.no}
            workspace={workspace.slug}
            ad={ad}
            brands={names}
            links={{ close: url({ ad: null }), previous: step(-1), next: step(1) }}
          />
        )}
      </div>
    </IntakeProvider>
  );
}
