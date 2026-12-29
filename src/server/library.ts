import { compare, type Library, parseLibrary } from '@/domain/library';
import { metaAdUrl } from '@/domain/links';
import { today } from '@/domain/time';
import { createAd, listAds, updateAd } from './ads';
import { markReviewed } from './brands';
import { askMeta, type Question } from './meta';
import type { Brand } from './schema';

/** Стільки оголошень Meta віддає за раз, наступної частини немає. */
const ADS_PER_PAGE = 50;

/** Питає Meta, що зараз крутиться на сторінках. Немає сторінки у відповіді: Meta промовчала. */
export async function askLibrary(
  pageIds: string[],
  country: string,
): Promise<Map<string, Library>> {
  const answers = await askMeta(
    pageIds.map(
      (pageId): Question<Library> => ({
        tool: 'ads_library_search',
        input: {
          page_ids: [pageId],
          countries: [country],
          ad_active_status: 'ACTIVE',
          limit: ADS_PER_PAGE,
        },
        read: (text) => parseLibrary(text, pageId),
      }),
    ),
  );
  return new Map(
    pageIds.flatMap((pageId, index) => {
      const library = answers[index];
      return library ? [[pageId, library] as const] : [];
    }),
  );
}

/** Звіряє дошку з відповіддю Meta: додає нове, оновлює знайоме, позначає зникле. */
export async function saveLibrary(workspaceId: string, brand: Brand, library: Library) {
  const cards = (await listAds(workspaceId)).filter((ad) => ad.source === 'meta');
  const { fresh, running, gone } = compare(cards, library, brand.hiddenAds);

  for (const { id, ids, title, startedAt } of fresh) {
    await createAd(workspaceId, {
      brandId: brand.id,
      source: 'meta',
      externalId: id,
      link: metaAdUrl(id),
      startedAt,
      title,
      copies: ids,
    });
  }
  for (const { card, launch } of running) {
    // Оголошення, на яке веде картка, могли вимкнути, а копії крутяться далі.
    const stopped = card.externalId !== null && !launch.ids.includes(card.externalId);
    const free = !cards.some((other) => other.externalId === launch.id);
    await updateAd(workspaceId, card.no, {
      brandId: card.brand?.id ?? brand.id,
      startedAt: card.startedAt ?? launch.startedAt,
      lastSeenAt: today(),
      endedAt: null,
      title: launch.title,
      copies: launch.ids,
      ...(stopped && free && { externalId: launch.id, link: metaAdUrl(launch.id) }),
    });
  }
  const vanished = gone.filter((card) => card.brand?.id === brand.id);
  for (const { no, startedAt, lastSeenAt } of vanished) {
    // Коли саме зникла, не знаємо, тож рахуємо до дня, коли її бачили востаннє.
    const endedAt = startedAt && startedAt > lastSeenAt ? startedAt : lastSeenAt;
    await updateAd(workspaceId, no, { endedAt });
  }
  await markReviewed(workspaceId, brand.id);
  return { added: fresh.length, gone: vanished.length };
}
