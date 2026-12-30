import type { IdeaInput } from './analysis';
import { ideaCode } from './codes';
import { moneyIn } from './money';
import type { RulesKey } from './rules';
import { adTextOf, type Script, secondsLabel, secondsOf } from './script';
import { latin } from './slug';
import { type AdText, adName, FORMATS, type Format, fileName, isVideo } from './studio';
import { dateLabel, type IsoDate } from './time';
import { stopAfter, type Terms } from './trial';

/** Прийнятий файл студії, готовий стати в рекламний кабінет. */
export type LaunchFile = {
  id: string;
  /** Напис на ньому. null, якщо кадр чистий. */
  text: AdText | null;
  /** Сценарій, за яким зібрано ролик. Написи й попередження в такому ролику вже є. */
  script: Script | null;
  rules: RulesKey;
  format: Format;
  mime: string;
  product: string;
  idea: LaunchIdea | null;
};
export type LaunchIdea = Pick<IdeaInput, 'title' | 'hookText' | 'offer' | 'cta'> & {
  no: number;
  /** Умови тесту. null, якщо їх не записали. */
  terms: Terms | null;
};

export const NOTES = 'Тексти й мітки.txt';
const CLEAN = 'Без тексту';

/**
 * Мітки для кабінету, у якому їх ще немає. За номером оголошення замовлення з CRM знаходить саме
 * його, хоч би скільки разів оголошення перейменували.
 */
const LINK_TAGS = [
  [
    'Meta, поле URL parameters',
    'utm_source=facebook&utm_medium=cpc&utm_campaign={{campaign.id}}&utm_term={{adset.id}}&utm_content={{ad.id}}',
  ],
  [
    'Google Ads, поле Final URL suffix',
    'utm_source=google&utm_medium=cpc&utm_campaign={campaignid}&utm_term={adgroupid}&utm_content={creative}',
  ],
  [
    'Google Ads для Performance Max, те саме поле',
    'utm_source=google&utm_medium=cpc&utm_campaign={campaignid}&utm_content={assetgroupid}',
  ],
] as const;

/** Що й під якою назвою лежить в архіві. Шляхи йдуть у тому самому порядку, що й файли. */
export function launchPlan(files: LaunchFile[], date: IsoDate): { paths: string[]; notes: string } {
  const paths = pathsOf(files);
  const listed = files.map((file, index) => ({ file, path: paths[index] ?? '' }));
  const groups = [...Map.groupBy(listed, ({ file }) => file.idea?.no ?? null).values()];
  const notes = [
    [`Реклама для запуску, ${dateLabel(date)}`],
    [
      '1. Назви оголошення так само, як файл, лише без .jpg чи .mp4. Код AF-… на початку не прибирай: за ним видно, з якої ідеї воно виросло.',
      '2. Перевір мітки в посиланні. Вони внизу цього файла.',
      '3. Там, де щось намалював ШІ, у файлі є позначка про це. Meta читає її сама, а в Google Ads і TikTok для цього є окреме поле.',
    ],
    ...groups.flatMap((group) => [
      ideaLines(
        group[0]?.file.idea ?? null,
        group.every(({ file }) => file.script),
      ),
      ...group.map(({ file, path }) => [path, ...fileAbout(file).map((line) => `    ${line}`)]),
    ]),
    ['МІТКИ ДЛЯ ПОСИЛАННЯ'],
    [
      'За мітками видно, яке оголошення привело замовлення. Якщо в кабінеті вони вже є, скопіюй їх із чинного оголошення й нічого не міняй: за ними рахує твоя аналітика. Якщо міток ще немає, постав ці.',
    ],
    ...LINK_TAGS.map(([place, tags]) => [`${place}:`, tags]),
  ];
  // Без позначки на початку TextEdit на Mac показав би українські літери кракозябрами.
  return {
    paths,
    notes: `\ufeff${notes.map((lines) => lines.join('\r\n')).join('\r\n\r\n')}\r\n`,
  };
}

/**
 * Готова реклама лежить зверху, чисті кадри в теці. Два варіанти зрідка мають однаковий хвіст
 * назви, тоді він довшає: інакше під час розпакування один затер би інший.
 */
function pathsOf(files: LaunchFile[]): string[] {
  const named = files.map((file) => ({ ...file, ideaNo: file.idea?.no ?? null }));
  const alike = Map.groupBy(named, (file) => adName(file));
  return named.map((file) => {
    const name = fileName(file, alike.get(adName(file))?.length === 1 ? undefined : 8);
    return file.text || file.script ? name : `${CLEAN}/${name}`;
  });
}

/** У ролика за сценарієм текст оголошення свій, тож загальний лише плутав би. */
function ideaLines(idea: LaunchIdea | null, scripted: boolean): string[] {
  if (!idea) return ['БЕЗ ІДЕЇ'];
  const lines: [string, string][] = [
    ['Головний текст', scripted ? '' : idea.hookText],
    ['Пропозиція', idea.offer],
    ['Заклик', idea.cta],
  ];
  return [
    `${ideaCode(idea.no)} ${idea.title}`,
    ...lines.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`),
    ...(idea.terms ? termsLines(idea.terms) : []),
  ];
}

function termsLines({ question, target, budget, currency }: Terms): string[] {
  const money = moneyIn(currency);
  return [
    `Перевіряємо: ${question.replace(/\s+/g, ' ')}`,
    `Бюджет тесту: ${money(budget)}. Готові платити за замовлення до ${money(target)}.`,
    `Вимкнути раніше: якщо після ${money(stopAfter(target))} не буде жодного замовлення.`,
  ];
}

function fileAbout({ text, script, rules, format, ...file }: LaunchFile): string[] {
  const about = `${isVideo(file) ? 'Ролик' : 'Картинка'} ${FORMATS[format].label}`;
  if (script) {
    const drawn = script.shots.some(({ make }) => make.way === 'comfy');
    return [
      `${about}, ${secondsLabel(secondsOf(script))}, готовий${drawn ? '' : ', без кадрів від ШІ'}`,
      `Заголовок: ${script.ad.title}`,
      `Текст: ${adTextOf(script, rules).replace(/\s+/g, ' ')}`,
    ];
  }
  if (!text) return [`${about}, без тексту`];
  return [
    `${about}, напис: ${[text.headline, text.price, text.button].filter(Boolean).join(' / ')}`,
  ];
}

/** Назва архіву: AF-0002_zamir-na-balkoni_2026-12-29.zip, а без ідеї назва простору. */
export function packName(
  workspace: string,
  idea: Pick<LaunchIdea, 'no' | 'title'> | null,
  date: IsoDate,
): string {
  const parts = idea ? [ideaCode(idea.no), latin(idea.title, 40)] : [workspace];
  return `${[...parts, date].filter(Boolean).join('_')}.zip`;
}
