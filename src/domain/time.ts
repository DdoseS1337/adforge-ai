/** Дати без часу живуть рядками YYYY-MM-DD: так їх не зсуває часовий пояс. */
export type IsoDate = string;

const DAY = 86_400_000;

/** Скільки днів показу вважаємо довгим: стільки не тримають рекламу, яка не окупається. */
export const LONG_RUN_DAYS = 30;
/** Через скільки днів варто знову глянути, чи реклама ще крутиться. */
export const RECHECK_AFTER_DAYS = 14;

export function today(now = new Date()): IsoDate {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv' }).format(now);
}

export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
}

export type Run = {
  startedAt: IsoDate | null;
  /** Коли людина востаннє бачила рекламу активною. */
  lastSeenAt: IsoDate;
  endedAt: IsoDate | null;
};

/** Рахуємо лише до дня, коли рекламу справді бачили: далі ми цього не знаємо. */
export function runningDays(run: Run): number | null {
  if (!run.startedAt) return null;
  return Math.max(0, daysBetween(run.startedAt, run.endedAt ?? run.lastSeenAt));
}

export function needsRecheck(run: Run, now: IsoDate): boolean {
  return run.endedAt === null && daysBetween(run.lastSeenAt, now) >= RECHECK_AFTER_DAYS;
}

export function plural(count: number, one: string, few: string, many: string): string {
  const tens = Math.abs(count) % 100;
  const ones = tens % 10;
  if (tens > 10 && tens < 20) return many;
  if (ones === 1) return one;
  if (ones > 1 && ones < 5) return few;
  return many;
}

export function daysLabel(days: number): string {
  return `${days} ${plural(days, 'день', 'дні', 'днів')}`;
}

const dateFormat = new Intl.DateTimeFormat('uk-UA', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const asDate = (date: IsoDate) => new Date(`${date}T00:00:00Z`);

export function dateLabel(date: IsoDate): string {
  return dateFormat.format(asDate(date));
}

/** Один день або проміжок: спільні місяць і рік двічі не пише. */
export function rangeLabel(since: IsoDate, until: IsoDate): string {
  return dateFormat.formatRange(asDate(since), asDate(until));
}
