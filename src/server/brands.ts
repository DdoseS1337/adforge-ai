import { desc, eq, isNull, sql } from 'drizzle-orm';
import { matchBrand } from '@/domain/brand';
import type { BrandKind } from '@/domain/insights';
import type { Site } from '@/domain/links';
import type { Profile } from '@/domain/socials';
import { today } from '@/domain/time';
import { inWorkspace, type Tx } from './db';
import { UserError } from './errors';
import { storeIcon } from './media';
import { ads, analyses, type Brand, brands } from './schema';
import { readSite } from './site';

export type BrandRow = Brand & { ads: number; running: number; lastAddedAt: string | null };

export function listBrands(workspaceId: string): Promise<BrandRow[]> {
  return inWorkspace(workspaceId, async (tx) => {
    const counts = tx
      .select({
        brandId: ads.brandId,
        ads: sql<number>`count(*)::int`.as('ads_count'),
        running: sql<number>`(count(*) filter (where ${ads.endedAt} is null))::int`.as('running'),
        lastAddedAt: sql<string>`max(${ads.createdAt} at time zone 'Europe/Kyiv')::date::text`.as(
          'last_added_at',
        ),
      })
      .from(ads)
      .groupBy(ads.brandId)
      .as('counts');
    const rows = await tx
      .select()
      .from(brands)
      .leftJoin(counts, eq(counts.brandId, brands.id))
      .orderBy(sql`${brands.kind} = 'own' desc`, brands.createdAt);
    return rows.map(({ brands: brand, counts: count }) => ({
      ...brand,
      ads: count?.ads ?? 0,
      running: count?.running ?? 0,
      lastAddedAt: count?.lastAddedAt ?? null,
    }));
  });
}

export type AddedBrand =
  { status: 'added'; brand: Brand; warning: string | null } | { status: 'exists'; brand: Brand };

/** Що головна сторінка розповідає про бренд. Якщо вона не прочиталася, повертаємо причину. */
async function readProfile(workspaceId: string, domain: string) {
  const site = await readSite(domain);
  if (!site.ok) return { name: null, warning: site.reason, details: {} };
  const { name, description, socials } = site.homepage;
  const iconSha256 = site.icon ? await storeIcon(workspaceId, site.icon) : null;
  return { name, warning: null, details: { description, socials, iconSha256 } };
}

/**
 * Віддає рекламу без бренду тим, чию назву Claude прочитав на знімку. Потрібно щоразу, коли
 * бренд зʼявився або змінив назву: реклама могла прийти на дошку раніше за нього.
 */
async function claimAds(tx: Tx) {
  const known = await tx.select().from(brands);
  const waiting = await tx
    .selectDistinctOn([analyses.adId], { adId: analyses.adId, payload: analyses.payload })
    .from(analyses)
    .innerJoin(ads, eq(ads.id, analyses.adId))
    .where(isNull(ads.brandId))
    .orderBy(analyses.adId, desc(analyses.createdAt));
  for (const { adId, payload } of waiting) {
    const brand = payload.advertiser && matchBrand(known, payload.advertiser);
    if (brand) await tx.update(ads).set({ brandId: brand.id }).where(eq(ads.id, adId));
  }
}

type NewBrand = { kind: BrandKind; name?: string };

export function addBrand(workspaceId: string, site: Site, input: NewBrand): Promise<AddedBrand> {
  return 'domain' in site
    ? addByDomain(workspaceId, site.domain, input)
    : addByPage(workspaceId, site.profile, input);
}

/** Якщо сайт не прочитався, бренд усе одно зберігаємо. */
async function addByDomain(
  workspaceId: string,
  domain: string,
  input: NewBrand,
): Promise<AddedBrand> {
  const existing = await findBrandByDomain(workspaceId, domain);
  if (existing) return { status: 'exists', brand: existing };

  const profile = await readProfile(workspaceId, domain);
  const brand = await inWorkspace(workspaceId, async (tx) => {
    const [created] = await tx
      .insert(brands)
      .values({
        workspaceId,
        kind: input.kind,
        domain,
        name: input.name || profile.name || domain,
        ...profile.details,
      })
      .onConflictDoNothing({ target: [brands.workspaceId, brands.domain] })
      .returning();
    if (created) await claimAds(tx);
    return created;
  });
  if (brand) return { status: 'added', brand, warning: profile.warning };

  const added = await findBrandByDomain(workspaceId, domain);
  if (!added) throw new Error('Бренд не зберігся');
  return { status: 'exists', brand: added };
}

/** Бренд без сайту. Якщо він уже є, але без цієї сторінки, лише дописуємо її. */
function addByPage(
  workspaceId: string,
  { network, url, handle }: Profile,
  { kind, name }: NewBrand,
): Promise<AddedBrand> {
  return inWorkspace(workspaceId, async (tx) => {
    const known = await tx.select().from(brands);
    const linked = known.find(
      (brand) => brand.socials[network]?.toLowerCase() === url.toLowerCase(),
    );
    if (linked) return { status: 'exists', brand: linked };

    const withoutPage = known.filter((brand) => !brand.socials[network]);
    const same = matchBrand(withoutPage, handle);
    const socials = { ...same?.socials, [network]: url };
    const [brand] = same
      ? await tx.update(brands).set({ socials }).where(eq(brands.id, same.id)).returning()
      : await tx
          .insert(brands)
          .values({ workspaceId, kind, name: name || handle, socials })
          .returning();
    if (!brand) throw new Error('Бренд не зберігся');
    await claimAds(tx);
    return same ? { status: 'exists', brand } : { status: 'added', brand, warning: null };
  });
}

async function findBrandByDomain(workspaceId: string, domain: string): Promise<Brand | null> {
  const [found] = await inWorkspace(workspaceId, (tx) =>
    tx.select().from(brands).where(eq(brands.domain, domain)).limit(1),
  );
  return found ?? null;
}

/** Додає рекламодавців зі знімків до конкурентів і віддає їм їхню рекламу. */
export function adoptAdvertisers(workspaceId: string, names: string[]): Promise<string[]> {
  return inWorkspace(workspaceId, async (tx) => {
    const known = await tx.select().from(brands);
    const added: string[] = [];
    for (const name of names) {
      if (matchBrand(known, name)) continue;
      known.push(
        ...(await tx.insert(brands).values({ workspaceId, kind: 'competitor', name }).returning()),
      );
      added.push(name);
    }
    await claimAds(tx);
    return added;
  });
}

/** Змінює бренд. Новий сайт одразу читаємо й повертаємо причину, якщо він не прочитався. */
export async function updateBrand(
  workspaceId: string,
  brandId: string,
  changes: { name: string; domain: string | null; metaPageId: string | null },
): Promise<string | null> {
  const [current] = await inWorkspace(workspaceId, (tx) =>
    tx.select().from(brands).where(eq(brands.id, brandId)).limit(1),
  );
  if (!current) throw new UserError('Такого бренду вже немає.');

  const { domain } = changes;
  const moved = domain !== null && domain !== current.domain;
  const owner = moved ? await findBrandByDomain(workspaceId, domain) : null;
  if (owner) throw new UserError(`Цей сайт уже має «${owner.name}».`);

  const profile = moved ? await readProfile(workspaceId, domain) : null;
  // У бренду без сайту сторінки соцмереж указала людина: сайт їх лише доповнює.
  const socials = { ...profile?.details.socials, ...(current.domain ? {} : current.socials) };
  await inWorkspace(workspaceId, async (tx) => {
    await tx
      .update(brands)
      .set({ ...changes, ...profile?.details, ...(profile && { socials }) })
      .where(eq(brands.id, brandId));
    await claimAds(tx);
  });
  return profile?.warning ?? null;
}

export async function markReviewed(workspaceId: string, brandId: string) {
  await inWorkspace(workspaceId, (tx) =>
    tx.update(brands).set({ reviewedAt: today() }).where(eq(brands.id, brandId)),
  );
}

/** Реклама лишається на дошці без бренду: її збирала людина, губити її не можна. */
export async function deleteBrand(workspaceId: string, brandId: string) {
  await inWorkspace(workspaceId, async (tx) => {
    await tx.update(ads).set({ brandId: null }).where(eq(ads.brandId, brandId));
    await tx.delete(brands).where(eq(brands.id, brandId));
  });
}
