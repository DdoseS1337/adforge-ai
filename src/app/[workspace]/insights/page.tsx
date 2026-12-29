import type { Metadata } from 'next';
import Link from 'next/link';
import { captionOf, ownerName } from '@/domain/ad';
import { FRESH_DAYS, MIN_ADS_FOR_PATTERNS, MIN_OWN_ADS, summarize } from '@/domain/insights';
import { TAXONOMY } from '@/domain/taxonomy';
import { daysLabel, LONG_RUN_DAYS, plural, today } from '@/domain/time';
import { listAds } from '@/server/ads';
import { listBrands } from '@/server/brands';
import { AdCode, Copies, Thumb } from '@/ui/ad-bits';
import { boardUrl } from '@/ui/urls';
import { currentWorkspace } from '../workspace';
import { GapToIdea } from './gap-to-idea';
import { MatrixTable } from './matrix-table';

export const metadata: Metadata = { title: 'Висновки' };

export default async function InsightsPage({
  params,
  searchParams,
}: PageProps<'/[workspace]/insights'>) {
  const workspace = await currentWorkspace((await params).workspace);
  const [ads, brands] = await Promise.all([listAds(workspace.id), listBrands(workspace.id)]);
  const now = today();
  const insights = summarize(ads, brands, now);
  const slug = workspace.slug;
  const by = (await searchParams).by;
  const chosen = insights.matrices.find((item) => item.dimension === by) ?? insights.matrices[0];
  const longestDays = Math.max(1, ...insights.longest.map((ad) => ad.days ?? 0));

  return (
    <main className="w-full max-w-6xl px-4 py-5 md:px-6">
      <h1 className="text-xl font-semibold tracking-tight">Висновки</h1>
      <p className="mt-1 max-w-2xl text-muted">
        Розібрано {insights.analyzed} із {insights.total}. Дата початку відома в {insights.dated}.
        {insights.analyzed > 0 && insights.analyzed < MIN_ADS_FOR_PATTERNS && (
          <> Цього ще мало для звичок: дивись на приклади, а не на кількість.</>
        )}
      </p>

      {insights.analyzed === 0 && insights.longest.length === 0 ? (
        <p className="mt-8 rounded-lg border border-dashed border-line-strong px-5 py-8 text-muted">
          Висновки зʼявляться після першого розбору.{' '}
          <Link href={`/${slug}`} className="font-medium text-accent hover:underline">
            Відкрити дошку
          </Link>
        </p>
      ) : (
        <>
          <Section
            title="Чого немає в нас"
            note="Прийоми, які є щонайменше у двох конкурентів і жодного разу в нашій рекламі."
          >
            {insights.own < MIN_OWN_ADS ? (
              <p className="text-muted">
                Щоб порівняти, додай і розбери хоча б {MIN_OWN_ADS} наші реклами. Зараз їх{' '}
                {insights.own}.
              </p>
            ) : insights.gaps.length === 0 ? (
              <p className="text-muted">Усі поширені прийоми конкурентів у нас уже є.</p>
            ) : (
              <ul className="divide-y divide-line border-y border-line">
                {insights.gaps.slice(0, 8).map((gap) => (
                  <li
                    key={`${gap.dimension}:${gap.value}`}
                    className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3"
                  >
                    <span className="min-w-52 flex-1">
                      <Link
                        href={boardUrl(slug, { [gap.dimension]: gap.value })}
                        className="font-medium hover:underline"
                      >
                        <span className="text-muted">{TAXONOMY[gap.dimension].label}:</span>{' '}
                        <span className="marker ml-0">{gap.label}</span>
                      </Link>
                      <span className="mt-0.5 block text-sm text-muted">
                        {gap.brands.join(', ')}. {gap.ads}{' '}
                        {plural(gap.ads, 'реклама', 'реклами', 'реклам')}
                        {gap.long > 0 && `, ${gap.long} з них ${LONG_RUN_DAYS}+ днів`}
                      </span>
                    </span>
                    <span className="flex gap-1.5">
                      {gap.examples.map((ad) => (
                        <Link
                          key={ad.id}
                          href={boardUrl(slug, { [gap.dimension]: gap.value, ad: ad.no })}
                          title={ad.summary ?? undefined}
                          className="rounded-[3px]"
                        >
                          <Thumb workspace={slug} cover={ad.cover} className="h-14 w-11" />
                          <span className="sr-only">{ad.summary ?? `Реклама ${ad.no}`}</span>
                        </Link>
                      ))}
                    </span>
                    <GapToIdea
                      workspace={slug}
                      title={`Спробувати: ${gap.label.toLowerCase()}`}
                      why={`${TAXONOMY[gap.dimension].label} «${gap.label}» є в конкурентів (${gap.brands.join(', ')}), у нас такого ще не було.`}
                      adNos={gap.examples.map((ad) => ad.no)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section
            title="Тримаються найдовше"
            note={`Реклама інших брендів, яку бачили активною ${LONG_RUN_DAYS} днів і довше. Довгий показ натякає, що вона окупається, але не доводить цього.`}
          >
            {insights.longest.length === 0 ? (
              <p className="text-muted">
                Поки немає. Дату початку дає «Знайти нове» або знімок картки в бібліотеці реклами.
              </p>
            ) : (
              <ol className="grid gap-1">
                {insights.longest.map((ad) => (
                  <li key={ad.id}>
                    <Link
                      href={boardUrl(slug, { sort: 'long', ad: ad.no })}
                      className="group grid grid-cols-[2.75rem_minmax(0,15rem)_1fr] items-center gap-x-4 rounded-md py-1.5 pr-2 hover:bg-surface"
                    >
                      <Thumb workspace={slug} cover={ad.cover} className="h-11 w-11" />
                      <span className="min-w-0">
                        <span className="flex items-baseline gap-2">
                          <AdCode no={ad.no} starred={ad.starred} />
                          <span className="truncate text-sm font-medium">{ownerName(ad)}</span>
                          <Copies ad={ad} />
                        </span>
                        <span className="block truncate text-xs text-muted">
                          {(!ad.analyzed && ad.title) || captionOf(ad)}
                        </span>
                      </span>
                      <span className="flex items-center gap-2.5">
                        <span
                          className="h-3 rounded-r-[4px] bg-accent transition-opacity group-hover:opacity-80"
                          style={{ width: `calc((100% - 5rem) * ${(ad.days ?? 0) / longestDays})` }}
                        />
                        <span className="text-sm whitespace-nowrap tabular-nums">
                          {daysLabel(ad.days ?? 0)}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </Section>

          {chosen && chosen.matrix.rows.length > 0 && (
            <Section
              title="Хто чим бере"
              note="Одна крапка це одна реклама. Натисни на клітинку, щоб побачити приклади."
            >
              <nav aria-label="За якою ознакою порівнювати" className="mb-4 flex flex-wrap gap-1">
                {insights.matrices.map(({ dimension }) => (
                  <Link
                    key={dimension}
                    href={`/${slug}/insights?by=${dimension}`}
                    scroll={false}
                    aria-current={dimension === chosen.dimension ? 'true' : undefined}
                    className="rounded-md px-2.5 py-1 text-sm font-medium text-muted hover:bg-ink/5 aria-[current]:bg-surface aria-[current]:text-ink"
                  >
                    {TAXONOMY[dimension].label}
                  </Link>
                ))}
              </nav>
              <MatrixTable
                workspace={slug}
                dimension={chosen.dimension}
                matrix={chosen.matrix}
                ownKnown={insights.own >= MIN_OWN_ADS}
              />
            </Section>
          )}

          <div className="grid gap-x-12 lg:grid-cols-2">
            <Section
              title={`Нове за ${FRESH_DAYS} днів`}
              note="Почали показувати або щойно зберегли."
            >
              {insights.fresh.length === 0 ? (
                <p className="text-muted">Нічого нового. Час глянути бібліотеки конкурентів.</p>
              ) : (
                <ul className="flex flex-wrap gap-2">
                  {insights.fresh.slice(0, 16).map((ad) => (
                    <li key={ad.id}>
                      <Link
                        href={boardUrl(slug, { ad: ad.no })}
                        title={[ad.brand?.name, ad.summary ?? ad.title].filter(Boolean).join('. ')}
                        className="block rounded-[3px]"
                      >
                        <Thumb
                          workspace={slug}
                          cover={ad.cover}
                          label={ownerName(ad)}
                          className="h-24 w-19"
                        />
                        <span className="sr-only">{ad.summary ?? `Реклама ${ad.no}`}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section title="Пропозиції, що діють" note="Дослівно з реклами, яка ще крутиться.">
              {insights.offers.length === 0 ? (
                <p className="text-muted">Жодної знижки чи подарунка в розібраній рекламі.</p>
              ) : (
                <ul className="divide-y divide-line border-y border-line">
                  {insights.offers.slice(0, 10).map((ad) => (
                    <li key={ad.id}>
                      <Link
                        href={boardUrl(slug, { ad: ad.no })}
                        className="group flex items-baseline gap-3 py-2"
                      >
                        <span className="min-w-0 flex-1 group-hover:underline">{ad.offer}</span>
                        <span className="shrink-0 text-sm text-muted">
                          {ownerName(ad)}
                          {ad.days !== null && `, ${daysLabel(ad.days)}`}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>
        </>
      )}
    </main>
  );
}

function Section({
  title,
  note,
  children,
}: {
  title: string;
  note: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-10">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      <p className="mt-0.5 mb-4 max-w-2xl text-sm text-muted">{note}</p>
      {children}
    </section>
  );
}
