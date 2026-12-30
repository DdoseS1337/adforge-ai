import { describe, expect, it } from 'vitest';
import { clipPrompt, SCENES, scenePrompt, tallPrompt } from '@/domain/scenes';
import {
  adTextSchema,
  batchSchema,
  costLabel,
  costOf,
  durationLabel,
  fileName,
  type Prices,
  phraseSchema,
  quote,
  sceneSchema,
  TYPICAL_SECONDS,
  typeset,
} from '@/domain/studio';

/** Нерозривний пробіл. */
const _ = '\u00a0';

describe('текст реклами', () => {
  it('виправляє друкарські дрібниці', () => {
    expect(typeset("Пам'ятай про чай")).toBe(`Пам’ятай про чай`);
    expect(typeset('Кружка "Ліс"')).toBe('Кружка «Ліс»');
    expect(typeset('Кава - це ранок')).toBe(`Кава${_}– це${_}ранок`);
  });

  it('не лишає короткі слова й числа самі в кінці рядка', () => {
    expect(typeset('Вода у горах і в місті')).toBe(`Вода у${_}горах і${_}в${_}місті`);
    expect(typeset('2 450 ₴')).toBe(`2${_}450${_}₴`);
    expect(typeset('до 12 годин')).toBe(`до${_}12 годин`);
  });

  it.each([
    ['емодзі', 'Кава ☕ у горах'],
    ['ієрогліф', 'Кава 茶'],
    ['незаповнений пропуск', '___ років гарантії'],
    ['порожній заголовок', '   '],
    ['заголовок на 91 знак', 'а'.repeat(91)],
  ])('не приймає: %s', (_name, headline) => {
    expect(adTextSchema.safeParse({ headline }).success).toBe(false);
  });

  it('приймає все, що є на українській клавіатурі', () => {
    const headline = 'Ґанок, їжак, єнот – «Щось» №5: 20 % від 1 200 ₴ (ще й €30)!';
    expect(adTextSchema.parse({ headline })).toMatchObject({ headline, look: 'calm', price: '' });
  });
});

describe('опис для моделі', () => {
  it('готові сцени проходять ту саму перевірку, що й сцени від Claude', () => {
    for (const scene of Object.values(SCENES)) expect(sceneSchema.parse(scene)).toEqual(scene);
  });

  it('українською не буває: модель такого не розуміє', () => {
    expect(phraseSchema.safeParse('зелена кружка').success).toBe(false);
    expect(phraseSchema.safeParse('green travel tumbler').success).toBe(true);
    const lake = { ...SCENES.lake, place: 'озеро на світанку' };
    expect(sceneSchema.safeParse(lake).success).toBe(false);
  });

  it('щоразу називає товар, місце й те, чого в кадрі бути не може', () => {
    const scene = scenePrompt('green travel tumbler', SCENES.forest, '4x5');
    expect(scene).toContain('Keep the green travel tumbler exactly as it is');
    expect(scene).toContain(SCENES.forest.place);
    expect(scene).toContain('No people, no added text');
    expect(tallPrompt(SCENES.forest)).toContain(`Above: ${SCENES.forest.above}.`);
    expect(clipPrompt('green travel tumbler', SCENES.forest, 'still')).toContain('Static locked');
    expect(clipPrompt('green travel tumbler', SCENES.forest, 'moving')).not.toContain('Static');
  });

  it('товар, знятий згори, лежить, і місце довкола видно теж згори', () => {
    const table = sceneSchema.parse({
      ...{ title: 'Стіл згори', view: 'above' },
      place: 'an open notebook and a green leaf at the edges of the frame',
      surface: 'a dark oak table top',
      light: 'soft window light',
      above: 'more of the dark oak table top',
      below: 'the edge of the dark oak table top',
      motion: 'The leaf trembles in a light breeze.',
    });
    const scene = scenePrompt('grey hip bag', table, '9x16');
    expect(scene).toContain('It lies flat on a dark oak table top');
    expect(scene).toContain('Keep the grey hip bag exactly as it is');
    expect(scene).not.toContain('Its base rests');
    expect(tallPrompt(table)).toContain('taken straight from above');
    expect(clipPrompt('grey hip bag', table, 'still')).toContain('lies flat on a dark oak table');
    expect(tallPrompt(SCENES.forest)).not.toContain('from above');
  });
});

describe('назва файла', () => {
  const shot = {
    ideaNo: 7,
    product: 'Термокружка «Лісова», 450 мл',
    format: '4x5' as const,
    mime: 'image/jpeg',
    id: '1f3a77c0-0000-4000-8000-000000000000',
  };

  it('починається з коду ідеї: за ним видно, звідки взялося оголошення', () => {
    expect(fileName(shot)).toBe('AF-0007_termokruzhka-lisova-450-ml_4x5_1f3a.jpg');
  });

  it('обходиться без ідеї й без латинських літер у назві', () => {
    expect(fileName({ ...shot, ideaNo: null, product: '«»', mime: 'video/mp4' })).toBe(
      'tovar_4x5_1f3a.mp4',
    );
  });
});

describe('час і гроші', () => {
  it.each([
    [0.3, '1 с'],
    [8.4, '8 с'],
    [80, '1 хв 20 с'],
    [119, '2 хв'],
    [720, '12 хв'],
  ])('%d с це «%s»', (seconds, label) => {
    expect(durationLabel(seconds)).toBe(label);
  });

  it('ціну однієї картинки показує навіть тоді, коли вона менша за цент', () => {
    expect(costLabel(costOf(5, 3.49))).toBe('0,005 $');
    expect(costLabel(costOf(78, 3.49))).toBe('0,08 $');
    expect(costLabel(1_204_000)).toBe('1,20 $');
    expect(costLabel(0)).toBe('0,00 $');
  });

  const prices: Prices = { seconds: TYPICAL_SECONDS, usdPerHour: 3.49, left: null };

  it('перед замовленням каже, чого чекати, а без ціни години мовчить про гроші', () => {
    expect(quote(prices, 'scene', 2)).toEqual({ text: '≈10 с, ≈0,010 $', fits: true });
    expect(quote({ ...prices, usdPerHour: 1.08 }, 'clip').text).toBe('≈1 хв 20 с, ≈0,02 $');
    expect(quote({ ...prices, usdPerHour: null }, 'clip').text).toBe('≈1 хв 20 с');
  });

  it('те, що не вміщається в ліміт, називає так, щоб було видно, чого бракує', () => {
    const cost = costOf(5, 3.49) * 3;
    expect(quote({ ...prices, left: cost }, 'scene', 3).fits).toBe(true);
    // Після звичайного округлення обидві суми були б однакові.
    expect(quote({ ...prices, left: cost - 1 }, 'scene', 3)).toEqual({
      text: 'Не вміщається в ліміт: лишилося 0,01 $, а треба ≈0,02 $.',
      fits: false,
    });
    expect(quote({ ...prices, left: -50 }, 'scene').text).toContain('лишилося 0,00 $');
  });
});

it('номер замовлення приймає лише такий, який складає сторінка', () => {
  expect(batchSchema.safeParse('0123456789abcdef0123456789abcdef').success).toBe(true);
  expect(batchSchema.safeParse('').success).toBe(false);
  expect(batchSchema.safeParse('0123456789abcdef0123456789abcdef:1').success).toBe(false);
});
