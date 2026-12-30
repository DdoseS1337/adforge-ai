import * as z from 'zod';
import { type RulesKey, rulesOf } from './rules';
import { phraseSchema, type ShotKind, sceneSchema } from './studio';
import { TAXONOMY } from './taxonomy';

/**
 * Сценарій короткого ролика 9:16. Його пише Claude або людина, а знімає хто завгодно: телефон,
 * ComfyUI чи сам застосунок. Кожен кадр знає, на які слова з опису товару він спирається.
 */

/** Частини ролика по черзі. Скільки секунд може тривати кожна. */
export const PARTS = {
  hook: { label: 'Хук', seconds: [2, 3], shots: [1, 1] },
  action: { label: 'Товар у дії', seconds: [6, 9], shots: [2, 3] },
  why: { label: 'Чому він', seconds: [3, 5], shots: [1, 2] },
  price: { label: 'Ціна й заклик', seconds: [2, 5], shots: [1, 1] },
} as const;
export type Part = keyof typeof PARTS;

export const TOTAL_SECONDS = [15, 20] as const;

export const WAYS = {
  code: { label: 'Застосунок', about: 'Намалює застосунок із фото товару. Безкоштовно.' },
  comfy: { label: 'ComfyUI', about: 'Намалює ComfyUI: товар стоїть, навколо рухається місце.' },
  phone: { label: 'Телефон', about: 'Треба зняти телефоном і завантажити відео.' },
} as const;
export type Way = keyof typeof WAYS;

/** Рухи, які вміє малювати застосунок, і скільки фото потрібно кожному. */
export const MOTIONS = {
  drop: { label: 'Удар', about: 'Річ падає згори й бʼє об землю', photos: [1, 1] },
  zoom: { label: 'Наїзд', about: 'Камера стрибає по деталях речі й відʼїжджає', photos: [1, 1] },
  scan: {
    label: 'Сканер',
    about: 'Промінь просвічує першу річ, і в ній видно контури решти',
    photos: [2, 9],
  },
  guess: {
    label: 'Загадка',
    about: 'Видно лише контур, біжить час, спалах, і зʼявляється сама річ',
    photos: [1, 1],
  },
  swap: { label: 'Переворот', about: 'Перша річ обертається на другу', photos: [2, 2] },
  burst: {
    label: 'Виліт',
    about: 'З першої речі одна за одною вилітають решта',
    photos: [3, 13],
  },
  price: { label: 'Ціна', about: 'Річ угорі, під нею з ударом стає ціна', photos: [1, 1] },
} as const satisfies Record<string, { label: string; about: string; photos: [number, number] }>;
export type Motion = keyof typeof MOTIONS;

/** Вигляд ролика: тло, кольори, написи й музика. */
export const THEMES = {
  scanner: { label: 'Сканер', about: 'Темний екран із сіткою, блакитне й бурштинове світло' },
  arcade: { label: 'Аркада', about: 'Яскраві промені, неон, темп гри' },
  field: { label: 'Мапа', about: 'Оливкове тло з рельєфом мапи, помаранчеві позначки' },
  clean: { label: 'Світлий', about: 'Світле тло, великі кольорові фігури' },
} as const;
export type Theme = keyof typeof THEMES;

/** Як у сценаріях зветься основне фото товару. Решта фото мають свої підписи. */
export const MAIN_PHOTO = 'Товар';
/** Скільки ще фото може мати товар. */
export const MAX_PHOTOS = 20;

const kinds = <K extends string>(values: Record<K, unknown>, without = '') =>
  z.enum(Object.keys(values).filter((key) => key !== without) as [K, ...K[]]);
const words = (max: number, about: string) =>
  z
    .string()
    .trim()
    .min(2, 'Тут не може бути порожньо.')
    .max(max, `Задовго: до ${max} знаків.`)
    .describe(about);

export const MAX_LINES = 3;
export const MAX_LETTERS = 18;

export const captionSchema = z
  .array(z.string().trim().min(1).max(MAX_LETTERS, `Рядок напису вміщає до ${MAX_LETTERS} знаків.`))
  .max(MAX_LINES, `У кадрі до ${MAX_LINES} рядків напису.`);
export const voiceSchema = z.string().trim().max(160, 'Репліка задовга: до 160 знаків.');

const photoName = z.string().trim().min(1).max(60);
const photoNames = z.array(photoName);

/** Фото, яке стає в сцену замість основного: інший бік, вміст, та сама річ без упаковки. */
const thingSchema = z.object({
  photo: photoName.describe('Підпис фото без тла'),
  phrase: phraseSchema.min(3).describe('Що на ньому, англійською, 2-8 слів, без артикля й бренду'),
});

const waySchema = z.discriminatedUnion('way', [
  z.object({
    way: z.literal('code'),
    motion: kinds<Motion>(MOTIONS).describe('Рух, яким застосунок показує фото'),
    photos: photoNames.min(1).max(13).describe('Підписи фото товару в порядку появи'),
  }),
  z.object({
    way: z.literal('comfy'),
    thing: thingSchema.optional().describe('Яке фото стоїть у сцені. Без цього поля основне'),
    scene: sceneSchema.describe('Місце навколо товару'),
    photos: photoNames.max(2).describe('Фото, які застосунок покладе поверх. Зазвичай порожньо'),
  }),
  z.object({
    way: z.literal('phone'),
    tip: words(400, 'Як зняти: де світло, де камера, що робить рука'),
    prompt: z
      .string()
      .trim()
      .min(40)
      .max(700)
      .regex(/^[\x20-\x7e]*$/, 'Опис кадру для моделі пиши англійською.')
      .describe('Той самий кадр англійською, для моделі, яка малює відео'),
  }),
]);

const shotSchema = z.object({
  part: kinds<Part>(PARTS),
  seconds: z.number().min(1).max(5).multipleOf(0.5),
  see: words(260, 'Що видно: одна дія'),
  camera: words(120, 'Рух камери'),
  text: captionSchema.describe('Рядки напису'),
  textAt: z.number().min(0).max(4).describe('Через скільки секунд зʼявляється напис, зазвичай 0'),
  voice: voiceSchema.describe('Слова диктора, можна порожньо'),
  sound: words(120, 'Звук дії або музика'),
  facts: z
    .array(z.string().trim().min(2).max(300))
    .max(6)
    .describe('Дослівні цитати з опису товару, на які спирається кадр'),
  make: waySchema,
});

export const scriptSchema = z.object({
  title: words(40, 'Коротка назва ролика'),
  hook: kinds(TAXONOMY.hook.values, 'none'),
  angle: kinds(TAXONOMY.angle.values),
  idea: words(140, 'Головна думка одним реченням'),
  why: words(320, 'Чому це може спрацювати'),
  test: words(220, 'Що дізнаємось, якщо запустити'),
  evidence: z
    .array(
      z.object({
        ad: z.number().int().positive().describe('Номер реклами на дошці'),
        takes: words(160, 'Який прийом узято'),
      }),
    )
    .max(4)
    .describe('На яку рекламу з дошки спирається ролик'),
  theme: kinds<Theme>(THEMES).describe('Вигляд кадрів, які малює застосунок'),
  look: z.object({
    place: words(160, 'Місце'),
    light: words(120, 'Світло'),
    sound: words(160, 'Музика й темп'),
  }),
  shots: z.array(shotSchema).min(4).max(6),
  ad: z.object({
    title: words(40, 'Заголовок оголошення'),
    text: words(300, 'Текст оголошення'),
  }),
  questions: z.array(words(160, 'Чого бракує')).max(5),
});
export type Script = z.infer<typeof scriptSchema>;
export type ScriptShot = Script['shots'][number];

/** Підписи всіх фото, без яких кадр не зробити. */
export const photosNeeded = ({ make }: Pick<ScriptShot, 'make'>): string[] =>
  make.way === 'phone'
    ? []
    : [...(make.way === 'comfy' && make.thing ? [make.thing.photo] : []), ...make.photos];

/** Скільки сценаріїв Claude пише за раз. */
export const SCRIPTS_AT_ONCE = 3;

/** Для якого товару писати. `phone`: чи готова людина щось для ролика зняти. */
export const scriptsOrderSchema = z.object({ product: z.uuid(), phone: z.boolean() });
export type ScriptsOrder = z.infer<typeof scriptsOrderSchema>;

export const SCRIPT_REASONS = {
  hook: 'Не чіпляє',
  boring: 'Нудно',
  untrue: 'Сказано неправду про товар',
  hard: 'Складно зняти',
  alike: 'Схоже на те, що вже було',
  taste: 'Просто не подобається',
} as const;
export type ScriptReason = keyof typeof SCRIPT_REASONS;

export const secondsOf = ({ shots }: Pick<Script, 'shots'>) =>
  shots.reduce((sum, { seconds }) => sum + seconds, 0);
/** «2,6»: до десятих, а цілі числа без дробу. */
export const amount = (value: number) => String(Math.round(value * 10) / 10).replace('.', ',');
/** «16,5 с». */
export const secondsLabel = (seconds: number) => `${amount(seconds)} с`;

/** Текст оголошення разом із попередженням категорії. */
export function adTextOf({ ad }: Pick<Script, 'ad'>, rules: RulesKey): string {
  const { warning } = rulesOf(rules);
  return warning ? `${ad.text}\n\n${warning.text}. ${warning.also}` : ad.text;
}

/** «Кадр 2», «Кадри 1, 2 і 5». */
export function framesLabel(indexes: number[]): string {
  const numbers = indexes.map((index) => index + 1);
  const last = numbers.pop();
  return numbers.length > 0 ? `Кадри ${numbers.join(', ')} і ${last}` : `Кадр ${last}`;
}

/** Чи це намальована картинка, яка ще не ожила. */
export const isStill = ({ kind }: { kind: ShotKind }) => kind === 'scene' || kind === 'tall';

/** Який файл стає на місце кадру: найновіше відео, а доки його немає, намальована картинка. */
export const bestFile = <T extends { kind: ShotKind }>(newestFirst: T[]): T | null =>
  newestFirst.find(({ kind }) => kind === 'take' || kind === 'clip') ??
  newestFirst.find(isStill) ??
  null;

/** Що треба знати про товар і дошку, щоб перевірити сценарій. */
export type Grounds = {
  product: { name: string; price: string; about: string; rules: RulesKey };
  /** Підписи всіх фото, основне теж. */
  photos: string[];
  ads: { no: number; own: boolean }[];
};
