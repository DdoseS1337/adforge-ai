import * as z from 'zod';
import { ideaCode } from './codes';
import type { Script } from './script';
import { latin } from './slug';

/**
 * Формати реклами. Окремі картинки починаються з 1:1 і 4:5, а 9:16 домальовується навколо прийнятої
 * 4:5. Кадр сценарію малюється відразу у 9:16.
 */
export const FORMATS = {
  '1x1': { label: '1:1', width: 1080, height: 1080 },
  '4x5': { label: '4:5', width: 1080, height: 1350 },
  '9x16': { label: '9:16', width: 1080, height: 1920 },
} as const;

export type Format = keyof typeof FORMATS;

export const FIRST_FORMATS = ['4x5', '1x1'] as const satisfies Format[];
export type FirstFormat = (typeof FIRST_FORMATS)[number];

/**
 * Що робить студія: вирізає товар із фото, ставить його в сцену, домальовує до 9:16, оживляє,
 * накладає текст, приймає відео з телефона для сценарію (take) або складає за ним цілий ролик
 * (film). Перші чотири малює ComfyUI, решту застосунок робить сам.
 */
export const SHOT_KINDS = ['cutout', 'scene', 'tall', 'clip', 'ad', 'take', 'film'] as const;
export type ShotKind = (typeof SHOT_KINDS)[number];

/** Те, що малює ComfyUI, а отже, коштує грошей. */
export const REMOTE_KINDS = ['cutout', 'scene', 'tall', 'clip'] as const satisfies ShotKind[];
export type RemoteKind = (typeof REMOTE_KINDS)[number];

export const isRemote = (kind: ShotKind): kind is RemoteKind =>
  (REMOTE_KINDS as readonly ShotKind[]).includes(kind);

/** Що ComfyUI малює після цього файла сам, коли робить кадр для сценарію: картинка одразу оживає. */
const NEXT: Partial<Record<ShotKind, RemoteKind>> = { scene: 'clip' };
export const nextOf = (kind: ShotKind) => NEXT[kind] ?? null;

/** Усе, що намалюється з одного замовлення. Поза сценарієм кожен крок вирішує людина. */
export function pathOf(kind: ShotKind, forScript: boolean): ShotKind[] {
  const next = forScript ? nextOf(kind) : null;
  return next ? [kind, ...pathOf(next, true)] : [kind];
}

/** Ролик, із текстом чи без. */
export const isVideo = ({ mime }: { mime: string | null }) => mime?.startsWith('video/') ?? false;

export const SHOT_STATUSES = {
  waiting: 'У черзі',
  sending: 'Надсилається',
  running: 'Малюється',
  done: 'Готово',
  failed: 'Не вийшло',
  /** Відповідь загубилася: ComfyUI міг узяти роботу, тож сам застосунок її не повторює. */
  unknown: 'Невідомо, чи запустилося',
  canceled: 'Зупинено',
} as const;
export type ShotStatus = keyof typeof SHOT_STATUSES;

/** Стани, у яких робота ще йде. */
export const OPEN_STATUSES = ['waiting', 'sending', 'running'] as const satisfies ShotStatus[];

export const isOpen = (status: ShotStatus) =>
  (OPEN_STATUSES as readonly ShotStatus[]).includes(status);

export const REJECT_REASONS = {
  product: 'Товар змінився',
  place: 'Не той розмір чи місце товару',
  scene: 'Не та сцена',
  light: 'Світло чи тінь несправжні',
  defect: 'Брак: зайве, криве, шви',
  taste: 'Просто не подобається',
} as const;
export type RejectReason = keyof typeof REJECT_REASONS;

export const CAMERAS = {
  still: {
    label: 'Камера стоїть',
    about: 'Товар лишається справжнім у кожному кадрі, рухається лише тло.',
  },
  moving: {
    label: 'Камера рухається',
    about: 'Жвавіше, але товар домальовує модель: стеж за написами й формою.',
  },
} as const;
export type Camera = keyof typeof CAMERAS;

/** Модель малює за англійським описом: інша мова потрапляє сюди лише помилково. */
const english = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .regex(/^[\x20-\x7e’–—]*$/, 'Опис для моделі має бути англійською.');

/** Як назвати товар моделі: «green travel tumbler». */
export const phraseSchema = english(120);

const words = (about: string) => english(300).min(3).describe(about);

/** Сцена словами для моделі. Описи верху й низу потрібні, щоб домалювати 9:16. */
export const sceneSchema = z.object({
  title: z.string().trim().min(2).max(60).describe('Коротка назва сцени українською'),
  place: words('A real place around the product, without the product itself'),
  surface: words('What exactly the product stands on, a noun phrase'),
  light: words('The light of the photograph, a noun phrase'),
  above: words('What one would see above the frame, continuing the same photograph'),
  below: words('What one would see below the frame, continuing the same photograph'),
  motion: words('Two or three small movements in the background, full sentences'),
  view: z
    .enum(['above'])
    .optional()
    .describe(
      'Set it only when the product was photographed from above, lying flat. Then the whole scene is seen straight from above too: no horizon and no sky in any field',
    ),
});
export type Scene = z.infer<typeof sceneSchema>;

export const LOOKS = {
  calm: { label: 'Спокійний', about: 'Заголовок із засічками по центру' },
  bold: { label: 'Гучний', about: 'Великі вузькі літери зліва' },
  card: { label: 'На плашці', about: 'Текст на суцільному тлі, видно на будь-якій картинці' },
} as const;
export type Look = keyof typeof LOOKS;

/**
 * Знаки, які є в усіх шрифтах шаблону. Емодзі та рідкісні символи не пропускаємо: рушій тексту
 * пішов би по них в інтернет і передав би туди сам напис.
 */
const PRINTABLE =
  /^[ -~\u00a0-\u00ac\u00ae-\u00ff\u0401-\u040c\u040e-\u044f\u0451-\u045c\u045e\u045f\u0490\u0491\u02bc–—‘-‚“-„•…‹›€₴№™−]*$/;

const line = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Задовго: сюди вміщується до ${max} знаків.`)
    .regex(PRINTABLE, 'Прибери емодзі й незвичні символи: у шрифтах реклами їх немає.');

export const adTextSchema = z
  .object({
    look: z.enum(Object.keys(LOOKS) as [Look]).default('calm'),
    brand: line(40).default(''),
    headline: line(90).min(1, 'Впиши заголовок.'),
    price: line(24).default(''),
    button: line(24).default(''),
  })
  .refine((text) => !Object.values(text).some((value) => /_{2,}/.test(value)), {
    // Claude лишає пропуск там, де не знає факту. У рекламу такий текст іти не може.
    message: 'У тексті лишився пропуск «___». Впиши справжнє значення.',
  });
export type AdText = z.infer<typeof adTextSchema>;

/** Друкарські дрібниці: апостроф, лапки, тире. Короткі слова не лишаються самі в кінці рядка. */
export const typeset = (text: string) =>
  text
    .replace(/(?<=\p{L})['ʼ](?=\p{L})/gu, '’')
    .replace(/"([^"]+)"/g, '«$1»')
    .replace(/ [-–—] /g, '\u00a0– ')
    .replace(/(?<=^|[\s(«])(\p{L}{1,2}) /gu, '$1\u00a0')
    .replace(/(?<=\d) (?=\d{3}|[₴$€%№]|грн)/g, '\u00a0');

/** Усе, що треба, щоб зробити такий самий файл ще раз. */
export type Recipe = {
  scene?: Scene;
  /** Що стоїть у сцені, якщо це не основне фото товару. */
  thing?: { sha256: string; phrase: string };
  camera?: Camera;
  text?: AdText;
  /** Ролик за сценарієм: слова сценарію на той час і файл кожного кадру. */
  film?: FilmRecipe;
  /** Скільки секунд триває відео з телефона. */
  length?: number;
};

export type FilmRecipe = {
  script: Script;
  /** Файли кадрів по черзі. null: кадр намалював сам застосунок. */
  files: (string | null)[];
  /** Номери кадрів, замість яких стоїть ескіз. Поки вони є, це чернетка. */
  sketches: number[];
  /** Чий голос звучить. Немає: ролик зібрано без диктора. */
  voice?: string | null;
};

/** Номер замовлення складає сторінка: за ним той самий натиск двічі не спрацює. */
export const batchSchema = z.string().regex(/^[0-9a-f]{32}$/);

/** Скільки файлів можна замовити за раз: помилка в замовленні не має коштувати дорого. */
export const MAX_SHOTS_AT_ONCE = 12;

/**
 * Скільки секунд працює сервер над одним файлом. Виміряно під час проби на RTX PRO 6000; щойно
 * в просторі є свої запуски, рахуємо за ними. Текст накладає сам застосунок.
 */
export const TYPICAL_SECONDS: Record<ShotKind, number> = {
  cutout: 2,
  scene: 5,
  tall: 6,
  clip: 78,
  ad: 0,
  take: 0,
  film: 0,
};

/** «8 с», «1 хв 20 с», «12 хв». */
export function durationLabel(seconds: number): string {
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))} с`;
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round((seconds - minutes * 60) / 10) * 10;
  return minutes < 10 && rest > 0 && rest < 60
    ? `${minutes} хв ${rest} с`
    : `${Math.round(seconds / 60)} хв`;
}

/** Ціна запуску в мільйонних долара: одна картинка коштує пів цента, до копійок не округлиш. */
export const costOf = (seconds: number, usdPerHour: number) =>
  Math.round((seconds * usdPerHour * 1_000_000) / 3600);

/** «0,005 $», «0,08 $», «1,20 $»: доки сума менша за цент, показуємо й десяті частки цента. */
export function costLabel(microUsd: number, round = Math.round): string {
  const digits = microUsd >= 10_000 || microUsd === 0 ? 2 : 3;
  const usd = round((microUsd * 10 ** digits) / 1_000_000) / 10 ** digits;
  return `${usd.toFixed(digits).replace('.', ',')} $`;
}

/** Залишок округлюємо вниз: обіцяти більше, ніж є, не можна. */
export const leftLabel = (microUsd: number) => costLabel(Math.max(0, microUsd), Math.floor);

/** За чим рахуємо замовлення. */
export type Prices = {
  /** Скільки секунд зазвичай іде на один файл кожного виду. */
  seconds: Record<ShotKind, number>;
  /** null: ціни години не задано, тож знаємо лише час. */
  usdPerHour: number | null;
  /** Скільки мільйонних долара лишилося до ліміту. null: ліміт не діє. */
  left: number | null;
};

/** Скільки коштуватимуть такі файли, у мільйонних долара. */
export const priceOf = ({ seconds, usdPerHour }: Prices, kinds: ShotKind[]) =>
  kinds.reduce((sum, kind) => sum + costOf(seconds[kind], usdPerHour ?? 0), 0);

/** Чому замовлення не вміщається в ліміт. null: вміщається. */
export const overLimit = (cost: number, left: number | null): string | null =>
  left === null || cost <= left
    ? null
    : `Не вміщається в ліміт: лишилося ${leftLabel(left)}, а треба ≈${costLabel(cost, Math.ceil)}.`;

export type Quote = { text: string; fits: boolean };

/** Що написати біля кнопки: «≈10 с, ≈0,01 $» або чому замовити не можна. */
export const quote = (prices: Prices, kind: ShotKind, files = 1) =>
  quoteAll(prices, Array<ShotKind>(files).fill(kind));

/** Те саме для замовлення з різних файлів. */
export function quoteAll(prices: Prices, kinds: ShotKind[]): Quote {
  const cost = priceOf(prices, kinds);
  const refusal = overLimit(cost, prices.left);
  if (refusal) return { text: refusal, fits: false };
  const time = `≈${durationLabel(kinds.reduce((sum, kind) => sum + prices.seconds[kind], 0))}`;
  return { text: prices.usdPerHour === null ? time : `${time}, ≈${costLabel(cost)}`, fits: true };
}

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
};

type Named = {
  ideaNo: number | null;
  product: string;
  format: Format | null;
  id: string;
};

/**
 * Назва оголошення: AF-0001_termokruzhka_4x5_1f3a. За кодом ідеї на початку видно, з чого воно
 * виросло, а хвіст відрізняє варіанти.
 */
export function adName({ ideaNo, product, format, id }: Named, tail = 4): string {
  const code = ideaNo === null ? null : ideaCode(ideaNo);
  return [code, latin(product, 40) || 'tovar', format, id.slice(0, tail)].filter(Boolean).join('_');
}

/** Файл зветься так само, як має зватися оголошення. */
export const fileName = (shot: Named & { mime: string }, tail?: number) =>
  `${adName(shot, tail)}.${EXTENSIONS[shot.mime] ?? 'bin'}`;
