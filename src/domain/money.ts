/** 13,74 $, а від тисячі 1 514 $: там копійки лише заважають читати. */
export function moneyIn(currency: string): (value: number) => string {
  const look = { style: 'currency', currency, currencyDisplay: 'narrowSymbol' } as const;
  const exact = new Intl.NumberFormat('uk-UA', { ...look, trailingZeroDisplay: 'stripIfInteger' });
  const round = new Intl.NumberFormat('uk-UA', { ...look, maximumFractionDigits: 0 });
  return (value) => (value < 1000 ? exact : round).format(value);
}

/** Сума, яку ввела людина: «15», «15,50 $», «1 500». null, якщо це не сума. */
export function parseMoney(text: string): number | null {
  const [, whole, cents = ''] =
    text.replace(/\s/g, '').match(/^\D?(\d{1,9})(?:[.,](\d{1,2}))?\D*$/) ?? [];
  return whole === undefined ? null : Number(`${whole}.${cents}`);
}

/** Та сама сума в полі, де її можна правити: «12,5». */
export const moneyText = (value: number | null) =>
  value === null ? '' : String(value).replace('.', ',');
