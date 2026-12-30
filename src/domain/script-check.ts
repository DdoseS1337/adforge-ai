import { rulesOf, WARNING_SHARE } from './rules';
import {
  amount,
  type Grounds,
  MOTIONS,
  PARTS,
  type Part,
  photosNeeded,
  SCRIPTS_AT_ONCE,
  type Script,
  type ScriptShot,
  secondsOf,
  TOTAL_SECONDS,
} from './script';
import { lettersIn, withoutStress } from './voice';

/**
 * Перевіряє сценарій кодом: час, довжину напису, слова з опису товару, правила категорії й
 * посилання на рекламу. Claude отримує цей самий перелік і виправляє сам, а людина його бачить.
 */

const LETTERS_PER_SECOND = 15;

/** Про ставки й виграші не говоримо в жодній категорії. */
const NEVER_SAY = ['джекпот', 'виграй', '___'];
const NEVER_SAY_WHOLE = /(?<!\p{L})(?:слот|приз)(?:и|а|у|ів|ом|ами)?(?!\p{L})/gu;
const NEVER_SHOW = [
  ...['зброя', 'зброєю', 'військов', 'солдат', 'червоний хрест', 'кров'],
  ...['weapon', 'rifle', 'soldier', 'blood', 'wound', 'red cross', 'casino', 'coins', 'jackpot'],
];
/** «Рукавиця» це річ, а не рука. */
const PEOPLE = /(?<!\p{L})(?:рук(?!ави)|людин|люди|людей|чоловік|жінк|пальц|долон)/iu;

/** Числа без пробілів між тисячами: «1 851 грн» це 1851. */
const numbersIn = (line: string): string[] =>
  line.replace(/(?<=\d)[ \u00a0](?=\d{3}(?!\d))/g, '').match(/\d+/g) ?? [];

/** Лапки, апострофи, тире й пробіли в описі та в цитаті можуть бути різні, а слова ті самі. */
const plain = (line: string) =>
  line
    .toLowerCase()
    .replace(/[’‘`´']/g, 'ʼ')
    .replace(/[«»“”„]/g, '"')
    .replace(/[–—−]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

const range = ([from, to]: readonly [number, number]) =>
  from === to ? `${from}` : `${from}–${to}`;
const outside = (value: number, [from, to]: readonly [number, number]) =>
  value < from || value > to;

/** Усе, що не так із самим сценарієм. Порожній перелік означає, що його можна знімати. */
export function problemsOf(script: Script, grounds: Grounds): string[] {
  const { product } = grounds;
  const { shots } = script;
  const found: string[] = [];
  const total = secondsOf(script);
  if (outside(total, TOTAL_SECONDS)) {
    found.push(`ролик триває ${amount(total)} с, а треба ${range(TOTAL_SECONDS)}`);
  }
  found.push(...orderProblems(shots));

  const about = [product.name, product.price, product.about].join('\n');
  for (const [index, shot] of shots.entries()) {
    const problems = shotProblems(shot, grounds, about);
    found.push(...problems.map((problem) => `кадр ${index + 1}: ${problem}`));
  }
  const lights = new Set(
    shots.flatMap(({ make }) => (make.way === 'comfy' ? [make.scene.light] : [])),
  );
  if (lights.size > 1) found.push('у сценах різне світло, а місця мають виглядати як один ролик');

  found.push(
    ...lastProblems(script, product, total),
    ...wordProblems(script, product),
    ...sourceProblems(script, grounds),
  );
  return found;
}

function orderProblems(shots: ScriptShot[]): string[] {
  const parts = Object.keys(PARTS) as Part[];
  const order = shots.map(({ part }) => parts.indexOf(part));
  const mixed = order.some((part, index) => index > 0 && part < (order[index - 1] ?? 0));
  return [
    ...(mixed ? ['частини йдуть не по черзі: хук, товар у дії, чому він, ціна'] : []),
    ...parts.flatMap((part) => {
      const { label, seconds, shots: count } = PARTS[part];
      const mine = shots.filter((shot) => shot.part === part);
      const time = secondsOf({ shots: mine });
      return [
        ...(outside(mine.length, count)
          ? [`«${label}»: кадрів ${mine.length}, а треба ${range(count)}`]
          : []),
        ...(mine.length > 0 && outside(time, seconds)
          ? [`«${label}» триває ${amount(time)} с, а треба ${range(seconds)}`]
          : []),
      ];
    }),
  ];
}

function shotProblems(shot: ScriptShot, { photos }: Grounds, about: string): string[] {
  const { seconds, text, textAt, voice, facts, make, part, see } = shot;
  const found: string[] = [];
  const said = withoutStress(voice).length;
  if (said > lettersIn(seconds)) {
    found.push(
      `диктор не встигне: у репліці ${said} знаків, а за ${amount(seconds)} с можна ${lettersIn(seconds)}`,
    );
  }
  if (/\d/.test(voice)) found.push('числа для диктора пиши словами');
  if (/[a-z]/i.test(voice)) found.push('назви для диктора пиши українськими літерами, як їх чути');
  if (textAt >= seconds) found.push('напис зʼявляється, коли кадр уже скінчився');
  const pace = text.join(' ').length / Math.max(seconds - textAt, 0.1);
  if (text.length > 0 && textAt < seconds && pace > LETTERS_PER_SECOND) {
    found.push(`напис не встигнуть прочитати: ${Math.round(pace)} знаків за секунду`);
  }

  const known = plain(about);
  for (const fact of facts) {
    if (!known.includes(plain(fact))) found.push(`в описі товару немає слів «${fact}»`);
  }
  if (part !== 'hook' && facts.length === 0) found.push('не вказано, на що в описі він спирається');
  const allowed = new Set(numbersIn(about));
  for (const number of numbersIn(text.join('\n'))) {
    if (!allowed.has(number)) found.push(`числа ${number} немає в описі товару`);
  }

  const unknown = photosNeeded(shot).filter((photo) => !photos.includes(photo));
  for (const photo of unknown) found.push(`фото «${photo}» в цього товару немає`);
  if (make.way === 'code') {
    const { label, photos: count } = MOTIONS[make.motion];
    if (outside(make.photos.length, count)) {
      found.push(`рух «${label}» бере фото: ${range(count)}, а тут ${make.photos.length}`);
    }
  }
  if (make.way === 'comfy' && PEOPLE.test(see)) {
    found.push('ComfyUI малює лише місце навколо товару, без людей і рук');
  }
  return found;
}

/** Останній кадр: ціна й попередження, яке застосунок додає сам. */
function lastProblems(script: Script, product: Grounds['product'], total: number): string[] {
  const last = script.shots.at(-1);
  if (!last) return [];
  const found: string[] = [];
  const [price] = numbersIn(product.price);
  if (price && !numbersIn(last.text.join('\n')).includes(price)) {
    found.push(`в останньому кадрі немає ціни «${product.price}»`);
  }
  const { warning } = rulesOf(product.rules);
  if (!warning) return found;
  if (last.text.length > 2) {
    found.push('в останньому кадрі до двох рядків напису: під ними стає попередження');
  }
  const needed = Math.max(total * WARNING_SHARE, warning.text.length / LETTERS_PER_SECOND);
  if (last.seconds < needed) {
    const enough = Math.ceil(needed * 2) / 2;
    found.push(
      `попередження не встигнуть прочитати: останній кадр має тривати від ${amount(enough)} с`,
    );
  }
  return found;
}

/** Усе, що побачить або почує людина. */
const spokenIn = ({ title, idea, ad, shots }: Script) =>
  [title, idea, ad.title, ad.text, ...shots.flatMap(({ text, voice }) => [text.join(' '), voice])]
    .join('\n')
    .toLowerCase();

function wordProblems(script: Script, product: Grounds['product']): string[] {
  const spoken = spokenIn(script);
  const shown = script.shots
    .flatMap(({ see, make }) => [
      see,
      ...(make.way === 'phone' ? [make.prompt] : []),
      ...(make.way === 'comfy' ? [make.thing?.phrase, ...Object.values(make.scene)] : []),
    ])
    .join('\n')
    .toLowerCase();
  const banned = [...NEVER_SAY, ...rulesOf(product.rules).words];
  return [
    ...banned.filter((word) => spoken.includes(word)),
    ...(spoken.match(NEVER_SAY_WHOLE) ?? []),
  ]
    .map((word) => `слово, якого в цій рекламі бути не може: «${word}»`)
    .concat(
      NEVER_SHOW.filter((sight) => shown.includes(sight) && !shown.includes(`no ${sight}`)).map(
        (sight) => `у кадрі не показуємо: «${sight}»`,
      ),
    );
}

function sourceProblems({ evidence }: Script, { ads }: Grounds): string[] {
  const known = new Map(ads.map(({ no, own }) => [no, own]));
  const used = evidence.map(({ ad }) => ad);
  const missing = used.filter((no) => !known.has(no));
  const lacks = (own: boolean) =>
    ads.some((ad) => ad.own === own) && !used.some((no) => known.get(no) === own);
  return [
    ...missing.map((no) => `реклами №${no} на дошці немає`),
    ...(lacks(true) ? ['немає опори на нашу рекламу, а вона на дошці є'] : []),
    ...(lacks(false) ? ['немає опори на чужу рекламу, а вона на дошці є'] : []),
  ];
}

/** Людина попросила сценарії, для яких нічого не треба знімати. */
export const problemsWithoutPhone = ({ shots }: Script): string[] =>
  shots.flatMap(({ make }, index) =>
    make.way === 'phone'
      ? [`кадр ${index + 1}: телефоном цього разу не знімаємо, візьми code або comfy`]
      : [],
  );

/** Сценарії одного заходу мають бути справді різними. `others` це ті, що вже збережено. */
export function problemsBeside(script: Script, others: Script[]): string[] {
  const sameHook = others.find(({ hook }) => hook === script.hook);
  const sameAngle = others.find(({ angle }) => angle === script.angle);
  const ready = ({ shots }: Script) => shots.every(({ make }) => make.way === 'code');
  const last = others.length === SCRIPTS_AT_ONCE - 1;
  return [
    ...(sameHook ? [`такий самий хук уже має «${sameHook.title}», візьми інший`] : []),
    ...(sameAngle ? [`таку саму вигоду вже показує «${sameAngle.title}», візьми іншу`] : []),
    ...(last && ![script, ...others].some(ready)
      ? ['хоча б один сценарій має бути лише з кадрів застосунку (code): його можна зробити одразу']
      : []),
  ];
}
