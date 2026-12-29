import { describe, expect, it } from 'vitest';
import {
  atMost,
  blindSpot,
  type Creative,
  type CreativeAd,
  costOf,
  disputeOf,
  groupOf,
  intoSpans,
  isAsleep,
  isLabelled,
  isRunning,
  judge,
  leftToStop,
  mainMeasure,
  measureOf,
  NOTHING,
  otherGoal,
  type Periods,
  reasonOf,
  roughly,
  soldLabel,
  type Totals,
  tiredness,
  windowsUntil,
} from '@/domain/results';
import { sampleAd } from './helpers';

const totals = (changes: Partial<Totals> = {}): Totals => ({ ...NOTHING, ...changes });
const spent = (spend: number, purchases: number) => totals({ spend, purchases });
const sales = (spend: number, sold: number) => ({ spend, sold });

const periods = (changes: Partial<Periods> = {}): Periods => ({
  week: NOTHING,
  before: NOTHING,
  month: NOTHING,
  life: NOTHING,
  ...changes,
});

const ad = (changes: Partial<CreativeAd> = {}): CreativeAd => ({
  id: '70001',
  name: 'Термокружка',
  campaign: 'Зима',
  objective: 'OUTCOME_SALES',
  status: 'ACTIVE',
  landingUrl: null,
  urlTags: null,
  first: '2026-11-01',
  last: '2026-12-01',
  periods: periods(),
  ...changes,
});

/** Файл, що крутиться останній місяць: цифри за місяць і за весь час однакові. */
function creative(life: Totals, changes: Partial<Creative> = {}): Creative {
  const own = periods({ week: spent(1, 0), month: life, life });
  return {
    card: sampleAd(),
    kind: 'image',
    coverPending: false,
    ownTarget: null,
    ads: [ad({ periods: own })],
    periods: own,
    by: 'purchases',
    ...changes,
  };
}

const off = { ads: [ad({ status: 'PAUSED' })] };
const money = (value: number) => `${Math.round(value)} $`;

describe('Висновок за витратами й покупками', () => {
  it('рахує ймовірність так само, як таблиця Пуассона', () => {
    expect(atMost(0, 3)).toBeCloseTo(0.0498, 4);
    expect(atMost(2, 5)).toBeCloseTo(0.1247, 4);
    expect(atMost(10, 10)).toBeCloseTo(0.583, 3);
    expect(atMost(300, 300)).toBeCloseTo(0.515, 2);
  });

  it('без жодної покупки радить зупинити після трьох цілей', () => {
    expect(judge(sales(29, 0), 10)).toBe('early');
    expect(judge(sales(30, 0), 10)).toBe('stop');
  });

  it('одна дешева покупка ще не успіх', () => {
    expect(judge(sales(2, 1), 10)).toBe('early');
    expect(judge(sales(40, 9), 10)).toBe('early');
  });

  it('хвалить від десяти покупок і лише за помітної різниці', () => {
    expect(judge(sales(70, 10), 10)).toBe('works');
    expect(judge(sales(95, 10), 10)).toBe('even');
    expect(judge(sales(400, 50), 10)).toBe('works');
  });

  it('дорогі покупки зупиняє навіть тоді, коли їх багато', () => {
    expect(judge(sales(400, 20), 10)).toBe('stop');
  });

  it('частину замовлення рахує обережно: проти зупинки цілою, проти похвали жодною', () => {
    expect(judge(sales(30, 0.2), 10)).toBe('early');
    expect(judge(sales(48, 0.2), 10)).toBe('stop');
    expect(judge(sales(50, 9.9), 10)).toBe('early');
    // Поділене між файлами й складене назад інколи не дотягує до цілого на останньому знаку.
    expect(judge(sales(50, 9.999999999), 10)).toBe('works');
    expect(judge(sales(30, 1e-12), 10)).toBe('stop');
  });

  it('каже, скільки ще можна витратити до зупинки', () => {
    for (const [spend, sold] of [
      [0, 0],
      [0, 0.1],
      [12, 1],
      [60, 5],
      [60, 10.3],
    ] as const) {
      const left = leftToStop(sales(spend, sold), 10);
      expect(judge(sales(spend + left - 0.1, sold), 10)).not.toBe('stop');
      expect(judge(sales(spend + left + 0.1, sold), 10)).toBe('stop');
    }
    expect(leftToStop(sales(500, 0), 10)).toBe(0);
  });

  /**
   * Правило дивиться на цифри щодня, тож помиляється частіше, ніж за однієї перевірки. Тест тримає
   * межі, які записано в документації: змінюєш пороги, перевір і їх.
   */
  it.each([
    { name: 'удвічі дорожчий за ціль', rate: 2, stopped: 87, praised: 1 },
    { name: 'рівно за ціль', rate: 1, stopped: 15, praised: 34 },
    { name: 'на 30 % дешевший', rate: 0.7, stopped: 2, praised: 86 },
  ])('на 20 цілях бюджету файл $name', ({ rate, stopped, praised }) => {
    const random = generator(1);
    const runs = 4000;
    let stops = 0;
    let wins = 0;
    for (let run = 0; run < runs; run++) {
      const sum = sales(0, 0);
      let won = false;
      for (let day = 0; day < 20; day++) {
        sum.spend += 1;
        sum.sold += poisson(1 / rate, random);
        const verdict = judge(sum, 1);
        if (verdict === 'works') won = true;
        if (verdict === 'stop') {
          stops += 1;
          break;
        }
      }
      if (won) wins += 1;
    }
    expect(Math.abs((stops / runs) * 100 - stopped)).toBeLessThan(3);
    expect(Math.abs((wins / runs) * 100 - praised)).toBeLessThan(3);
  });
});

describe('Група креативу', () => {
  it('без цілі висновку немає', () => {
    expect(groupOf(creative(spent(500, 0)), null)).toBeNull();
    expect(reasonOf(creative(spent(500, 0)), null, money)).toBeNull();
  });

  it('своя ціль файла важливіша за загальну', () => {
    const pricey = creative(spent(100, 2), { ownTarget: 60 });
    expect(groupOf(creative(spent(100, 2)), 10)).toBe('stop');
    expect(groupOf(pricey, 10)).toBe('early');
    expect(groupOf(pricey, null)).toBe('early');
  });

  it('вимкнений файл уже не треба зупиняти', () => {
    expect(groupOf(creative(spent(100, 2), off), 10)).toBe('lost');
    expect(groupOf(creative(spent(70, 10), off), 10)).toBe('works');
    expect(reasonOf(creative(spent(70, 10), off), 10, money)).toBe(
      'Ціна покупки на 30 % нижча за ціль. Зараз вимкнено.',
    );
    expect(reasonOf(creative(spent(10, 1), off), 10, money)).toMatch(/Вимкнули раніше/);
  });

  it('давній успіх не ховає місяця без покупок', () => {
    const after = (month: Totals) =>
      creative(spent(500, 100), {
        periods: periods({ week: spent(10, 0), month, life: spent(500, 100) }),
      });
    const faded = after(spent(60, 0));
    expect(groupOf(faded, 10)).toBe('stop');
    expect(reasonOf(faded, 10, money)).toBe('За останні 28 днів мало бути близько 6 покупок, є 0.');
    expect(groupOf({ ...faded, ...off }, 10)).toBe('works');
    // Для одного місяця межа суворіша: такий ще може бути просто невдалим.
    expect(groupOf(after(spent(60, 1)), 10)).toBe('works');
  });

  /** Кожен файл щодня витрачає одну ціль. Ці числа теж записано в документації. */
  it.each([
    { name: 'рівно за ціль', change: 91, days: 90, rate: 1, stopped: 27, wasted: null },
    {
      name: 'зіпсувався після двох вдалих місяців',
      change: 61,
      days: 240,
      rate: 0.5,
      stopped: 100,
      wasted: 31,
    },
  ])('файл, що $name, зупиняє так часто, як обіцяно', ({ change, days, rate, stopped, wasted }) => {
    const random = generator(1);
    const runs = 1500;
    let stops = 0;
    let lost = 0;
    for (let run = 0; run < runs; run++) {
      const bought: number[] = [];
      for (let day = 1; day <= days; day++) {
        bought.push(poisson(1 / (day < change ? rate : 2), random));
        const last = bought.slice(-28);
        const month = spent(
          last.length,
          last.reduce((sum, count) => sum + count, 0),
        );
        const life = spent(
          day,
          bought.reduce((sum, count) => sum + count, 0),
        );
        const own = periods({ week: spent(7, 0), month, life });
        if (groupOf(creative(life, { periods: own }), 1) !== 'stop') continue;
        stops += 1;
        lost += day - change + 1;
        break;
      }
    }
    expect(Math.abs((stops / runs) * 100 - stopped)).toBeLessThan(3);
    if (wasted) expect(Math.abs(lost / stops - wasted)).toBeLessThan(3);
  });

  it('пояснює кожен висновок числами', () => {
    expect(reasonOf(creative(spent(100, 2)), 10, money)).toBe(
      'За такі гроші мало бути близько 10 покупок, є 2.',
    );
    expect(reasonOf(creative(spent(95, 10)), 10, money)).toBe(
      'Різниця з ціллю 10 $ може бути випадковою.',
    );
    expect(reasonOf(creative(spent(0, 0)), 10, money)).toBe(
      'Якщо наступні 30 $ не дадуть покупки, варто зупинити.',
    );
  });
});

describe('Замовлення з CRM замість покупок', () => {
  const labelled = ad({ urlTags: 'utm_campaign=zyma', periods: periods({ life: spent(1, 0) }) });
  const bare = ad({ periods: periods({ life: spent(1, 0) }) });
  /** Meta рахує 12 покупок, а в CRM лишилося стільки, скільки скажемо. */
  const sold = (orders: number, more: Partial<Totals> = {}) =>
    creative(totals({ spend: 100, purchases: 12, orders, ...more }), { by: 'orders' });

  it('судить за замовленнями, а не за покупками', () => {
    expect(groupOf({ ...sold(4), by: 'purchases' }, 10)).toBe('even');
    expect(groupOf(sold(4), 10)).toBe('stop');
    expect(reasonOf(sold(4), 10, money)).toBe('За такі гроші мало бути близько 10 замовлень, є 4.');
    expect(reasonOf(sold(15), 10, money)).toBe('Ціна замовлення на 33 % нижча за ціль.');
  });

  it('поділене між файлами показує приблизним', () => {
    expect(soldLabel(totals({ orders: 21 }), 'orders')).toBe('21 замовлення');
    expect(soldLabel(totals({ orders: 20.6, split: 12.6 }), 'orders')).toBe('≈21 замовлення');
    expect(soldLabel(totals({ orders: 3, split: 1 }), 'orders')).toBe('≈3 замовлення');
    expect(soldLabel(totals({ orders: 2.9999999999 }), 'orders')).toBe('3 замовлення');
    expect(soldLabel(totals({ orders: 0.3, split: 0.3 }), 'orders')).toBe('≈0 замовлень');
    expect(roughly(0, { split: 5 })).toBe('0');
    expect(soldLabel(spent(1, 5), 'purchases')).toBe('5 покупок');
    expect(reasonOf(sold(3.7, { split: 1.7 }), 10, money)).toMatch(/замовлень, є ≈4\.$/);
  });

  it('ціна сходиться з показаною кількістю', () => {
    expect(costOf(totals({ spend: 30, orders: 0.4 }), 'orders')).toBeNull();
    expect(costOf(totals({ spend: 30, orders: 0.6 }), 'orders')).toBe(30);
    expect(costOf(totals({ spend: 30, orders: 1.5 }), 'orders')).toBe(15);
    expect(costOf(spent(30, 0), 'purchases')).toBeNull();
  });

  it('без міток на всіх оголошеннях із витратами замовлень не видно', () => {
    expect(isLabelled({ ads: [labelled] })).toBe(true);
    expect(isLabelled({ ads: [labelled, bare] })).toBe(false);
    // Запущене сьогодні ще нічого не витратило.
    expect(isLabelled({ ads: [labelled, ad()] })).toBe(true);
  });

  it('CRM вірить, лише коли вона бачить майже все, що рахує Meta', () => {
    const file = (orders: number, cancelled: number, purchases: number, own = labelled) => ({
      ads: [own],
      periods: periods({ life: totals({ orders, cancelled, purchases }) }),
    });
    expect(measureOf([file(5, 3, 10)])).toBe('orders');
    expect(measureOf([file(5, 2, 10)])).toBe('purchases');
    expect(measureOf([file(14, 3, 10), file(0, 0, 10)])).toBe('orders');
    // Файл без міток не означає, що мітки губляться.
    expect(measureOf([file(8, 0, 10), file(0, 0, 90, bare)])).toBe('orders');
    expect(measureOf([])).toBe('orders');
  });

  it('свіжі дні важать більше за давні, якщо покупок у них досить', () => {
    const file = (month: Partial<Totals>, life: Partial<Totals>) => ({
      ads: [labelled],
      periods: periods({ month: totals(month), life: totals(life) }),
    });
    const lately = (orders: number, purchases: number) => ({ orders, purchases });
    // Мітки налагодили місяць тому.
    expect(measureOf([file(lately(9, 10), lately(9, 50))])).toBe('orders');
    // Мітки щойно зламали.
    expect(measureOf([file(lately(2, 10), lately(90, 100))])).toBe('purchases');
    // За місяць замало покупок, щоб робити висновок.
    expect(measureOf([file(lately(0, 9), lately(90, 100))])).toBe('orders');
  });

  describe('частина реклами без міток', () => {
    const file = (own: CreativeAd, life: Partial<Totals>): Creative => {
      const all = periods({ life: totals(life) });
      const tagged = own.urlTags !== null;
      return creative(totals(life), {
        ads: [{ ...own, periods: all }],
        by: tagged ? 'orders' : 'purchases',
      });
    };
    const seen = file(labelled, { spend: 90, purchases: 10, orders: 9, cancelled: 1 });

    it('коли видно майже всі витрати, рахуємо замовлення й кажемо про решту', () => {
      const all = [seen, file(bare, { spend: 10, purchases: 3 })];
      expect(mainMeasure(all)).toBe('orders');
      expect(blindSpot(all, money)).toMatch(/^Ще 10 \$ пішло на оголошення без міток utm\./);
    });

    it('коли видно менше, підсумки лишаються за Meta', () => {
      const all = [seen, file(bare, { spend: 210, purchases: 3 })];
      expect(mainMeasure(all)).toBe('purchases');
      expect(blindSpot(all, money)).toMatch(/лише оголошення на 90 \$ з 300 \$ витрат/);
    });

    it('коли видно все, сказати нічого', () => {
      expect(mainMeasure([seen])).toBe('orders');
      expect(blindSpot([seen], money)).toBeNull();
      expect(blindSpot([seen, file(bare, { spend: 0.5 })], money)).toBeNull();
      expect(blindSpot([], money)).toBeNull();
      expect(mainMeasure([])).toBe('purchases');
    });

    it('пояснює, чому замовлень не видно зовсім', () => {
      expect(blindSpot([file(bare, { spend: 10 })], money)).toMatch(/^Жодне оголошення/);
      const lost = file(labelled, { spend: 90, purchases: 10, orders: 2, cancelled: 1 });
      expect(blindSpot([lost], money)).toMatch(
        /^За останні 28 днів у CRM 3 замовлення, а за Meta 10 покупок\./,
      );
      const old = { ...lost, periods: { ...lost.periods, month: NOTHING } };
      expect(blindSpot([old], money)).toMatch(/^У CRM 3 замовлення/);
    });
  });

  it('помічає файл, про який Meta й CRM кажуть різне', () => {
    expect(disputeOf(sold(3, { cancelled: 2 }))).toMatch(
      /^За Meta 12 покупок, а в CRM з цією міткою лише 5 замовлень\./,
    );
    expect(disputeOf(sold(0))).toMatch(/а в CRM з цією міткою жодного замовлення\./);
    expect(disputeOf(sold(3, { cancelled: 3 }))).toBeNull();
    expect(disputeOf(creative(totals({ purchases: 4 }), { by: 'orders' }))).toBeNull();
    expect(disputeOf(creative(totals({ purchases: 40 })))).toBeNull();
  });
});

describe('Стан креативу', () => {
  it('крутиться лише те, на що цього тижня йшли гроші', () => {
    const shown = totals({ spend: 10, impressions: 1000 });
    const fresh = periods({ week: shown, life: shown });
    const old = periods({ life: shown });
    expect(isRunning({ ads: [ad({ periods: fresh })] })).toBe(true);
    expect(isRunning({ ads: [ad({ periods: fresh, status: 'PAUSED' })] })).toBe(false);
    // Група давно скінчилась, а кабінет і далі називає оголошення активним.
    expect(isRunning({ ads: [ad({ periods: old })] })).toBe(false);
    // Гроші цього тижня витратило те, що вже вимкнули.
    expect(
      isRunning({ ads: [ad({ periods: fresh, status: 'PAUSED' }), ad({ periods: old })] }),
    ).toBe(false);
    // Запущене сьогодні цифр ще не має.
    expect(isRunning({ ads: [ad()] })).toBe(true);
  });

  it('спить те, на що місяць нічого не витрачали', () => {
    const old = creative(spent(10, 1), { periods: periods({ life: spent(10, 1) }) });
    expect(isAsleep(old, '2026-12-29')).toBe(true);
    expect(isAsleep(old, '2026-12-28')).toBe(false);
    expect(isAsleep(creative(spent(10, 1)), '2027-03-01')).toBe(false);
  });

  it('втому видно, коли показів досить і клікають помітно рідше', () => {
    const week = (clicks: number, impressions = 20_000) => totals({ clicks, impressions });
    expect(tiredness(periods({ week: week(120), before: week(200) }))).toBeCloseTo(0.4);
    expect(tiredness(periods({ week: week(150), before: week(200) }))).toBeNull();
    expect(tiredness(periods({ week: week(40, 9000), before: week(200) }))).toBeNull();
    expect(tiredness(periods({ week: week(0), before: week(0) }))).toBeNull();
  });

  it('каже, якщо більшість грошей пішла не на продажі', () => {
    const of = (objective: string, spend: number) =>
      ad({ objective, periods: periods({ life: spent(spend, 0) }) });
    const life = periods({ life: spent(100, 0) });
    const clicks = [of('LINK_CLICKS', 60), of('OUTCOME_SALES', 40)];
    expect(otherGoal({ ads: clicks, periods: life })).toBe('кліки');
    expect(otherGoal({ ads: [of('LINK_CLICKS', 50)], periods: life })).toBeNull();
    expect(otherGoal({ ads: [of('OUTCOME_SALES', 100)], periods: life })).toBeNull();
  });
});

describe('Відрізки часу', () => {
  it('тиждень і місяць закінчуються останнім прочитаним днем', () => {
    expect(windowsUntil('2026-12-27')).toMatchObject({
      week: ['2026-12-21', '2026-12-27'],
      before: ['2026-12-14', '2026-12-20'],
      month: ['2026-11-30', '2026-12-27'],
    });
  });

  const day = (date: string, spend = 1) => ({ day: date, ...spent(spend, 0) });

  it('короткий показ видно по днях, разом із порожніми', () => {
    const spans = intoSpans([day('2026-12-01'), day('2026-12-04', 5)]);
    expect(spans.map(({ since, spend }) => [since, spend])).toEqual([
      ['2026-12-01', 1],
      ['2026-12-02', 0],
      ['2026-12-03', 0],
      ['2026-12-04', 5],
    ]);
  });

  it('довгий показ видно по тижнях, і жоден день не губиться', () => {
    const spans = intoSpans([day('2026-10-01', 3), day('2026-10-04', 2), day('2026-12-27', 7)]);
    expect(spans).toHaveLength(13);
    expect(spans[0]).toMatchObject({ since: '2026-10-01', until: '2026-10-04', spend: 5 });
    expect(spans.at(-1)).toMatchObject({ since: '2026-12-21', until: '2026-12-27', spend: 7 });
  });

  it('без днів немає й відрізків', () => {
    expect(intoSpans([])).toEqual([]);
  });
});

/** Однакові випадкові числа в кожному запуску: тест не падає через невдалий день. */
function generator(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

function poisson(mean: number, random: () => number): number {
  const limit = Math.exp(-mean);
  let count = 0;
  for (let product = random(); product > limit; product *= random()) count += 1;
  return count;
}
