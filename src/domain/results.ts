import type { AdCard } from './ad';
import { labelOf } from './labels';
import { addDays, daysBetween, type IsoDate, plural } from './time';

/** Що каже про рекламу Meta. Покупки й виручку вона рахує сама. */
export type AdTotals = {
  spend: number;
  impressions: number;
  clicks: number;
  purchases: number;
  revenue: number;
  /** Запуски відео та перегляди до кінця або щонайменше 15 секунд. */
  plays: number;
  thruplays: number;
};

/** Що каже CRM. Коли мітку мають кілька файлів, числа дробові: замовлення поділено між ними. */
export type OrderTotals = {
  /** Без скасованих. */
  orders: number;
  cancelled: number;
  /** Сума замовлень у валюті CRM. */
  income: number;
  /** Скільки з цих замовлень поділено між файлами. */
  split: number;
};

export type Totals = AdTotals & OrderTotals;

export const NOTHING: Totals = {
  spend: 0,
  impressions: 0,
  clicks: 0,
  purchases: 0,
  revenue: 0,
  plays: 0,
  thruplays: 0,
  orders: 0,
  cancelled: 0,
  income: 0,
  split: 0,
};

export function addUp(parts: Partial<Totals>[]): Totals {
  const sum = { ...NOTHING };
  for (const part of parts) {
    for (const name of Object.keys(sum) as (keyof Totals)[]) sum[name] += part[name] ?? 0;
  }
  return sum;
}

/**
 * Чим міряємо успіх: замовленнями з CRM чи покупками, які порахувала Meta. Замовлення важливіші:
 * Meta рахує і скасовані, а інколи й ті, які привела не реклама.
 */
export type Measure = 'orders' | 'purchases';

const WORDS = {
  orders: {
    one: 'замовлення',
    few: 'замовлення',
    many: 'замовлень',
    each: 'замовлення',
    single: 'одне замовлення',
    none: 'жодного',
  },
  purchases: {
    one: 'покупка',
    few: 'покупки',
    many: 'покупок',
    each: 'покупку',
    single: 'одну покупку',
    none: 'жодної',
  },
};

/** Слова, якими сторінка говорить про обране мірило. few це водночас «ціна чого». */
export const wordsOf = (by: Measure) => WORDS[by];

/** Похибка, з якою сходяться поділені замовлення. */
const CRUMB = 1e-6;
const whole = new Intl.NumberFormat('uk-UA');

/** «21», а якщо частину поділено між файлами зі спільною міткою, то «≈21». */
export function roughly(value: number, { split }: Pick<Totals, 'split'>): string {
  const rough = value > CRUMB && (split > 0 || Math.abs(value - Math.round(value)) > CRUMB);
  return `${rough ? '≈' : ''}${whole.format(Math.round(value))}`;
}

export const soldCount = (totals: Totals, by: Measure) =>
  by === 'orders' ? roughly(totals.orders, totals) : whole.format(totals.purchases);

export function soldLabel(totals: Totals, by: Measure): string {
  const { one, few, many } = WORDS[by];
  return `${soldCount(totals, by)} ${plural(Math.round(totals[by]), one, few, many)}`;
}

/** Ціна з тих самих чисел, що й на екрані. null, поки не продано нічого. */
export function costOf(totals: Totals, by: Measure): number | null {
  const sold = Math.round(totals[by]);
  return sold > 0 ? totals.spend / sold : null;
}

export const WEEK = 7;
export const MONTH = 28;

/** Ті самі відрізки, що й в Ads Manager. Усі закінчуються останнім прочитаним днем. */
export type Periods = {
  week: Totals;
  /** Попередній тиждень: з ним порівнюємо, щоб побачити втому. */
  before: Totals;
  month: Totals;
  life: Totals;
};

export const PERIODS = ['week', 'before', 'month', 'life'] as const satisfies (keyof Periods)[];

/** Перший і останній день кожного відрізка. */
export function windowsUntil(until: IsoDate): Record<keyof Periods, [IsoDate, IsoDate]> {
  return {
    week: [addDays(until, 1 - WEEK), until],
    before: [addDays(until, 1 - 2 * WEEK), addDays(until, -WEEK)],
    month: [addDays(until, 1 - MONTH), until],
    life: ['2000-01-01', until],
  };
}

export function addPeriods(parts: Periods[]): Periods {
  const sum = (period: keyof Periods) => addUp(parts.map((part) => part[period]));
  return { week: sum('week'), before: sum('before'), month: sum('month'), life: sum('life') };
}

export type Day = Totals & { day: IsoDate };
export type Span = Totals & { since: IsoDate; until: IsoDate };

/** Стільки стовпчиків ще можна розрізнити в бічній панелі. */
const MAX_SPANS = 40;

/** Історія рівними відрізками: по дню, а довга по тижню або по чотири. Видно й дні без показів. */
export function intoSpans(days: Day[]): Span[] {
  const [start, end] = [days[0]?.day, days.at(-1)?.day];
  if (!start || !end) return [];
  const length = daysBetween(start, end) + 1;
  const size = [1, WEEK].find((days) => length <= days * MAX_SPANS) ?? MONTH;
  const count = Math.ceil(length / size);
  return Array.from({ length: count }, (_, index) => {
    const until = addDays(end, -size * (count - 1 - index));
    const since = index === 0 ? start : addDays(until, 1 - size);
    const inside = days.filter(({ day }) => day >= since && day <= until);
    return { since, until, ...addUp(inside) };
  });
}

export const clickShare = ({ clicks, impressions }: Totals) =>
  impressions > 0 ? clicks / impressions : null;
/** Яка частка побачених показів відео додивилася до кінця або 15 секунд. */
export const holdShare = ({ thruplays, impressions }: Totals) =>
  impressions > 0 ? thruplays / impressions : null;

/** Імовірність, що подій буде не більше ніж count, коли зазвичай їх mean. Розподіл Пуассона. */
export function atMost(count: number, mean: number): number {
  let log = -mean;
  let sum = Math.exp(log);
  for (let k = 1; k <= count; k++) {
    log += Math.log(mean / k);
    sum += Math.exp(log);
  }
  return Math.min(1, sum);
}

/** Так мало покупок випадково трапилося б лише в одному випадку з двадцяти. */
const STOP_RISK = 0.05;
/**
 * Для самих лише останніх тижнів межа суворіша: відрізок щодня новий, тож і нагод помилитися більше.
 * З тією самою межею файл рівно за ціль зупиняли б майже вдвічі частіше, а зіпсований видно майже
 * так само швидко.
 */
const RECENT_STOP_RISK = 0.01;
/** А так багато в одному з пʼяти: помилкова похвала дешевша за помилкову зупинку. */
const WIN_RISK = 0.2;
/** Менше продажів не відрізнити успіх від везіння. */
export const MIN_SOLD = 10;
/** Після стількох цілей без жодного продажу файл варто зупинити: випадково так не щастить. */
export const TARGETS_TO_STOP = Math.ceil(-Math.log(STOP_RISK));

export type Verdict = 'stop' | 'works' | 'even' | 'early';

type Sales = { spend: number; sold: number };

/** Частку замовлення округлюємо проти поспіху: перед зупинкою вгору, перед похвалою вниз. */
const atBest = (sold: number) => Math.ceil(sold - CRUMB);
const atLeast = (sold: number) => Math.floor(sold + CRUMB);

const tooFew = ({ spend, sold }: Sales, target: number, risk: number) =>
  atMost(atBest(sold), spend / target) <= risk;

/**
 * Порівнює продажі з тим, скільки їх було б за цільової ціни. На малих числах ціна продажу скаче
 * випадково, тому дивимося не на неї, а на те, чи міг такий результат вийти сам собою.
 */
export function judge(sales: Sales, target: number): Verdict {
  if (tooFew(sales, target, STOP_RISK)) return 'stop';
  const sold = atLeast(sales.sold);
  if (sold < MIN_SOLD) return 'early';
  return 1 - atMost(sold - 1, sales.spend / target) <= WIN_RISK ? 'works' : 'even';
}

/** Скільки ще можна витратити без нового продажу, доки стане ясно, що пора зупиняти. */
export function leftToStop({ spend, sold }: Sales, target: number): number {
  let low = 0;
  let high = sold * 3 + 5;
  for (let step = 0; step < 40; step++) {
    const middle = (low + high) / 2;
    if (atMost(atBest(sold), middle) <= STOP_RISK) high = middle;
    else low = middle;
  }
  return Math.max(0, high * target - spend);
}

const MIN_IMPRESSIONS = 10_000;
const TIRED_DROP = 0.3;

/** На скільки рідше клікають, ніж тиждень тому. null, якщо показів замало або все гаразд. */
export function tiredness({ week, before }: Periods): number | null {
  if (week.impressions < MIN_IMPRESSIONS || before.impressions < MIN_IMPRESSIONS) return null;
  const [now, then] = [clickShare(week), clickShare(before)];
  if (now === null || !then) return null;
  const drop = 1 - now / then;
  return drop >= TIRED_DROP ? drop : null;
}

export type CreativeKind = 'image' | 'video' | 'set';

export type CreativeAd = {
  /** Номер оголошення в кабінеті. */
  id: string;
  name: string;
  campaign: string;
  objective: string;
  status: string;
  landingUrl: string | null;
  urlTags: string | null;
  /** Перший і останній день показу. Запущене сьогодні стоїть на день пізніше за всі цифри. */
  first: IsoDate;
  last: IsoDate;
  periods: Periods;
};

/** Один файл з усіма оголошеннями, у яких він крутиться. */
export type Creative = {
  /** Та сама реклама на дошці: картинка, текст і розбір. */
  card: AdCard;
  kind: CreativeKind;
  /** Картинка в Meta є, просто ще не завантажена. */
  coverPending: boolean;
  /** Своя ціль цього файла. null: діє загальна ціль кабінету. */
  ownTarget: number | null;
  /** Ціль тесту, для якого файл запустили. Діє, доки файлові не дали своєї. */
  trialTarget: number | null;
  /** Від найдорожчого до найдешевшого. */
  ads: CreativeAd[];
  periods: Periods;
  by: Measure;
};

type Judged = Pick<Creative, 'ads' | 'periods'>;
/** Усе, на чому тримається висновок. */
export type Results = Judged & Pick<Creative, 'by' | 'ownTarget' | 'trialTarget'>;

const lifeOf = (creatives: Judged[]) => addUp(creatives.map(({ periods }) => periods.life));

/** Частка витрат, яку ще можна не помітити: далі сторінка попереджає, що бачить не все. */
export const UNSEEN_SHARE = 0.01;

/** Замовлення видно, лише коли кожне оголошення, на яке йшли гроші, веде на сайт із міткою. */
export const isLabelled = ({ ads }: Pick<Creative, 'ads'>) =>
  ads.every((ad) => ad.periods.life.spend === 0 || labelOf(ad));

/** Менша частка покупок Meta в CRM означає, що мітки губляться дорогою. */
const TRUSTED_SHARE = 0.8;

/**
 * Скільки з того, що рахує Meta, бачить CRM. Свіжі дні важливіші: мітки могли зламати або
 * налагодити нещодавно. Коли покупок за місяць мало, дивимося на весь час.
 */
function coverageOf(creatives: Judged[]) {
  const labelled = creatives.filter(isLabelled);
  const month = addUp(labelled.map(({ periods }) => periods.month));
  const recent = month.purchases >= MIN_SOLD;
  const { orders, cancelled, ...sum } = recent ? month : lifeOf(labelled);
  // Скасовані теж дійшли до CRM, а поділене між файлами разом знову ціле.
  return { ...sum, orders: orders + cancelled, cancelled: 0, split: 0, recent };
}

/**
 * Чи можна судити кабінет за замовленнями. Якщо CRM бачить помітно менше, ніж рахує Meta, креативи
 * виглядали б збитковими лише через загублені мітки.
 */
export function measureOf(creatives: Judged[]): Measure {
  const { orders, purchases } = coverageOf(creatives);
  return orders >= purchases * TRUSTED_SHARE ? 'orders' : 'purchases';
}

/** Мірило всього кабінету: замовлення, якщо їх видно майже для всіх витрат. */
export function mainMeasure(creatives: Creative[]): Measure {
  const seen = lifeOf(creatives.filter(({ by }) => by === 'orders')).spend;
  return seen > 0 && seen >= lifeOf(creatives).spend * TRUSTED_SHARE ? 'orders' : 'purchases';
}

/** Яких замовлень не видно, хоч CRM і прочитано. null, коли сказати нічого. */
export function blindSpot(creatives: Creative[], money: (value: number) => string): string | null {
  const all = lifeOf(creatives);
  const labelled = lifeOf(creatives.filter(isLabelled));
  if (all.spend === 0) return null;
  if (labelled.spend === 0) {
    return 'Жодне оголошення не веде на сайт із мітками utm, тому його замовлень у CRM не впізнати.';
  }
  if (measureOf(creatives) === 'purchases') {
    const { recent, ...seen } = coverageOf(creatives);
    const where = recent ? `За останні ${MONTH} днів у CRM` : 'У CRM';
    return `${where} ${soldLabel(seen, 'orders')}, а за Meta ${soldLabel(seen, 'purchases')}. Схоже, мітки губляться дорогою, тому ціна й висновки поки за Meta.`;
  }
  const unseen = all.spend - labelled.spend;
  if (unseen <= all.spend * UNSEEN_SHARE) return null;
  return mainMeasure(creatives) === 'orders'
    ? `Ще ${money(unseen)} пішло на оголошення без міток utm. Їхніх замовлень у CRM не видно, тож насправді одне замовлення коштує трохи менше.`
    : `Мітки utm мають лише оголошення на ${money(labelled.spend)} з ${money(all.spend)} витрат, тому підсумки поки за Meta.`;
}

/** Менше покупок ще може розійтися з CRM випадково. */
const MIN_DISPUTED = 5;

/** Каже, якщо CRM бачить менше половини того, що рахує Meta: комусь із них тут вірити не можна. */
export function disputeOf({
  by,
  periods: { life },
}: Pick<Creative, 'by' | 'periods'>): string | null {
  const seen = life.orders + life.cancelled;
  if (by !== 'orders' || life.purchases < MIN_DISPUTED || seen * 2 >= life.purchases) return null;
  const found =
    seen < 0.5 ? 'жодного замовлення' : `лише ${soldLabel({ ...life, orders: seen }, 'orders')}`;
  return `За Meta ${soldLabel(life, 'purchases')}, а в CRM з цією міткою ${found}. Або мітка губиться, або Meta приписала собі чужі продажі.`;
}

/**
 * Кабінет називає оголошення активним і тоді, коли його група давно скінчилась, тому дивимося, чи
 * йдуть на нього гроші. Активне без жодного показу запущено щойно.
 */
export const isRunning = ({ ads }: Pick<Creative, 'ads'>) =>
  ads.some(
    ({ status, periods: { week, life } }) =>
      status === 'ACTIVE' && (week.spend > 0 || life.impressions === 0),
  );

const SALES = new Set(['OUTCOME_SALES', 'CONVERSIONS', 'PRODUCT_CATALOG_SALES']);

const OBJECTIVES: Record<string, string> = {
  LINK_CLICKS: 'кліки',
  OUTCOME_TRAFFIC: 'кліки',
  OUTCOME_LEADS: 'заявки',
  LEAD_GENERATION: 'заявки',
  OUTCOME_ENGAGEMENT: 'взаємодію',
  POST_ENGAGEMENT: 'взаємодію',
  MESSAGES: 'повідомлення',
  VIDEO_VIEWS: 'перегляди',
  OUTCOME_AWARENESS: 'охоплення',
  BRAND_AWARENESS: 'охоплення',
  REACH: 'охоплення',
  OUTCOME_APP_PROMOTION: 'встановлення застосунку',
  APP_INSTALLS: 'встановлення застосунку',
};

export const objectiveLabel = (objective: string) =>
  SALES.has(objective) ? 'продажі' : (OBJECTIVES[objective] ?? objective.toLowerCase());

/**
 * На що була налаштована більшість витрат, якщо не на продажі. Тоді Meta шукала не покупців, і
 * погана ціна покупки може бути провиною кампанії, а не файла.
 */
export function otherGoal(creative: Judged): string | null {
  const other = creative.ads.filter((ad) => !SALES.has(ad.objective));
  const spent = addUp(other.map((ad) => ad.periods.life)).spend;
  const first = other[0];
  return first && spent * 2 > creative.periods.life.spend ? objectiveLabel(first.objective) : null;
}

const STATUSES: Record<string, string> = {
  ACTIVE: 'крутиться',
  PAUSED: 'на паузі',
  ADSET_PAUSED: 'група на паузі',
  CAMPAIGN_PAUSED: 'кампанія на паузі',
  PENDING_REVIEW: 'на перевірці',
  IN_PROCESS: 'на перевірці',
  PREAPPROVED: 'на перевірці',
  DISAPPROVED: 'Meta відхилила',
  WITH_ISSUES: 'з помилкою',
  PENDING_BILLING_INFO: 'чекає на оплату',
  ARCHIVED: 'в архіві',
  DELETED: 'видалено',
};

/** Оголошення, яких кабінет більше не показує. */
export const GONE = 'DELETED';

export const statusLabel = (status: string) => STATUSES[status] ?? status.toLowerCase();

export const GROUPS = {
  stop: { title: 'Варто зупинити', note: 'Продажів помітно менше, ніж мало бути за такі гроші.' },
  works: { title: 'Працює', note: 'Продажі дешевші за ціль, і це вже не схоже на везіння.' },
  even: { title: 'На рівні цілі', note: 'Продажів досить, щоб судити, і ціна близька до цілі.' },
  early: { title: 'Рано судити', note: 'Продажів замало, щоб відрізнити успіх від везіння.' },
  lost: { title: 'Не окупились', note: 'Уже вимкнені, а гроші не повернули.' },
} as const;

export type Group = keyof typeof GROUPS;

const targetOf = ({ ownTarget, trialTarget }: Results, target: number | null) =>
  ownTarget ?? trialTarget ?? target;

/** Продажі за два відрізки, за якими судимо файл. */
function salesOf({ by, periods }: Results) {
  const sales = (totals: Totals): Sales => ({ spend: totals.spend, sold: totals[by] });
  return { life: sales(periods.life), month: sales(periods.month) };
}

/** null, поки невідомо, скільки готові платити за продаж. */
export function groupOf(creative: Results, target: number | null): Group | null {
  const goal = targetOf(creative, target);
  if (goal === null) return null;
  const { life, month } = salesOf(creative);
  const verdict = judge(life, goal);
  if (!isRunning(creative)) return verdict === 'stop' ? 'lost' : verdict;
  // Давній успіх ще довго закривав би собою те, що тепер файл уже не окупається.
  return tooFew(month, goal, RECENT_STOP_RISK) ? 'stop' : verdict;
}

/** Чому файл опинився у своїй групі: одним реченням, із числами. */
export function reasonOf(
  creative: Results,
  target: number | null,
  money: (value: number) => string,
): string | null {
  const goal = targetOf(creative, target);
  const group = groupOf(creative, target);
  if (goal === null || group === null) return null;
  const { by, periods } = creative;
  const { life } = salesOf(creative);
  const { few, many } = WORDS[by];
  if (group === 'stop' || group === 'lost') {
    const always = judge(life, goal) === 'stop';
    const totals = always ? periods.life : periods.month;
    const expected = Math.round(totals.spend / goal);
    return `${always ? 'За такі гроші' : `За останні ${MONTH} днів`} мало бути близько ${expected} ${plural(expected, few, many, many)}, є ${soldCount(totals, by)}.`;
  }
  if (group === 'works') {
    const cheaper = Math.round((1 - (costOf(periods.life, by) ?? 0) / goal) * 100);
    return `Ціна ${few} на ${cheaper} % нижча за ціль.${isRunning(creative) ? '' : ' Зараз вимкнено.'}`;
  }
  if (group === 'even') return `Різниця з ціллю ${money(goal)} може бути випадковою.`;
  if (!isRunning(creative)) return 'Вимкнули раніше, ніж стало видно результат.';
  return `Якщо наступні ${money(leftToStop(life, goal))} не дадуть ${few}, варто зупинити.`;
}

/** Файл, на який давно не йдуть гроші: показуємо згорнутим, щоб не заступав живе. */
export const isAsleep = (creative: Creative, until: IsoDate) =>
  creative.periods.month.spend === 0 &&
  creative.ads.every((ad) => daysBetween(ad.last, until) >= MONTH);
