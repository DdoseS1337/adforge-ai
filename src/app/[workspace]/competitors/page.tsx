import type { Metadata } from 'next';
import { unknownAdvertisers } from '@/domain/brand';
import { googleLibraryUrl, metaLibraryUrl } from '@/domain/links';
import { today } from '@/domain/time';
import { listAds } from '@/server/ads';
import { type BrandRow, listBrands } from '@/server/brands';
import { currentWorkspace } from '../workspace';
import { AddSites } from './add-sites';
import { BrandLine } from './brand-line';
import { CollectHeader } from './collect-header';
import { NewFaces } from './new-faces';

export const metadata: Metadata = { title: 'Конкуренти' };

export default async function Competitors({ params }: PageProps<'/[workspace]/competitors'>) {
  const workspace = await currentWorkspace((await params).workspace);
  const [brands, ads] = await Promise.all([listBrands(workspace.id), listAds(workspace.id)]);
  const advertisers = unknownAdvertisers(ads);
  const own = brands.filter((brand) => brand.kind === 'own');
  const competitors = brands.filter((brand) => brand.kind === 'competitor');
  const now = today();

  const line = (brand: BrandRow) => (
    <BrandLine
      key={brand.id}
      workspace={workspace.slug}
      now={now}
      brand={{
        id: brand.id,
        name: brand.name,
        domain: brand.domain,
        kind: brand.kind,
        socials: brand.socials,
        iconSha256: brand.iconSha256,
        metaPageId: brand.metaPageId,
        reviewedAt: brand.reviewedAt,
        ads: brand.ads,
        running: brand.running,
      }}
      libraries={{
        meta: metaLibraryUrl({
          pageId: brand.metaPageId,
          domain: brand.domain,
          name: brand.name,
          country: workspace.country,
        }),
        google: brand.domain
          ? googleLibraryUrl({ domain: brand.domain, country: workspace.country })
          : null,
      }}
    />
  );

  return (
    <main className="w-full max-w-5xl px-4 py-5 md:px-6">
      <CollectHeader
        workspace={workspace.slug}
        brands={brands.length}
        withPage={brands.filter((brand) => brand.metaPageId).length}
      />

      <AddSites workspace={workspace.slug} kind="competitor" />
      {advertisers.length > 0 && <NewFaces workspace={workspace.slug} advertisers={advertisers} />}

      {own.length > 0 ? (
        <section className="mt-8">
          <h2 className="mb-2 text-sm font-semibold">Наш бренд</h2>
          <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
            {own.map(line)}
          </ul>
        </section>
      ) : (
        <section className="mt-8">
          <h2 className="text-sm font-semibold">Наш бренд</h2>
          <p className="mt-0.5 text-sm text-muted">
            Додай свій сайт і кілька своїх реклам: тоді «Висновки» покажуть, чого немає в нас.
          </p>
          <AddSites workspace={workspace.slug} kind="own" />
        </section>
      )}

      <section className="mt-8">
        <h2 className="mb-2 text-sm font-semibold">
          Конкуренти{competitors.length > 0 && `, ${competitors.length}`}
        </h2>
        {competitors.length > 0 ? (
          <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
            {competitors.map(line)}
          </ul>
        ) : (
          <p className="rounded-lg border border-dashed border-line-strong px-5 py-8 text-muted">
            Почни з пʼяти-десяти сайтів, з якими вас порівнюють покупці.
          </p>
        )}
      </section>
    </main>
  );
}
