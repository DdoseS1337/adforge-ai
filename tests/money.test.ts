import { describe, expect, it } from 'vitest';
import { moneyIn, parseMoney } from '@/domain/money';

/** Intl ставить нерозривні пробіли. */
const plain = (text: string) => text.replace(/\s/g, ' ');

describe('Гроші', () => {
  it('до тисячі показує копійки, а далі лише цілі', () => {
    const usd = moneyIn('USD');
    expect(plain(usd(13.74))).toBe('13,74 $');
    expect(plain(usd(30))).toBe('30 $');
    expect(plain(usd(999.5))).toBe('999,50 $');
    expect(plain(usd(1514.08))).toBe('1 514 $');
    expect(plain(moneyIn('UAH')(0))).toBe('0 ₴');
  });

  it.each([
    ['15', 15],
    ['12,50', 12.5],
    ['12.5', 12.5],
    ['1 500', 1500],
    ['15 $', 15],
    ['$15', 15],
    ['0', null],
    ['', null],
    ['дорого', null],
    ['-5', 5],
    ['12,505', null],
    ['1.500,00', null],
  ])('розуміє суму «%s»', (text, value) => {
    expect(parseMoney(text)).toBe(value);
  });
});
