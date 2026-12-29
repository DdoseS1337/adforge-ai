import { describe, expect, it } from 'vitest';
import { daysLabel, needsRecheck, runningDays, today } from '@/domain/time';

describe('скільки крутиться реклама', () => {
  const run = { startedAt: '2026-11-01', lastSeenAt: '2026-12-01', endedAt: null };

  it('рахує до дня, коли рекламу востаннє бачили, а не до сьогодні', () => {
    expect(runningDays(run)).toBe(30);
  });

  it('спиняється в день, коли вона зникла', () => {
    expect(runningDays({ ...run, endedAt: '2026-11-11' })).toBe(10);
  });

  it('не вигадує числа, якщо початок невідомий', () => {
    expect(runningDays({ ...run, startedAt: null })).toBeNull();
  });

  it('не дає відʼємних днів, якщо дати переплутали', () => {
    expect(runningDays({ ...run, startedAt: '2026-12-20' })).toBe(0);
  });

  it('просить глянути знову через два тижні, але не після зникнення', () => {
    expect(needsRecheck(run, '2026-12-14')).toBe(false);
    expect(needsRecheck(run, '2026-12-15')).toBe(true);
    expect(needsRecheck({ ...run, endedAt: '2026-12-01' }, '2027-01-15')).toBe(false);
  });
});

it('день рахується за Києвом', () => {
  expect(today(new Date('2026-12-27T21:59:00Z'))).toBe('2026-12-27');
  expect(today(new Date('2026-12-27T22:00:00Z'))).toBe('2026-12-28');
});

it('відмінює дні', () => {
  expect([1, 2, 5, 11, 12, 21, 22, 25, 111].map(daysLabel)).toEqual([
    '1 день',
    '2 дні',
    '5 днів',
    '11 днів',
    '12 днів',
    '21 день',
    '22 дні',
    '25 днів',
    '111 днів',
  ]);
});
