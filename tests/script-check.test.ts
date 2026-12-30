import { describe, expect, it } from 'vitest';
import {
  adTextOf,
  bestFile,
  framesLabel,
  type Script,
  type ScriptShot,
  scriptSchema,
  secondsLabel,
} from '@/domain/script';
import { problemsBeside, problemsOf } from '@/domain/script-check';
import { COMFY, PHONE, sampleGrounds, sampleScript, withShots } from './sample-script';

const problems = (script: Script, grounds = sampleGrounds()) => problemsOf(script, grounds);
/** Перевіряє сценарій, у якому змінено один кадр. */
const inShot = (index: number, changes: Partial<ScriptShot>) =>
  problems(withShots({ [index]: changes }));

describe('сценарій', () => {
  it('справний проходить і схему, і перевірку', () => {
    expect(scriptSchema.parse(sampleScript())).toEqual(sampleScript());
    expect(problems(sampleScript())).toEqual([]);
  });

  it.each<[string, Script, string]>([
    [
      'рядок напису не вміщається в кадр',
      withShots({ 0: { text: ['Девʼятнадцять знаків'] } }),
      'до 18 знаків',
    ],
    [
      'опис для моделі українською',
      withShots({
        1: { make: { ...PHONE, prompt: 'Рука закриває кришку кружки біля вікна зранку.' } },
      }),
      'англійською',
    ],
  ])('схема не пускає: %s', (_name, script, message) => {
    expect(scriptSchema.safeParse(script).error?.issues[0]?.message).toContain(message);
  });

  it.each<[string, string[], string]>([
    ['коротший за 15 секунд', inShot(1, { seconds: 2.5 }), 'ролик триває 14 с, а треба 15–20'],
    ['частини переплутано', inShot(0, { part: 'why' }), 'не по черзі'],
    ['хука немає', inShot(0, { part: 'action' }), '«Хук»: кадрів 0, а треба 1'],
    ['хук затягнуто', inShot(0, { seconds: 4 }), '«Хук» триває 4 с, а треба 2–3'],
    [
      'диктор не встигає',
      inShot(1, { voice: 'раз два три чотири пʼять шість сім вісім девʼять десять' }),
      'диктор не встигне: у репліці 55 знаків, а за 3,5 с можна 42',
    ],
    ['число для диктора цифрами', inShot(1, { voice: 'Влазить 450' }), 'пиши словами'],
    ['напис запізнюється', inShot(1, { textAt: 3.5 }), 'коли кадр уже скінчився'],
    [
      'напис не прочитати',
      inShot(0, { text: ['Дуже довгий напис', 'у два рядки'], textAt: 1 }),
      'напис не встигнуть прочитати: 29 знаків',
    ],
    ['цитати немає в описі', inShot(1, { facts: ['Титан'] }), 'немає слів «Титан»'],
    ['кадр ні на що не спирається', inShot(1, { facts: [] }), 'на що в описі він спирається'],
    ['число вигадане', inShot(1, { text: ['12 годин тепла'] }), 'числа 12 немає в описі'],
    [
      'фото, якого немає',
      inShot(1, { make: { way: 'code', motion: 'zoom', photos: ['Дно'] } }),
      'фото «Дно» в цього товару немає',
    ],
    [
      'руху бракує фото',
      inShot(1, { make: { way: 'code', motion: 'swap', photos: ['Товар'] } }),
      'рух «Переворот» бере фото: 2, а тут 1',
    ],
    [
      'людина в кадрі ComfyUI',
      inShot(1, { make: COMFY, see: 'Рука бере кружку.' }),
      'без людей і рук',
    ],
    ['ціна зникла', inShot(4, { text: ['Обери колір'] }), 'немає ціни «1 290 грн»'],
    ['азартна гра', inShot(1, { text: ['Твій слот'] }), 'бути не може: «слот»'],
    ['зброя в кадрі', inShot(1, { see: 'Поруч лежить зброя.' }), 'не показуємо: «зброя»'],
  ])('знаходить: %s', (_name, found, message) => {
    expect(found.join('; ')).toContain(message);
  });

  it('рукавиця з набору це товар, а не рука', () => {
    expect(inShot(1, { make: COMFY, see: 'Рукавиця лежить на камені.' })).toEqual([]);
    expect(inShot(1, { make: COMFY, see: 'Руки тримають рукавицю.' })).toHaveLength(1);
  });

  it('число з опису можна написати в будь-якому кадрі, як би його не розбили на тисячі', () => {
    expect(inShot(1, { text: ['450 мл'] })).toEqual([]);
    expect(inShot(4, { text: ['1290 грн'] })).toEqual([]);
    expect(inShot(4, { text: ['290 грн'] }).join()).toContain('числа 290 немає');
  });

  it('цитату впізнає попри інші лапки, апострофи й тире', () => {
    const about = `Кришка «Ліс» – м'яка. ${sampleGrounds().product.about}`;
    const script = withShots({ 1: { facts: ['кришка "ліс" - мʼяка'] } });
    expect(problems(script, sampleGrounds({ about }))).toEqual([]);
  });

  it('у намальованих місцях світло одне: інакше це різні ролики', () => {
    const night = { ...COMFY, scene: { ...COMFY.scene, light: 'cold moonlight' } };
    expect(problems(withShots({ 1: { make: COMFY }, 2: { make: COMFY } }))).toEqual([]);
    expect(problems(withShots({ 1: { make: COMFY }, 2: { make: night } })).join()).toContain(
      'різне світло',
    );
  });
});

describe('медичний виріб', () => {
  const medical = sampleGrounds({ rules: 'medical' });

  it('має попередження, яке встигнуть прочитати', () => {
    expect(problems(sampleScript(), medical).join()).toContain('останній кадр має тривати від 4 с');
    const enough = withShots({ 4: { seconds: 4 } });
    expect(problems(enough, medical)).toEqual([]);
    const crowded = withShots({ 4: { seconds: 4, text: ['1 290 грн', 'Є', 'Бери'] } });
    expect(problems(crowded, medical).join()).toContain('до двох рядків');
  });

  it('не обіцяє врятувати, хоча звичайному товару це слово дозволено', () => {
    const script = withShots(
      { 4: { seconds: 4 } },
      sampleScript({ ad: { title: 'Врятує твій ранок', text: 'Тепло.' } }),
    );
    expect(problems(script)).toEqual([]);
    expect(problems(script, medical).join()).toContain('бути не може: «врят»');
  });

  it('несе попередження і в тексті оголошення', () => {
    const { ad } = sampleScript();
    expect(adTextOf({ ad }, 'none')).toBe(ad.text);
    expect(adTextOf({ ad }, 'medical')).toMatch(/1 290 грн\.\n\nСамолікування .+ з лікарем\.$/s);
  });
});

describe('на що спирається сценарій', () => {
  const ads = [
    { no: 1, own: true },
    { no: 2, own: false },
  ];
  const leaning = (...used: number[]) =>
    problems(
      sampleScript({ evidence: used.map((ad) => ({ ad, takes: 'Загадка на початку' })) }),
      sampleGrounds({}, { ads }),
    );

  it('потрібна і наша реклама, і чужа, якщо вони на дошці є', () => {
    expect(leaning(1, 2)).toEqual([]);
    expect(leaning(2)).toEqual(['немає опори на нашу рекламу, а вона на дошці є']);
    expect(leaning(1)).toEqual(['немає опори на чужу рекламу, а вона на дошці є']);
  });

  it('номер, якого на дошці немає, не проходить', () => {
    expect(leaning(1, 2, 9)).toEqual(['реклами №9 на дошці немає']);
  });
});

describe('три сценарії разом', () => {
  const phone = withShots({ 1: { make: PHONE } });
  const [first, second, third] = [
    sampleScript(),
    { ...phone, hook: 'pain', angle: 'time' } as Script,
    { ...phone, hook: 'surprise', angle: 'occasion' } as Script,
  ];

  it('мають різні хуки й вигоди, а хоч один збирається без зйомки', () => {
    expect(problemsBeside(third, [second, first])).toEqual([]);
    expect(problemsBeside({ ...third, hook: 'pain' }, [second, first])).toHaveLength(1);
    expect(problemsBeside({ ...third, angle: 'time' }, [second, first])).toHaveLength(1);
    expect(problemsBeside(third, [second, phone]).join()).toContain('лише з кадрів застосунку');
  });

  it('доки їх менше, зйомка телефоном не заважає', () => {
    expect(problemsBeside(phone, [])).toEqual([]);
    expect(problemsBeside(third, [phone])).toEqual([]);
  });
});

describe('підписи', () => {
  it('кадри й секунди', () => {
    expect(framesLabel([1])).toBe('Кадр 2');
    expect(framesLabel([0, 1, 4])).toBe('Кадри 1, 2 і 5');
    expect(secondsLabel(16.5)).toBe('16,5 с');
    expect(secondsLabel(19)).toBe('19 с');
  });

  it('на місце кадру стає найновіше відео, а без нього картинка 9:16', () => {
    const [take, clip, tall, scene] = (['take', 'clip', 'tall', 'scene'] as const).map((kind) => ({
      kind,
    }));
    if (!take || !clip || !tall || !scene) throw new Error('Файлів немає');
    expect(bestFile([tall, clip, take])).toBe(clip);
    expect(bestFile([scene, clip])).toBe(clip);
    expect(bestFile([scene, tall])).toBe(scene);
    expect(bestFile([])).toBeNull();
  });
});
