import type { Analysis, IdeaInput, IdeaStatus } from '@/domain/analysis';
import type { Source } from '@/domain/links';
import type { AdText, RejectReason } from '@/domain/studio';
import type { Dimension } from '@/domain/taxonomy';

/**
 * Вигадана ніша з вигаданими брендами. Картинки в demo/ads намальовано для цього прикладу,
 * справжньої реклами тут немає. Дати рахуються від сьогодні, тож демо не старіє.
 */

type DemoAd = {
  /** Імʼя файла в demo/ads без розширення. */
  file: string;
  brand: string;
  source: Source;
  startedDaysAgo?: number;
  seenDaysAgo?: number;
  endedDaysAgo?: number;
  addedDaysAgo: number;
  copy?: string;
  starred?: boolean;
  note?: string;
  analysis?: Analysis;
};

/** Одна наша реклама у вигаданому кабінеті. Дні з цих чисел складає demo/results.ts. */
export type DemoResult = {
  file: string;
  name: string;
  campaign: string;
  objective: string;
  status: string;
  /** Скільки в середньому витрачено за день і скільки коштує покупка, у гривнях. */
  perDay: number;
  cost: number;
  /** Частка показів із кліком у перший і в останній день. */
  clickShare: [from: number, to: number];
  /** Мітка кампанії в адресі, за якою замовлення видно в CRM. */
  tag: string;
};

type Tag = [value: string | null, evidence: string];

/** Коротший запис розбору: мітка й доказ парою. */
function analysis(
  input: Omit<Analysis, 'tags' | 'products'> & {
    products?: string[];
    tags: Record<Dimension, Tag>;
  },
): Analysis {
  const tags = Object.fromEntries(
    Object.entries(input.tags).map(([dimension, [value, evidence]]) => [
      dimension,
      { value, evidence },
    ]),
  ) as Analysis['tags'];
  return { products: ['термокружка'], ...input, tags };
}

export const DEMO = {
  workspace: { name: 'Демо: кружки', country: 'UA' },

  brands: [
    {
      kind: 'own' as const,
      name: 'Лісова Кружка',
      domain: 'lisova-kruzhka.example',
      description: 'Вигаданий бренд термокружок із матовим покриттям у природних кольорах.',
    },
    {
      kind: 'competitor' as const,
      name: 'ТермоПік',
      domain: 'termopik.example',
      description: 'Вигаданий конкурент: низька ціна, часті акції.',
    },
    {
      kind: 'competitor' as const,
      name: 'Північ',
      domain: 'pivnich.example',
      description: 'Вигаданий конкурент: термоси для гір, випробування та гарантія.',
    },
    {
      kind: 'competitor' as const,
      name: 'Ковток',
      domain: 'kovtok.example',
      description: 'Вигаданий конкурент: яскраві кружки в подарунок.',
    },
  ],

  ads: [
    {
      file: 'l1',
      brand: 'Лісова Кружка',
      source: 'google',
      startedDaysAgo: 64,
      addedDaysAgo: 40,
      analysis: analysis({
        summary: 'Зелена термокружка на світлому тлі з назвою та ціною.',
        advertiser: 'Лісова Кружка',
        headline: 'Термокружка «Бір», 450 мл',
        offer: null,
        language: 'uk',
        tags: {
          hook: ['none', 'Лише товар і назва'],
          angle: [null, 'Вигоду не названо'],
          proof: ['none', 'Немає підтверджень'],
          structure: ['catalog', 'Товар, назва, ціна 890 ₴'],
          delivery: ['studio', 'Чисте бежеве тло'],
          offer: ['none', 'Звичайна ціна'],
          cta: ['none', 'Кнопки чи прохання немає'],
          tone: ['neutral', 'Опис без емоцій'],
        },
        whyItMayWork: 'Людина, яка вже шукає кружку, одразу бачить обʼєм, колір і ціну.',
        take: 'Чистий кадр з обʼємом і ціною підходить для товарних оголошень.',
        risk: null,
      }),
    },
    {
      file: 'l2',
      brand: 'Лісова Кружка',
      source: 'meta',
      startedDaysAgo: 38,
      endedDaysAgo: 9,
      addedDaysAgo: 36,
      copy: 'Ліс, тиша і щось гаряче в руках. Обирай свій колір на сайті.',
      analysis: analysis({
        summary: 'Кружка посеред намальованого лісу й обіцянка тепла в дорозі.',
        advertiser: 'Лісова Кружка',
        headline: 'Тепло, яке береш із собою',
        body: null,
        offer: null,
        language: 'uk',
        tags: {
          hook: ['story', 'Краєвид, у якому стоїть кружка'],
          angle: ['comfort', '«Тепло, яке береш із собою»'],
          proof: ['none', 'Лише обіцянка'],
          structure: ['catalog', 'Один товар без розповіді'],
          delivery: ['graphic', 'Намальований ліс'],
          offer: ['none', 'Пропозиції немає'],
          cta: ['learn', '«Обирай свій колір на сайті»'],
          tone: ['care', 'Спокійна, тепла інтонація'],
        },
        whyItMayWork: 'Настрій одразу пояснює, для чого кружка.',
        take: 'Показувати місце, де кружкою користуються, а не лише сам товар.',
        risk: null,
      }),
    },
    {
      file: 'l3',
      brand: 'Лісова Кружка',
      source: 'meta',
      startedDaysAgo: 21,
      addedDaysAgo: 20,
      analysis: analysis({
        summary: 'Чотири кружки нових кольорів поруч.',
        advertiser: 'Лісова Кружка',
        headline: 'Нові кольори осені',
        offer: null,
        language: 'uk',
        tags: {
          hook: ['result', 'Одразу видно всю лінійку кольорів'],
          angle: ['novelty', '«Нові кольори»'],
          proof: ['none', 'Немає підтверджень'],
          structure: ['catalog', 'Ряд товарів'],
          delivery: ['studio', 'Рівне бежеве тло'],
          offer: ['none', 'Пропозиції немає'],
          cta: ['learn', '«Уже на сайті»'],
          tone: ['neutral', 'Перелік кольорів'],
        },
        whyItMayWork: 'Тим, хто вже має кружку, новий колір дає привід повернутися.',
        take: 'Ряд кольорів в одному кадрі.',
        risk: null,
      }),
    },
    {
      file: 'l4',
      brand: 'Лісова Кружка',
      source: 'meta',
      startedDaysAgo: 5,
      addedDaysAgo: 4,
      analysis: analysis({
        summary: 'Знижка пʼятнадцять відсотків на всі кружки до неділі.',
        advertiser: 'Лісова Кружка',
        headline: '−15 % на всі термокружки до неділі',
        offer: '−15 % до неділі',
        language: 'uk',
        tags: {
          hook: ['price', 'Найбільший напис −15 %'],
          angle: ['money', 'Знижка на всі кружки'],
          proof: ['none', 'Немає підтверджень'],
          structure: ['catalog', 'Знижка й товар'],
          delivery: ['graphic', 'Головну роль грає число'],
          offer: ['discount', '−15 %'],
          cta: ['limited', '«до неділі», кнопка «Вибрати свою»'],
          tone: ['neutral', 'Без тиску'],
        },
        whyItMayWork: 'Число читається за пів секунди, строк підштовхує не відкладати.',
        take: 'Одне велике число на темному тлі.',
        risk: null,
      }),
    },
    {
      file: 't1',
      brand: 'ТермоПік',
      source: 'meta',
      startedDaysAgo: 12,
      addedDaysAgo: 11,
      copy: 'Ціни впали! 549 ₴ замість 915 ₴ лише до неділі. Доставка завтра.',
      analysis: analysis({
        summary: 'Величезна знижка сорок відсотків зі строком до неділі.',
        advertiser: 'ТермоПік',
        headline: '−40 % на термокружки 500 мл',
        offer: '−40 %, 549 ₴ замість 915 ₴, лише до неділі',
        language: 'uk',
        tags: {
          hook: ['price', '−40 % на третину кадру'],
          angle: ['money', '549 ₴ замість 915 ₴'],
          proof: ['none', 'Немає підтверджень'],
          structure: ['catalog', 'Знижка, товар, ціна'],
          delivery: ['graphic', 'Плашки й великі літери'],
          offer: ['discount', '−40 %'],
          cta: ['limited', '«Лише до неділі»'],
          tone: ['fear_of_loss', 'Чорна плашка зі строком'],
        },
        whyItMayWork: 'Знижку видно ще до того, як людина зрозуміла, що це за товар.',
        take: 'Стара й нова ціна поруч, щоб вигоду не треба було рахувати.',
        risk: 'Строк має бути справжнім: постійне «до неділі» підриває довіру.',
      }),
    },
    {
      file: 't2',
      brand: 'ТермоПік',
      source: 'meta',
      startedDaysAgo: 71,
      addedDaysAgo: 34,
      starred: true,
      analysis: analysis({
        summary: 'Три причини купити кружку: не протікає, влазить у підстаканник, тримає тепло.',
        advertiser: 'ТермоПік',
        headline: '3 причини взяти ТермоПік',
        offer: null,
        language: 'uk',
        tags: {
          hook: ['number', '«3 причини»'],
          angle: ['simplicity', '«Влазить у підстаканник», «не протікає»'],
          proof: ['none', 'Причини без підтверджень'],
          structure: ['listicle', 'Три пронумеровані пункти'],
          delivery: ['graphic', 'Темне тло, великі цифри'],
          offer: ['none', 'Пропозиції немає'],
          cta: ['none', 'Прохання діяти немає'],
          tone: ['confident', 'Короткі ствердження'],
        },
        whyItMayWork: 'Кожен пункт відповідає на сумнів, через який відкладають покупку.',
        take: 'Три короткі пункти про побутові незручності замість характеристик.',
        risk: null,
      }),
    },
    {
      file: 't3',
      brand: 'ТермоПік',
      source: 'google',
      startedDaysAgo: 49,
      addedDaysAgo: 30,
      analysis: analysis({
        summary: 'Порівняння: звичайна кружка тримає тепло годину, ТермоПік дванадцять.',
        advertiser: 'ТермоПік',
        headline: '1 год проти 12 год',
        offer: null,
        language: 'uk',
        tags: {
          hook: ['number', '1 і 12 годин на пів кадру'],
          angle: ['comparison', 'Дві кружки поруч'],
          proof: ['test', 'Числа поруч, але без умов заміру'],
          structure: ['comparison', 'Кадр поділено навпіл'],
          delivery: ['graphic', 'Два кольори, великі числа'],
          offer: ['none', 'Пропозиції немає'],
          cta: ['none', 'Прохання діяти немає'],
          tone: ['confident', 'Пряме порівняння'],
        },
        whyItMayWork: 'Різницю видно без читання.',
        take: 'Поділити кадр навпіл і порівняти одне число.',
        risk: 'Без умов заміру порівняння легко оскаржити.',
      }),
    },
    {
      file: 't4',
      brand: 'ТермоПік',
      source: 'tiktok',
      startedDaysAgo: 6,
      addedDaysAgo: 5,
      analysis: analysis({
        summary: 'Питання про холодну каву й обіцянка тепла на весь робочий день.',
        advertiser: 'ТермоПік',
        headline: 'Досі пʼєш холодну каву?',
        offer: null,
        language: 'uk',
        tags: {
          hook: ['question', '«Досі пʼєш холодну каву?»'],
          angle: ['comfort', '«Гаряча о 8:00. Гаряча о 18:00»'],
          proof: ['none', 'Лише обіцянка'],
          structure: ['problem_solution', 'Холодна кава, потім кружка'],
          delivery: ['graphic', 'Великий текст на темному тлі'],
          offer: ['none', 'Пропозиції немає'],
          cta: ['buy', 'Кнопка «Замовити»'],
          tone: ['humor', 'Легкий докір'],
        },
        whyItMayWork: 'Знайома дрібна прикрість, на яку хочеться відповісти «так».',
        take: 'Почати з питання про побутову прикрість.',
        risk: null,
      }),
    },
    { file: 't5', brand: 'ТермоПік', source: 'meta', startedDaysAgo: 2, addedDaysAgo: 0 },
    {
      file: 'p1',
      brand: 'Північ',
      source: 'meta',
      startedDaysAgo: 83,
      addedDaysAgo: 35,
      starred: true,
      note: 'Тримається з початку осені. Наш відділ теж може зробити такий замір.',
      analysis: analysis({
        summary: 'Випробування на морозі: через вісім годин чай ще гарячий.',
        advertiser: 'Північ',
        headline: '−20°. 8 годин на морозі. Чай усередині ще 61 °C',
        offer: null,
        products: ['термос 750 мл'],
        language: 'uk',
        tags: {
          hook: ['number', '−20° на пів кадру'],
          angle: ['reliability', 'Тепло після восьми годин морозу'],
          proof: ['test', '«Випробували на горищі майстерні в січні»'],
          structure: ['demonstration', 'Один замір і його результат'],
          delivery: ['graphic', 'Число, сніг і термос'],
          offer: ['none', 'Пропозиції немає'],
          cta: ['none', 'Прохання діяти немає'],
          tone: ['confident', 'Факт без прикрас'],
        },
        whyItMayWork: 'Конкретні умови заміру роблять обіцянку правдоподібною.',
        take: 'Один чесний замір з умовами: де, скільки годин, яка температура.',
        risk: 'Потрібен справжній протокол заміру.',
      }),
    },
    {
      file: 'p2',
      brand: 'Північ',
      source: 'google',
      startedDaysAgo: 58,
      addedDaysAgo: 33,
      analysis: analysis({
        summary: 'Гарантія пʼять років, навіть якщо термос помʼявся.',
        advertiser: 'Північ',
        headline: '5 років гарантії. Вмʼятини не рахуються',
        offer: 'Гарантія 5 років, заміна без чека',
        products: ['термос'],
        language: 'uk',
        tags: {
          hook: ['number', 'Велика цифра 5'],
          angle: ['reliability', '«Років гарантії»'],
          proof: ['guarantee', '«Замінимо без чека»'],
          structure: ['catalog', 'Товар і одна обіцянка'],
          delivery: ['studio', 'Термос на темному тлі'],
          offer: ['none', 'Знижки чи подарунка немає'],
          cta: ['none', 'Прохання діяти немає'],
          tone: ['confident', 'Коротко й твердо'],
        },
        whyItMayWork: 'Знімає страх, що дорога річ швидко зламається.',
        take: 'Винести гарантію в головний напис.',
        risk: 'Умови гарантії мають бути на сайті.',
      }),
    },
    { file: 'p3', brand: '', source: 'other', addedDaysAgo: 0 },
    {
      file: 'p4',
      brand: 'Північ',
      source: 'meta',
      startedDaysAgo: 33,
      addedDaysAgo: 26,
      analysis: analysis({
        summary: 'Графік охолодження: термос проти звичайної кружки за добу.',
        advertiser: 'Північ',
        headline: 'Залили 95°. Міряли щогодини.',
        offer: null,
        products: ['термос'],
        language: 'uk',
        tags: {
          hook: ['demo', 'Одразу показує хід випробування'],
          angle: ['reliability', '53° через добу'],
          proof: ['test', 'Графік температури за 24 години'],
          structure: ['demonstration', 'Уся реклама це один замір'],
          delivery: ['graphic', 'Графік і підписи'],
          offer: ['none', 'Пропозиції немає'],
          cta: ['learn', '«Гортай, щоб побачити таблицю замірів»'],
          tone: ['neutral', 'Мова звіту'],
        },
        whyItMayWork: 'Графік виглядає як доказ, а не як реклама.',
        take: 'Показати власний замір графіком.',
        risk: 'Графік мусить спиратися на справжні числа.',
      }),
    },
    {
      file: 'p5',
      brand: 'Північ',
      source: 'meta',
      startedDaysAgo: 47,
      addedDaysAgo: 28,
      analysis: analysis({
        summary: 'Відгук покупця: термос пережив три зими й падіння.',
        advertiser: 'Північ',
        headline: '«Пережив три зими, два падіння з даху авто й мого сина»',
        offer: null,
        products: ['термос'],
        language: 'uk',
        tags: {
          hook: ['social', 'Пʼять зірок і цитата'],
          angle: ['reliability', '«Пережив три зими»'],
          proof: ['review', '«Відгук покупця з Луцька»'],
          structure: ['story', 'Коротка історія користування'],
          delivery: ['studio', 'Термос на блакитному тлі'],
          offer: ['none', 'Пропозиції немає'],
          cta: ['none', 'Прохання діяти немає'],
          tone: ['humor', '«…й мого сина»'],
        },
        whyItMayWork: 'Подробиці звучать як слова живої людини.',
        take: 'Брати відгуки з подробицями, а не «усе сподобалось».',
        risk: 'Потрібна згода автора відгуку.',
      }),
    },
    {
      file: 'k1',
      brand: 'Ковток',
      source: 'meta',
      startedDaysAgo: 44,
      addedDaysAgo: 25,
      starred: true,
      copy: 'Вони ще не знають, що ти їм подаруєш. А ми знаємо. Пакуємо в коробку безкоштовно.',
      analysis: analysis({
        summary: 'Листування про подарунок татові, який захотіла й мама.',
        advertiser: 'Ковток',
        headline: 'Подарувала татові на день народження. Тепер мама просить таку саму',
        offer: 'Подарункова коробка безкоштовно',
        language: 'uk',
        tags: {
          hook: ['social', 'Повідомлення покупчині'],
          angle: ['occasion', '«Татові на день народження»'],
          proof: ['review', 'Слова покупчині в бульбашці чату'],
          structure: ['story', 'Коротке листування'],
          delivery: ['ugc', 'Вигляд звичайного чату'],
          offer: ['gift', '«Пакуємо в коробку безкоштовно»'],
          cta: ['message', '«Рожеву чи мʼятну?»'],
          tone: ['humor', 'Емодзі й сімейна сцена'],
        },
        whyItMayWork: 'Чат читають за звичкою, а сцена знайома кожному.',
        take: 'Відгук у вигляді листування.',
        risk: 'Справжні слова покупця лише за його згодою.',
      }),
    },
    {
      file: 'k2',
      brand: 'Ковток',
      source: 'meta',
      startedDaysAgo: 29,
      addedDaysAgo: 24,
      analysis: analysis({
        summary: 'Кружка як подарунок, яким справді користуватимуться.',
        advertiser: 'Ковток',
        headline: 'Подарунок, який не сховають у шафу',
        offer: 'Пакування безкоштовно',
        language: 'uk',
        tags: {
          hook: ['pain', 'Страх подарувати непотрібне'],
          angle: ['occasion', 'Велика подарункова коробка'],
          proof: ['none', 'Лише обіцянка'],
          structure: ['catalog', 'Товар і коробка'],
          delivery: ['graphic', 'Рожеве тло, великий напис'],
          offer: ['gift', '«Пакуємо безкоштовно»'],
          cta: ['none', 'Прохання діяти немає'],
          tone: ['humor', 'Жарт про шафу'],
        },
        whyItMayWork: 'Говорить про сумнів дарувальника, а не про кружку.',
        take: 'Назвати страх дарувальника й одразу зняти його.',
        risk: null,
      }),
    },
    {
      file: 'k3',
      brand: 'Ковток',
      source: 'tiktok',
      startedDaysAgo: 52,
      addedDaysAgo: 22,
      analysis: analysis({
        summary: 'Порада, як перевірити кришку, перш ніж купувати кружку.',
        advertiser: 'Ковток',
        headline: 'Не купуй кружку, поки не перевіриш кришку',
        offer: null,
        language: 'uk',
        tags: {
          hook: ['warning', '«Не купуй кружку, поки…»'],
          angle: ['reliability', 'Кришка, яка не протікає'],
          proof: ['in_action', 'Перевірка, яку можна повторити'],
          structure: ['tutorial', 'Три кроки перевірки'],
          delivery: ['graphic', 'Пронумеровані плашки'],
          offer: ['none', 'Пропозиції немає'],
          cta: ['none', 'Прохання діяти немає'],
          tone: ['care', 'Порада, а не продаж'],
        },
        whyItMayWork: 'Користь відчувається навіть без покупки, тому рекламу зберігають.',
        take: 'Навчити перевіряти товар так, щоб наш пройшов перевірку.',
        risk: null,
      }),
    },
    { file: 'k4', brand: 'Ковток', source: 'meta', startedDaysAgo: 3, addedDaysAgo: 0 },
  ] satisfies DemoAd[] as DemoAd[],

  /** Одна наша реклама працює, але втомлюється, одну варто зупинити, одна не окупилась. */
  account: {
    id: '100000000000001',
    name: 'Лісова Кружка',
    currency: 'UAH',
    targetCost: 250,
    results: [
      {
        file: 'l3',
        name: 'Нові кольори, стрічка',
        campaign: 'Осінь',
        objective: 'OUTCOME_SALES',
        status: 'ACTIVE',
        perDay: 320,
        cost: 180,
        clickShare: [0.026, 0.008],
        tag: 'novi_kolory',
      },
      {
        file: 'l4',
        name: 'Знижка до неділі',
        campaign: 'Знижки',
        objective: 'OUTCOME_SALES',
        status: 'ACTIVE',
        perDay: 340,
        cost: 1100,
        clickShare: [0.011, 0.01],
        tag: 'znyzhka_do_nedili',
      },
      {
        file: 'l2',
        name: 'Тепло в лісі',
        campaign: 'Знайомство з брендом',
        objective: 'LINK_CLICKS',
        status: 'CAMPAIGN_PAUSED',
        perDay: 120,
        cost: 900,
        clickShare: [0.031, 0.027],
        tag: 'teplo_v_lisi',
      },
    ] satisfies DemoResult[] as DemoResult[],
  },

  /** Замовлення, які привела не ця реклама: блогерка й мітка з помилкою. */
  otherOrders: [
    {
      daysAgo: 4,
      source: 'instagram',
      medium: 'bloger',
      campaign: 'pohid_z_kruzhkoyu',
      content: '',
      orders: 4,
      cancelled: 1,
    },
    {
      daysAgo: 2,
      source: 'facebook',
      medium: '',
      campaign: 'novi_koliory',
      content: '',
      orders: 1,
      cancelled: 0,
    },
  ],

  /** Ідея, за якою зроблено перше з цих оголошень. */
  trial: {
    ad: 'Нові кольори, стрічка',
    /** Реклама, на яку спирається ідея. */
    sources: ['l1'],
    idea: {
      title: 'Нові кольори в один ряд',
      product: 'Термокружка «Бір», 450 мл',
      hookText: 'Нові кольори осені',
      scene: 'Чотири кружки поруч на рівному бежевому тлі. Нічого, крім них і заголовка.',
      offer: '',
      cta: 'Уже на сайті',
      why: 'Попереднє оголошення показувало одну кружку. Ряд кольорів дає привід повернутися й тим, хто кружку вже має.',
    } satisfies IdeaInput,
    terms: {
      question: 'Чи купують за самими кольорами, без знижки й обіцянок.',
      target: 250,
      budget: 5000,
    },
  },

  /** Товари вигадані, а картинки в demo/studio намалювали ті самі моделі, що й у студії. */
  studio: {
    mug: {
      name: 'Термокружка «Бір»',
      phrase: 'green travel tumbler',
      idea: 'Замір на балконі',
      text: {
        look: 'calm',
        brand: 'Лісова Кружка',
        headline: 'Кава, що не поспішає',
        price: '890 ₴',
        button: 'Обрати колір',
      } satisfies AdText,
      clipText: {
        look: 'bold',
        brand: 'Лісова Кружка',
        headline: 'Залили о 8:00. Перевірили о 18:00.',
        price: '890 ₴',
        button: 'Подивитися замір',
      } satisfies AdText,
    },
    bottle: {
      name: 'Скляна пляшка',
      phrase: 'clear glass water bottle with a bamboo lid',
      rejected: { verdict: 'rejected' as const, reason: 'place' as RejectReason },
    },
  },

  ideas: [
    {
      title: 'Замір на балконі',
      product: 'Термокружка «Бір», 450 мл',
      hookText: 'Залили о 8:00. Перевірили о 18:00.',
      scene:
        'Один кадр: кружка на засніженому поруччі, поруч кухонний термометр. Другий кадр: той самий термометр у чаї через десять годин. Число велике, умови дрібно внизу.',
      offer: '',
      cta: 'Подивитися замір',
      why: 'Конкурент із випробуванням на морозі тримає рекламу понад два місяці, а в нас доказів немає зовсім. Уточнити: справжню температуру після десяти годин.',
      status: 'making',
      author: 'claude',
      sources: ['p1', 'p4', 't3'],
    },
    {
      title: 'Листування про подарунок',
      product: 'Термокружка «Глина», 450 мл',
      hookText: 'Мамо, а де твоя кружка? Тато забрав.',
      scene:
        'Екран звичайного чату на бежевому тлі. Три короткі повідомлення, унизу кружка. Без логотипа у верхній частині, щоб читалося як листування.',
      offer: '',
      cta: 'Вибрати колір',
      why: 'Відгук як листування є в конкурента вже шостий тиждень. У нас ще не було ні відгуків, ні подарункового кута. Уточнити: справжній відгук і згоду автора.',
      status: 'new',
      author: 'claude',
      sources: ['k1', 'p5'],
    },
  ] satisfies (IdeaInput & {
    status: IdeaStatus;
    author: 'person' | 'claude';
    sources: string[];
  })[],
};

/** Картка демо на дошці: номер залежить від того, що ще туди додали, а підсумок у кожної свій. */
export const cardOf = <T extends { summary: string | null }>(board: T[], file: string) => {
  const { analysis } = DEMO.ads.find((ad) => ad.file === file) ?? {};
  return board.find(({ summary }) => summary !== null && summary === analysis?.summary);
};
