import { ideaNoIn } from './codes';
import {
  addPeriods,
  type Creative,
  groupOf,
  isRunning,
  type Measure,
  MIN_SOLD,
  type Results,
  reasonOf,
  soldLabel,
  TARGETS_TO_STOP,
  type Totals,
  wordsOf,
} from './results';
import type { IsoDate } from './time';

/**
 * Тест ідеї в кабінеті: що перевіряємо й за які гроші, записано до запуску, а висновок рахується за
 * тими самими правилами, що й на сторінці «Креативи». Тест належить ідеї, а не файлу: копії
 * оголошення й новий монтаж того самого ролика перевіряють те саме, а замовлень на кожен замало.
 */

export type Terms = {
  /** Що хочемо дізнатися. */
  question: string;
  /** Скільки готові платити за один продаж. */
  target: number;
  /** Скільки витратити на весь тест. */
  budget: number;
  currency: string;
};

export const OUTCOMES = {
  works: 'Працює',
  fails: 'Не працює',
  unclear: 'Даних замало',
} as const;
export type Outcome = keyof typeof OUTCOMES;

/** Що було відомо, коли людина записала висновок. Цифри далі міняються, а це лишається. */
export type Facts = {
  until: IsoDate;
  by: Measure;
  totals: Totals;
  /** Що тоді казало правило. */
  proposed: Outcome;
};

/** Як оголошення з кодом ідеї показали себе в кабінетах з однією валютою. */
export type Airing = Pick<Creative, 'ads' | 'periods' | 'by'> & {
  /** Картки файлів, від найдорожчого. */
  cards: Pick<Creative['card'], 'no' | 'accountId'>[];
  currency: string;
  /** Перший день показу й останній день, за який відомі цифри. */
  first: IsoDate;
  until: IsoDate;
};

/** Чого в тесту ще немає, те null. */
export type Trial = {
  terms: (Terms & { registeredOn: IsoDate }) | null;
  airing: Airing | null;
  /** Валюти кабінетів, де це оголошення теж показали, хоч у тест вони не входять. */
  elsewhere: string[];
  decision: { outcome: Outcome; decidedOn: IsoDate; facts: Facts } | null;
};

export const BLANK: Trial = { terms: null, airing: null, elsewhere: [], decision: null };

/** Із чого почати умови: чим міряємо продажі в цій валюті й скільки вони коштують зараз. */
export type Baseline = {
  currency: string;
  by: Measure;
  usual: number | null;
  target: number | null;
};

/**
 * Файл належить ідеї, код якої має його найдорожче оголошення з кодом: копію в кабінеті легко
 * перейменувати, а відео в ній те саме.
 */
export const ideaNoOf = ({ ads }: Pick<Creative, 'ads'>): number | null =>
  ads.map(({ name }) => ideaNoIn(name)).find((no) => no !== null) ?? null;

type Cabinet = Pick<Airing, 'currency' | 'until'> & { files: Creative[] };

/** Що кабінети показали за кожною ідеєю. Різних валют не складаємо: на кожну свій результат. */
export function airingsIn(cabinets: Cabinet[]): Map<number, Airing[]> {
  const shown = cabinets.flatMap(({ files, ...cabinet }) =>
    files.flatMap((file) => {
      const no = ideaNoOf(file);
      return no !== null && file.periods.life.impressions > 0 ? [{ no, file, ...cabinet }] : [];
    }),
  );
  return new Map(
    [...Map.groupBy(shown, ({ no }) => no)].map(([no, own]) => [
      no,
      [...Map.groupBy(own, ({ currency }) => currency)].map(([currency, parts]) => ({
        currency,
        // Коли кабінетів кілька, про всі разом знаємо лише до найдавнішого з останніх днів.
        until: parts.map(({ until }) => until).sort()[0] ?? '',
        ...addFiles(parts.map(({ file }) => file)),
      })),
    ]),
  );
}

function addFiles(files: Creative[]): Omit<Airing, 'currency' | 'until'> {
  const sorted = files.toSorted((a, b) => b.periods.life.spend - a.periods.life.spend);
  const ads = sorted.flatMap((file) => file.ads);
  const shown = ads.filter(({ periods }) => periods.life.impressions > 0);
  return {
    cards: sorted.map(({ card: { no, accountId } }) => ({ no, accountId })),
    ads,
    periods: addPeriods(sorted.map(({ periods }) => periods)),
    // Якщо замовлень хоч одного файла не видно, чесно порівняти їх можна лише за Meta.
    by: files.every(({ by }) => by === 'orders') ? 'orders' : 'purchases',
    first: shown.map(({ first }) => first).sort()[0] ?? '',
  };
}

/** Скільки грошей радимо на тест: за меншої кількості продажів успіх від везіння не відрізнити. */
export const fairBudget = (target: number) => Math.round(target * MIN_SOLD);
/** Після такої суми без жодного продажу зупиняємо, хоч би скільки ще лишалося. */
export const stopAfter = (target: number) => target * TARGETS_TO_STOP;

const judged = (airing: Airing, { target }: Terms): Results => ({
  ...airing,
  ownTarget: target,
  trialTarget: null,
});

const isSpent = ({ periods }: Airing, { budget }: Terms) => periods.life.spend >= budget;

/** Що каже правило. null: тест ще триває. */
export function proposalOf(airing: Airing, terms: Terms): Outcome | null {
  const group = groupOf(judged(airing, terms), null);
  if (group === 'stop' || group === 'lost') return 'fails';
  if (group === 'works') return 'works';
  return isSpent(airing, terms) || !isRunning(airing) ? 'unclear' : null;
}

/** Чому правило так вважає: одним реченням, із числами. */
export function whyOf(
  airing: Airing,
  terms: Terms,
  money: (value: number) => string,
): string | null {
  const results = judged(airing, terms);
  const { by, periods } = airing;
  // Гроші скінчилися, а продажів ще замало: порада чекати далі тут уже не до речі.
  if (groupOf(results, null) === 'early' && isRunning(airing) && isSpent(airing, terms)) {
    const { few, none } = wordsOf(by);
    return Math.round(periods.life[by]) === 0
      ? `Гроші на тест витрачено без ${none} ${few}, але за таку суму це ще може бути випадковість.`
      : `Гроші на тест витрачено, а ${soldLabel(periods.life, by)} замало, щоб відрізнити успіх від везіння.`;
  }
  return reasonOf(results, null, money);
}

/** На якому кроці тест: від цього залежить, що показати й про що попросити. */
export type Stage = 'blank' | 'waiting' | 'unplanned' | 'running' | 'proposed' | 'decided';

export function stageOf({ terms, airing, decision }: Trial): Stage {
  if (decision) return 'decided';
  if (!terms) return airing ? 'unplanned' : 'blank';
  if (!airing) return 'waiting';
  return proposalOf(airing, terms) ? 'proposed' : 'running';
}

/** Те саме словами, для списку. null: оголошення ще не показували. */
export function stageLabel({ terms, airing, decision }: Trial): string | null {
  if (decision) return OUTCOMES[decision.outcome];
  if (!airing) return null;
  if (!terms) return 'Уже в кабінеті, а умов тесту немає';
  const proposal = proposalOf(airing, terms);
  return proposal
    ? `Схоже, ${OUTCOMES[proposal].toLowerCase()}: підтверди висновок`
    : 'Тест триває';
}

/** Чому умови вже не змінити. null: ще можна. */
export function lockOf({ terms, airing, decision }: Trial, now: IsoDate): string | null {
  if (decision) return 'Висновок уже записано, тому умови не міняються.';
  // Записане вже після запуску можна виправити того самого дня: у сумі легко помилитися.
  if (terms && airing && terms.registeredOn < now) {
    return 'Оголошення вже показали людям, тому умови не міняються.';
  }
  return null;
}

/** Чи записано умови аж тоді, коли цифри вже було видно. */
export const isLate = ({ terms, airing }: Trial) =>
  Boolean(terms && airing && terms.registeredOn > airing.first);

/**
 * Чи змінилися цифри, відколи записано висновок. Замовлення приходять і скасовуються й тоді, коли
 * оголошення вже вимкнено, тож самих витрат не досить.
 */
export function hasNews({ airing, decision }: Trial): boolean {
  if (!airing || !decision) return true;
  const { by, totals } = decision.facts;
  const { life } = airing.periods;
  return airing.by !== by || life.spend !== totals.spend || life[by] !== totals[by];
}

/** Що правило каже тепер, якщо відколи записано висновок воно передумало. */
export function newOpinionOf({ terms, airing, decision }: Trial): Outcome | null {
  if (!terms || !airing || !decision) return null;
  const now = proposalOf(airing, terms);
  return now === decision.outcome || now === decision.facts.proposed ? null : now;
}
