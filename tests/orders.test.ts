import { describe, expect, it } from 'vitest';
import { isReading, QUERY_REQUEST, SAMPLE_QUERY, SINCE } from '@/domain/order-query';
import { readOrders } from '@/domain/orders';

const row = (changes = {}) => ({
  day: '2026-12-21',
  source: 'facebook',
  medium: 'cpc',
  campaign: 'zyma_1',
  content: 'banner',
  currency: 'UAH',
  orders: 5,
  cancelled: 2,
  revenue: 2670,
  ...changes,
});
const answer = (value: unknown) => readOrders(JSON.stringify(value));
const day = {
  day: '2026-12-21',
  source: 'facebook',
  medium: 'cpc',
  campaign: 'zyma_1',
  content: 'banner',
  orders: 3,
  cancelled: 2,
  revenue: 2670,
};

describe('Відповідь CRM', () => {
  it('скасовані стоять окремо від решти замовлень', () => {
    expect(answer([row()])).toEqual({ currency: 'UAH', warning: null, days: [day] });
  });

  it.each([
    ['список рядків', [row(), row()]],
    [
      'таблиця зі стовпцями',
      { columns: Object.keys(row()), rows: [row(), row()].map(Object.values) },
    ],
    ['одна клітинка json_agg', { columns: ['t'], rows: [[[row(), row()]]], truncated: false }],
    ['та сама клітинка текстом', [{ json_agg: JSON.stringify([row(), row()]) }]],
  ])('читає однаково, хоч би як її загорнув конектор: %s', (_name, value) => {
    expect(answer(value)?.days).toEqual([day, day]);
  });

  it('великі числа приходять рядками, а порожнє буває null', () => {
    const [found] =
      answer([row({ orders: '5', cancelled: '5', revenue: null, content: null, medium: ' cpc ' })])
        ?.days ?? [];
    expect(found).toMatchObject({
      orders: 0,
      cancelled: 5,
      revenue: 0,
      content: '',
      medium: 'cpc',
    });
  });

  it.each([
    ['порожній список', []],
    ['json_agg без жодного рядка', { columns: ['t'], rows: [[null]] }],
    ['таблиця без рядків', { columns: ['day'], rows: [] }],
  ])('без замовлень усе гаразд: %s', (_name, value) => {
    expect(answer(value)).toEqual({ currency: null, warning: null, days: [] });
  });

  it('текст помилки не вважає таблицею', () => {
    expect(readOrders('ERROR: column "utm_sorce" does not exist')).toBeNull();
    expect(answer({ error: 'timeout' })).toBeNull();
    expect(answer('рядок')).toBeNull();
  });

  it('передає застереження конектора', () => {
    expect(answer({ rows: [row()], data_warning: 'Копія CRM застаріла' })?.warning).toBe(
      'Копія CRM застаріла',
    );
  });

  it.each([
    ['немає стовпця', [row({ campaign: undefined })], 'Перевір стовпець campaign.'],
    ['день разом із часом', [row({ day: '2026-12-21T10:00:00' })], 'Перевір стовпець day.'],
    ['скасованих більше, ніж усіх', [row({ cancelled: 9 })], 'Перевір стовпець cancelled.'],
    ['дробове замовлення', [row({ orders: 1.5 })], 'Перевір стовпець orders.'],
    ['зовсім інша таблиця', [{ id: 1, name: 'x' }], 'Перевір стовпець day.'],
    ['не рядки', [1, 2], 'Перевір назви стовпців.'],
    ['різні валюти', [row(), row({ currency: 'USD' })], 'різні валюти: UAH, USD'],
    ['обрізана відповідь', { rows: [row()], truncated: true }, 'CRM віддала не всі рядки'],
  ])('помилку в запиті пояснює: %s', (_name, value, message) => {
    expect(() => answer(value)).toThrow(message);
  });
});

describe('Запит до CRM', () => {
  it('приклад читає й бере замовлення від першого дня реклами', () => {
    expect(isReading(SAMPLE_QUERY)).toBe(true);
    expect(SAMPLE_QUERY).toContain(SINCE);
    expect(QUERY_REQUEST).toContain(SAMPLE_QUERY);
  });

  it.each([
    '-- замовлення; update не тут\nselect \'delete; into\' as "update", created_at from orders',
    'WITH days AS (select 1) SELECT * FROM days /* insert */',
    "select 'it''s; delete' from orders",
  ])('пропускає те, що лише читає: %s', (query) => {
    expect(isReading(query)).toBe(true);
  });

  it.each([
    '',
    'orders',
    'delete from orders',
    'select 1; drop table orders',
    'with gone as (delete from orders returning *) select * from gone',
    'select * into copy_of_orders from orders',
    "select 1 -- '\n; delete from orders -- '",
  ])('не пропускає того, що міняє дані: %s', (query) => {
    expect(isReading(query)).toBe(false);
  });
});
