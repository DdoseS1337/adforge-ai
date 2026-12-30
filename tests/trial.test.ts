import { describe, expect, it } from 'vitest';
import { ideaNoIn } from '@/domain/codes';
import {
  type Creative,
  type CreativeAd,
  groupOf,
  NOTHING,
  type Periods,
  type Totals,
} from '@/domain/results';
import {
  type Airing,
  airingsIn,
  BLANK,
  fairBudget,
  hasNews,
  ideaNoOf,
  isLate,
  lockOf,
  newOpinionOf,
  type Outcome,
  proposalOf,
  stageLabel,
  stageOf,
  stopAfter,
  type Trial,
  whyOf,
} from '@/domain/trial';
import { generator, poisson } from './chance';
import { sampleAd } from './helpers';

const totals = (spend: number, orders: number): Totals => ({
  ...NOTHING,
  ...{ spend, orders, purchases: orders, impressions: spend * 100 },
});
const periods = (life: Totals): Periods => ({ week: life, before: NOTHING, month: life, life });

const ad = (name: string, changes: Partial<CreativeAd> = {}): CreativeAd => ({
  ...{ id: name, name, campaign: 'Зима', objective: 'OUTCOME_SALES', status: 'ACTIVE' },
  ...{ landingUrl: null, urlTags: null, first: '2026-12-10', last: '2026-12-20' },
  periods: periods(totals(10, 1)),
  ...changes,
});

function creative(name: string, life: Totals, changes: Partial<Creative> = {}): Creative {
  return {
    ...{ card: sampleAd(), kind: 'video', coverPending: false, ownTarget: null, trialTarget: null },
    ads: [ad(name, { periods: periods(life) })],
    periods: periods(life),
    by: 'orders',
    ...changes,
  };
}

const TERMS = { question: 'Чи продає загадка?', target: 10, budget: 100, currency: 'USD' };
const money = (value: number) => `${Math.round(value)} $`;

function airing(spend: number, orders: number, status = 'ACTIVE'): Airing {
  const life = totals(spend, orders);
  return {
    ads: [ad('AF-0003', { status, periods: periods(life) })],
    periods: periods(life),
    by: 'orders',
    cards: [{ no: 5, accountId: 'a' }],
    ...{ currency: 'USD', first: '2026-12-10', until: '2026-12-20' },
  };
}

const trial = (changes: Partial<Trial> = {}): Trial => ({
  ...BLANK,
  terms: { ...TERMS, registeredOn: '2026-12-09' },
  ...changes,
});
const decided = (outcome: Outcome, proposed = outcome): Trial['decision'] => ({
  outcome,
  decidedOn: '2026-12-21',
  facts: { until: '2026-12-20', by: 'orders', totals: totals(70, 10), proposed },
});

describe('код ідеї в назві оголошення', () => {
  it.each([
    ['AF-0003 | Кружка | 9х16 | 1a2b3c', 3],
    ['Копія: af-0012 нова аудиторія', 12],
    ['Зима_AF-0004_стрічка', 4],
    ['AF-12345', 12345],
    ['Кружка на столі', null],
    ['AF-7', null],
    ['RAF-0003', null],
    ['AF-0003000000', null],
  ])('«%s» → %s', (name, no) => expect(ideaNoIn(name)).toBe(no));

  it('файл належить ідеї, навіть коли без коду лише одна з копій', () => {
    const [first, second] = [ad('Кружка'), ad('Кружка AF-0004 копія')];
    expect(ideaNoOf({ ads: [first, second] })).toBe(4);
    expect(ideaNoOf({ ads: [first] })).toBeNull();
  });
});

describe('що кабінети показали за ідеєю', () => {
  const cabinet = (currency: string, until: string, ...files: Creative[]) => ({
    ...{ currency, until, files },
  });

  it('складає копії й нові монтажі, а чужих і непоказаних не бере', () => {
    const found = airingsIn([
      cabinet(
        'USD',
        '2026-12-20',
        creative('AF-0003 перший', totals(20, 2)),
        creative('AF-0003 новий монтаж', totals(50, 4)),
        creative('Без коду', totals(500, 40)),
        creative('AF-0009 ще не показали', totals(0, 0)),
      ),
    ]);
    expect([...found.keys()]).toEqual([3]);
    const [own] = found.get(3) ?? [];
    expect(own?.periods.life).toMatchObject({ spend: 70, orders: 6 });
    // Найдорожчий файл перший: на нього веде перше посилання.
    expect(own?.ads.map(({ name }) => name)).toEqual(['AF-0003 новий монтаж', 'AF-0003 перший']);
    expect(own).toMatchObject({ by: 'orders', first: '2026-12-10', until: '2026-12-20' });
  });

  it('різних валют не складає, а дні бере до найдавнішого з останніх', () => {
    const file = (spend: number) => creative('AF-0003', totals(spend, 1));
    const own = airingsIn([
      cabinet('USD', '2026-12-20', file(20)),
      cabinet('UAH', '2026-12-19', file(900)),
      cabinet('USD', '2026-12-18', file(30)),
    ]).get(3);
    expect(
      own?.map(({ currency, until, periods }) => [currency, until, periods.life.spend]),
    ).toEqual([
      ['USD', '2026-12-18', 50],
      ['UAH', '2026-12-19', 900],
    ]);
  });

  it('рахує за Meta, якщо замовлень хоч одного файла не видно', () => {
    const [own] =
      airingsIn([
        cabinet(
          'USD',
          '2026-12-20',
          creative('AF-0003', totals(20, 2)),
          creative('AF-0003', totals(20, 2), { by: 'purchases' }),
        ),
      ]).get(3) ?? [];
    expect(own?.by).toBe('purchases');
  });
});

describe('висновок', () => {
  it('радить грошей на десять замовлень, а без жодного зупиняє після трьох', () => {
    expect([fairBudget(12.5), stopAfter(12.5)]).toEqual([125, 37.5]);
  });

  it.each([
    ['дешеві замовлення, і їх досить', airing(70, 10), 'works'],
    ['три ціни замовлення без жодного', airing(30, 0), 'fails'],
    ['дорого', airing(400, 20), 'fails'],
    ['ще рано, гроші є', airing(40, 3), null],
    ['гроші скінчилися, а ясності немає', airing(100, 9), 'unclear'],
    ['вимкнули раніше, ніж стало ясно', airing(40, 3, 'PAUSED'), 'unclear'],
    ['вимкнули невдалу', airing(400, 20, 'PAUSED'), 'fails'],
  ])('%s', (_, shown, outcome) => expect(proposalOf(shown, TERMS)).toBe(outcome));

  /**
   * Оголошення щодня витрачає пів цілі, і щодня на нього дивиться правило. Ці числа записано в
   * документації: змінюєш межі або пораджений бюджет, перевір і їх.
   */
  it.each([
    { name: 'удвічі дешевше за ціль', rate: 0.5, works: 96, fails: 0 },
    { name: 'на 30 % дешевше', rate: 0.7, works: 70, fails: 2 },
    { name: 'рівно за ціль', rate: 1, works: 25, fails: 11 },
    { name: 'удвічі дорожче', rate: 2, works: 1, fails: 59 },
  ])('порадженого бюджету вистачає так часто, як обіцяно: $name', ({ rate, works, fails }) => {
    const random = generator(1);
    const runs = 4000;
    const seen = { works: 0, fails: 0, unclear: 0 };
    for (let run = 0; run < runs; run++) {
      let end: Outcome | null = null;
      for (let [spend, sold] = [0, 0]; !end; ) {
        spend += TERMS.target / 2;
        sold += poisson(0.5 / rate, random);
        end = proposalOf(airing(spend, sold), { ...TERMS, budget: fairBudget(TERMS.target) });
      }
      seen[end] += 1;
    }
    expect(Math.abs((seen.works / runs) * 100 - works)).toBeLessThan(3);
    expect(Math.abs((seen.fails / runs) * 100 - fails)).toBeLessThan(3);
  });

  it('пояснює, чому так', () => {
    expect(whyOf(airing(70, 10), TERMS, money)).toContain('нижча за ціль');
    // Без бюджету застосунок радив би чекати далі, а грошей уже немає.
    expect(whyOf(airing(100, 9), TERMS, money)).toBe(
      'Гроші на тест витрачено, а 9 замовлень замало, щоб відрізнити успіх від везіння.',
    );
    expect(whyOf(airing(20, 0), { ...TERMS, budget: 20 }, money)).toBe(
      'Гроші на тест витрачено без жодного замовлення, але за таку суму це ще може бути випадковість.',
    );
  });

  it('той самий, що й на сторінці «Креативи»: ціль тесту важить більше за загальну', () => {
    const file = creative('AF-0003', totals(70, 10), { trialTarget: 10 });
    expect(groupOf(file, 1)).toBe('works');
    expect(groupOf({ ...file, trialTarget: null }, 1)).toBe('stop');
    // Свою ціль людина ставить уже після запуску, тож останнє слово за нею.
    expect(groupOf({ ...file, ownTarget: 1 }, 1)).toBe('stop');
  });
});

describe('кроки тесту', () => {
  it.each([
    ['ще нічого', BLANK, 'blank', null],
    ['умови є, показів немає', trial(), 'waiting', null],
    [
      'крутиться без умов',
      trial({ terms: null, airing: airing(5, 0) }),
      'unplanned',
      'Уже в кабінеті, а умов тесту немає',
    ],
    ['триває', trial({ airing: airing(5, 0) }), 'running', 'Тест триває'],
    [
      'правило вже знає',
      trial({ airing: airing(70, 10) }),
      'proposed',
      'Схоже, працює: підтверди висновок',
    ],
    [
      'людина вирішила по-своєму',
      trial({ airing: airing(70, 10), decision: decided('unclear', 'works') }),
      'decided',
      'Даних замало',
    ],
  ])('%s', (_, state, stage, label) => {
    expect([stageOf(state), stageLabel(state)]).toEqual([stage, label]);
  });

  it('умови міняються лише до показу, а помилку в записаних пізніше видно того самого дня', () => {
    const shown = trial({ airing: airing(5, 0) });
    expect(lockOf(trial(), '2026-12-30')).toBeNull();
    expect(lockOf(shown, '2026-12-30')).toContain('вже показали');
    const late = trial({
      terms: { ...TERMS, registeredOn: '2026-12-15' },
      airing: airing(5, 0),
    });
    expect(lockOf(late, '2026-12-15')).toBeNull();
    expect(lockOf(late, '2026-12-16')).toContain('вже показали');
    expect(lockOf(trial({ decision: decided('works') }), '2026-12-09')).toContain('Висновок');
    expect([isLate(shown), isLate(late), isLate(trial())]).toEqual([false, true, false]);
  });

  it('показує нові цифри й тоді, коли після висновку змінилися самі замовлення', () => {
    const news = (spend: number, orders: number) =>
      hasNews(trial({ airing: airing(spend, orders, 'PAUSED'), decision: decided('works') }));
    expect([news(70, 10), news(80, 10), news(70, 9)]).toEqual([false, true, true]);
    expect(hasNews(trial({ airing: airing(70, 10) }))).toBe(true);
  });

  it('каже, коли після висновку думка змінилася', () => {
    const after = (shown: Airing, decision: Trial['decision']) =>
      newOpinionOf(trial({ airing: shown, decision }));
    expect(after(airing(70, 10), decided('works'))).toBeNull();
    expect(after(airing(400, 20), decided('works'))).toBe('fails');
    // Людина вже бачила цю думку правила й не погодилася з нею.
    expect(after(airing(400, 20), decided('works', 'fails'))).toBeNull();
  });
});
