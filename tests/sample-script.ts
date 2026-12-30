import { SCENES } from '@/domain/scenes';
import type { Grounds, Motion, Script, ScriptShot } from '@/domain/script';

/** Вигаданий товар і справний сценарій для нього: усі кадри малює застосунок, разом 15 секунд. */
export const PRODUCT = {
  name: 'Термокружка',
  price: '1 290 грн',
  about: 'Термокружка на 450 мл. Подвійна сталева стінка. Кришка закривається на клямку.',
};

type Make<W> = Extract<ScriptShot['make'], { way: W }>;
const code = (motion: Motion): Make<'code'> => ({
  way: 'code',
  motion,
  photos: ['Товар'],
});
export const COMFY: Make<'comfy'> = { way: 'comfy', scene: SCENES.lake, photos: [] };
export const PHONE: Make<'phone'> = {
  way: 'phone',
  tip: 'Знімай збоку, світло з вікна. Рука закриває кришку.',
  prompt: 'Vertical phone video: a hand closes the lid of a green tumbler by the window.',
};

const shot = (changes: Partial<ScriptShot> & Pick<ScriptShot, 'part' | 'seconds'>): ScriptShot => ({
  see: 'Кружка стоїть посередині кадру.',
  camera: 'Стоїть',
  text: [],
  textAt: 0,
  voice: '',
  sound: 'Короткий удар',
  facts: [],
  make: code('zoom'),
  ...changes,
});

export function sampleScript(changes: Partial<Script> = {}): Script {
  return {
    title: 'Що це за тінь',
    hook: 'question',
    angle: 'comfort',
    idea: 'Кружка не обпікає руку.',
    why: 'Загадка дає причину додивитися.',
    test: 'Чи досидять до ціни.',
    evidence: [],
    theme: 'clean',
    look: { place: 'Рівне тло', light: 'Мʼяке', sound: 'Швидкий ритм' },
    shots: [
      shot({ part: 'hook', seconds: 2, text: ['Що це?'], make: code('guess') }),
      shot({
        ...{ part: 'action', seconds: 3.5, text: ['Подвійна сталь'] },
        facts: ['Подвійна сталева стінка'],
      }),
      shot({
        ...{ part: 'action', seconds: 3.5, text: ['На клямку'], make: code('drop') },
        facts: ['Кришка закривається на клямку'],
      }),
      shot({ part: 'why', seconds: 3, text: ['450 мл'], facts: ['на 450 мл'] }),
      shot({
        ...{ part: 'price', seconds: 3, text: ['1 290 грн'], make: code('price') },
        facts: ['1 290 грн'],
      }),
    ],
    ad: { title: 'Вгадаєш за тінню?', text: 'Подвійна сталь і кришка на клямку. 1 290 грн.' },
    questions: [],
    ...changes,
  };
}

/** Той самий сценарій з іншими кадрами: ключ це номер кадру з нуля. */
export function withShots(
  changes: Record<number, Partial<ScriptShot>>,
  script = sampleScript(),
): Script {
  return {
    ...script,
    shots: script.shots.map((item, index) => ({ ...item, ...changes[index] })),
  };
}

export const sampleGrounds = (
  product: Partial<Grounds['product']> = {},
  changes: Partial<Grounds> = {},
): Grounds => ({
  product: { ...PRODUCT, rules: 'none', ...product },
  photos: ['Товар'],
  ads: [],
  ...changes,
});
