import * as z from 'zod';
import type { Label } from './labels';
import type { IsoDate } from './time';

/** Замовлення з CRM: як прочитати те, що повернув запит людини. */

/** Усі замовлення одного дня з однаковими мітками. */
export type OrderDay = Label & {
  /** День, коли людина замовила. */
  day: IsoDate;
  /** Без скасованих: вони стоять окремо. */
  orders: number;
  cancelled: number;
  revenue: number;
};

export type Orders = {
  currency: string | null;
  days: OrderDay[];
  /** Конектор сам каже, що цифри неповні. */
  warning: string | null;
};

const tag = z
  .string()
  .nullable()
  .transform((value) => value?.trim() ?? '');
/** Великі числа база віддає рядками. */
const number = z
  .union([z.number(), z.string().min(1)])
  .transform(Number)
  .pipe(z.number());
const count = number.pipe(z.int().nonnegative());

const row = z
  .object({
    day: z.iso.date(),
    source: tag,
    medium: tag,
    campaign: tag,
    content: tag,
    currency: z.string().regex(/^[A-Z]{3}$/),
    orders: count,
    cancelled: count,
    // Сума без жодного рядка в базі це null.
    revenue: number.nullable().transform((sum) => sum ?? 0),
  })
  .refine(({ orders, cancelled }) => cancelled <= orders, { path: ['cancelled'] });

const parse = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

type Table = {
  rows?: unknown;
  columns?: string[];
  truncated?: boolean;
  data_warning?: string | null;
};

/** Рядки таблиці, хоч би як їх загорнув конектор. null, якщо це не таблиця, а, скажімо, помилка. */
function rowsOf({ rows, columns, truncated }: Table): unknown[] | null {
  if (!Array.isArray(rows)) return null;
  if (truncated) {
    throw new Error('CRM віддала не всі рядки. Загорни запит у json_agg, як у прикладі.');
  }
  const named = rows.map((cells) =>
    Array.isArray(cells) && columns
      ? Object.fromEntries(columns.map((name, index) => [name, cells[index]]))
      : cells,
  );
  const [only, ...others] = named.length === 1 ? Object.values(named[0] ?? {}) : [undefined, 0];
  if (others.length > 0) return named;
  const whole = typeof only === 'string' ? parse(only) : only;
  return whole === null ? [] : Array.isArray(whole) ? whole : named;
}

/** null, якщо відповідь не таблиця. Помилка в самому запиті: виняток, який пояснить, що виправити. */
export function readOrders(text: string): Orders | null {
  const answer = parse(text);
  const table = (Array.isArray(answer) ? { rows: answer } : (answer ?? {})) as Table;
  const rows = rowsOf(table);
  if (!rows) return null;
  const { data, error } = z.array(row).safeParse(rows);
  if (!data) {
    const column = error.issues[0]?.path[1];
    throw new Error(
      `Запит до CRM повернув не те, що треба. Перевір ${column ? `стовпець ${String(column)}` : 'назви стовпців'}.`,
    );
  }
  const currencies = [...new Set(data.map(({ currency }) => currency))];
  if (currencies.length > 1) {
    throw new Error(
      `У замовленнях різні валюти: ${currencies.join(', ')}. Додавати їх не можна, залиш у запиті одну.`,
    );
  }
  return {
    currency: currencies[0] ?? null,
    warning: table.data_warning || null,
    days: data.map(({ currency: _, ...day }) => ({ ...day, orders: day.orders - day.cancelled })),
  };
}
