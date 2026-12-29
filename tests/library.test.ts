import { describe, expect, it } from 'vitest';
import { compare, type Launch, parseLibrary } from '@/domain/library';
import { addDays, today } from '@/domain/time';
import { libraryAd, libraryAnswer, sampleAd } from './helpers';

const PAGE = '100200300400500';
const START = '2026-11-09';

const launch = (changes: Partial<Launch> = {}): Launch => {
  const id = changes.id ?? '900000000000001';
  return { id, ids: [id], title: 'Термокружка −20%', startedAt: START, ...changes };
};

describe('Відповідь бібліотеки Meta', () => {
  it('складає копії одного оголошення в один запуск, найстаріше перше', () => {
    const answer = libraryAnswer([
      libraryAd('900000000000003', '2026-11-09T15:00:00Z', 'Термокружка −20%'),
      libraryAd('900000000000001', '2026-11-09T08:00:00Z', 'Термокружка −20%'),
      libraryAd('900000000000002', '2026-11-20T08:00:00Z', 'Термокружка −20%'),
    ]);

    expect(parseLibrary(answer, PAGE)).toEqual({
      launches: [
        launch({ ids: ['900000000000001', '900000000000003'] }),
        launch({ id: '900000000000002', ids: ['900000000000002'], startedAt: '2026-11-20' }),
      ],
      complete: true,
    });
  });

  it('день початку бере за Києвом', () => {
    const answer = libraryAnswer([libraryAd('900000000000001', '2026-11-09T22:30:00Z')]);
    expect(parseLibrary(answer, PAGE)?.launches[0]?.startedAt).toBe('2026-11-10');
  });

  it.each([
    ['Північ |   |   |  ', ''],
    ['{{product.name}} | {{product.name}}', ''],
    [null, ''],
    ['Північ | Кружка синя | Кружка синя | Кружка біла', 'Кружка синя | Кружка біла'],
    ['Тепло | Знижка 20%', 'Тепло | Знижка 20%'],
  ])('із заголовка %j лишає %j', (raw, title) => {
    const answer = libraryAnswer([libraryAd('900000000000001', '2026-11-09T08:00:00Z', raw)]);
    expect(parseLibrary(answer, PAGE)?.launches[0]?.title).toBe(title);
  });

  it('не бере чужих сторінок і того, що почнеться згодом', () => {
    const answer = libraryAnswer([
      { ...libraryAd('900000000000001', '2026-11-09T08:00:00Z'), page_id: 999 },
      libraryAd('900000000000002', `${addDays(today(), 3)}T08:00:00Z`),
    ]);
    expect(parseLibrary(answer, PAGE)?.launches).toEqual([]);
  });

  it('список неповний, якщо Meta віддала не все або оголошення не прочиталося', () => {
    const ad = libraryAd('900000000000001', '2026-11-09T08:00:00Z');
    expect(parseLibrary(libraryAnswer([ad], 92), PAGE)?.complete).toBe(false);
    expect(parseLibrary(libraryAnswer([ad, { id: 'щось інше' }]), PAGE)?.complete).toBe(false);
    expect(parseLibrary(libraryAnswer([]), PAGE)).toEqual({ launches: [], complete: true });
  });

  it.each(['', 'null', 'Error: no active ad account', '{"results":"{}"}'])(
    'не приймає %j за список',
    (text) => expect(parseLibrary(text, PAGE)).toBeNull(),
  );
});

describe('Порівняння дошки з бібліотекою', () => {
  const [ONE, TWO] = ['900000000000001', '900000000000002'];
  const card = (changes = {}) => sampleAd({ externalId: ONE, copies: [ONE, TWO], ...changes });
  const library = (launches: Launch[], complete = true) => ({ launches, complete });

  it('впізнає рекламу за номером будь-якої копії', () => {
    const byHand = card({ externalId: TWO, copies: null });
    const found = launch({ ids: [ONE, TWO] });
    expect(compare([byHand], library([found]), [])).toEqual({
      fresh: [],
      running: [{ card: byHand, launch: found }],
      gone: [],
    });
  });

  it('упізнає рекламу, коли її оголошення вимкнули, а копія крутиться', () => {
    const known = card();
    expect(compare([known], library([launch({ id: TWO })]), [])).toMatchObject({
      fresh: [],
      running: [{ card: known }],
      gone: [],
    });
  });

  it('зникле закриває лише за повним списком і лише те, що бібліотека вже показувала', () => {
    const cards = [card(), card({ copies: null }), card({ endedAt: '2026-12-01' })];
    expect(compare(cards, library([]), []).gone).toEqual([cards[0]]);
    expect(compare(cards, library([], false), []).gone).toEqual([]);
  });

  it('не повертає видалене людиною, навіть якщо лишилася сама копія', () => {
    const found = launch({ id: TWO });
    expect(compare([], library([found]), []).fresh).toEqual([found]);
    expect(compare([], library([found]), [ONE, TWO]).fresh).toEqual([]);
  });
});
