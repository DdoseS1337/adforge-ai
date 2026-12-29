import * as z from 'zod';
import { type AdCard, hasNumber } from './ad';
import { type IsoDate, today } from './time';

/**
 * Запуск: оголошення сторінки з однаковим заголовком, які почали крутитися того самого дня.
 * Рекламодавці множать одне оголошення на десятки копій, тому на дошці це одна картка з їхньою
 * кількістю. Картинок Meta не віддає, тож копії з різними картинками теж опиняться разом.
 */
export type Launch = {
  /** Оголошення, яке крутиться найдовше: на нього веде картка. */
  id: string;
  ids: string[];
  title: string;
  startedAt: IsoDate;
};

export type Library = {
  launches: Launch[];
  /** Meta віддала все, що крутиться. Інакше відсутнє у відповіді ще не означає зникле. */
  complete: boolean;
};

const answerSchema = z.object({ estimated_total_count: z.number(), ads: z.array(z.unknown()) });

const adSchema = z
  .object({
    id: z.string().regex(/^\d{5,20}$/),
    page_id: z.union([z.string(), z.number()]).transform(String),
    page_name: z.string(),
    ad_creative_link_title: z.string().nullish(),
    ad_delivery_start_time: z.number(),
  })
  .transform((ad) => ({
    id: ad.id,
    pageId: ad.page_id,
    title: cleanTitle(ad.ad_creative_link_title ?? '', ad.page_name),
    startedAt: today(new Date(ad.ad_delivery_start_time * 1000)),
    started: ad.ad_delivery_start_time,
  }));

/** Карусель повторює назву сторінки й порожні частини, а каталог лишає {{product.name}}. */
function cleanTitle(title: string, pageName: string): string {
  const parts = title
    .split('|')
    .map((part) => part.replace(/\{\{.*?\}\}/g, '').trim())
    .filter((part) => part && part !== pageName);
  return [...new Set(parts)].join(' | ');
}

/** Список приходить рядком JSON усередині JSON. */
function unwrap(text: string): unknown {
  try {
    return JSON.parse(JSON.parse(text).results);
  } catch {
    return null;
  }
}

/** Розбирає відповідь пошуку Meta про одну сторінку. null, якщо це щось інше. */
export function parseLibrary(text: string, pageId: string): Library | null {
  const answer = answerSchema.safeParse(unwrap(text));
  if (!answer.success) return null;

  const { ads, estimated_total_count: total } = answer.data;
  const read = ads.flatMap((ad) => adSchema.safeParse(ad).data ?? []);
  const running = read
    .filter((ad) => ad.pageId === pageId && ad.startedAt <= today())
    .sort((a, b) => a.started - b.started || a.id.localeCompare(b.id));
  const launches = Map.groupBy(running, (ad) => `${ad.startedAt} ${ad.title}`);

  return {
    launches: [...launches.values()].flatMap(([first, ...copies]) =>
      first
        ? {
            id: first.id,
            ids: [first.id, ...copies.map((ad) => ad.id)],
            title: first.title,
            startedAt: first.startedAt,
          }
        : [],
    ),
    complete: read.length === ads.length && total <= ads.length,
  };
}

type Known = Pick<AdCard, 'externalId' | 'copies' | 'endedAt'>;

export type Changes<Card> = {
  fresh: Launch[];
  running: { card: Card; launch: Launch }[];
  gone: Card[];
};

/**
 * Порівнює картки з тим, що крутиться зараз. hidden: номери реклам, картки яких людина видалила.
 * Зниклою вважаємо лише рекламу, яку бібліотека вже показувала: додана вручну могла крутитися в
 * іншій країні.
 */
export function compare<Card extends Known>(
  cards: Card[],
  { launches, complete }: Library,
  hidden: string[],
): Changes<Card> {
  const fresh: Launch[] = [];
  const running: Changes<Card>['running'] = [];
  for (const launch of launches) {
    const same = cards.filter((card) => launch.ids.some((id) => hasNumber(card, id)));
    running.push(...same.map((card) => ({ card, launch })));
    if (same.length === 0 && !launch.ids.some((id) => hidden.includes(id))) fresh.push(launch);
  }

  const alive = new Set(running.map(({ card }) => card));
  const gone = complete
    ? cards.filter((card) => card.copies && card.endedAt === null && !alive.has(card))
    : [];
  return { fresh, running, gone };
}
