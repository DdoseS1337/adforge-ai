/**
 * Словник ознак реклами. Описує повідомлення, а не емоції людей у кадрі.
 * Визначення бачать і люди в підказках, і Claude під час розбору: мітка без визначення
 * означала б для них різне.
 */

type Entry = readonly [label: string, definition: string];

function dimension<const V extends Record<string, Entry>>(
  label: string,
  question: string,
  values: V,
) {
  return { label, question, values };
}

export const TAXONOMY = {
  hook: dimension('Хук', 'Чим чіпляє першим: перший погляд на картинку або перші 3 секунди відео', {
    question: ['Питання', 'Ставить питання глядачеві'],
    pain: ['Біль', 'Починає з проблеми або незручності'],
    result: ['Результат наперед', 'Одразу показує, що людина отримає в кінці'],
    demo: ['Демонстрація', 'Одразу показує товар у дії'],
    number: ['Число або факт', 'Починає з цифри, факту чи характеристики'],
    warning: ['Застереження або міф', '«Не купуйте, поки…», спростування поширеної думки'],
    callout: ['Звернення до аудиторії', 'Прямо називає, для кого це'],
    social: ['Соціальний доказ', 'Відгук, оцінка, кількість покупців'],
    price: ['Ціна або офер', 'Починає з ціни, знижки чи акції'],
    surprise: ['Візуальна несподіванка', 'Незвичний кадр, контраст або трюк'],
    story: ['Сцена з історії', 'Починає з ситуації чи персонажа'],
    none: ['Без хука', 'Просто товар, логотип або назва'],
  }),
  angle: dimension('Кут', 'Яку головну вигоду обіцяє', {
    money: ['Гроші', 'Дешевше, вигідніше, економія'],
    time: ['Час', 'Швидше, без очікування'],
    reliability: ['Надійність', 'Служить довго, не ламається, не підводить'],
    safety: ['Безпека', 'Захищає людину або речі'],
    simplicity: ['Простота', 'Легко користуватися чи почати'],
    comfort: ['Комфорт', 'Зручно, тепло, легко носити'],
    belonging: ['Належність до групи', '«Для своїх», спільнота, статус'],
    novelty: ['Новизна', 'Новинка, новий спосіб, оновлена версія'],
    comparison: ['Порівняння', 'Краще за інший товар або звичний спосіб'],
    occasion: ['Нагода чи подарунок', 'Свято, сезон, подарунок комусь'],
    scarcity: ['Дефіцит', 'Обмежена кількість або час'],
  }),
  proof: dimension('Доказ', 'Чим підтверджує обіцянку', {
    in_action: ['Показ у дії', 'Видно, як товар виконує обіцяне'],
    review: ['Відгук', 'Слова покупця, оцінка, зірки'],
    test: ['Вимір або тест', 'Цифра з перевірки, випробування, порівняльний тест'],
    expert: ['Експерт', 'Фахівець або відома людина'],
    certificate: ['Сертифікат', 'Стандарт, клас захисту, нагорода'],
    guarantee: ['Гарантія', 'Гарантійний строк, обмін або повернення'],
    before_after: ['До і після', 'Стан до використання та після'],
    none: ['Без доказу', 'Лише обіцянка або опис'],
  }),
  structure: dimension('Структура', 'Як побудовано розповідь', {
    problem_solution: ['Проблема → рішення', 'Спершу незручність, потім товар'],
    demonstration: ['Демонстрація', 'Уся реклама показує роботу товару'],
    listicle: ['Перелік', 'Кілька причин, пунктів або характеристик'],
    story: ['Історія', 'Є персонаж або послідовність подій'],
    comparison: ['Порівняння', 'Два варіанти поруч'],
    tutorial: ['Інструкція', 'Вчить робити щось крок за кроком'],
    unboxing: ['Розпакування', 'Показ покупки з коробки'],
    catalog: ['Каталог', 'Товар, назва, ціна без розповіді'],
  }),
  delivery: dimension('Подача', 'Як це знято або намальовано', {
    ugc: ['У стилі користувача', 'Ніби знято звичайною людиною на телефон'],
    lifestyle: ['Товар у житті', 'Професійний кадр у справжньому середовищі'],
    studio: ['Студія', 'Товар на чистому тлі'],
    graphic: ['Графіка з текстом', 'Головну роль грають текст, плашки, ілюстрація'],
    motion: ['Анімація', 'Рухома графіка'],
    slides: ['Слайди', 'Кілька кадрів, що змінюють один одного, або карусель'],
    screen: ['Екран застосунку', 'Запис або знімок екрана'],
    avatar: ['Ведучий', 'Людина чи аватар говорить у камеру'],
    mixed: ['Змішана', 'Кілька видів подачі порівну'],
  }),
  offer: dimension('Офер', 'Що пропонує, крім самого товару', {
    discount: ['Знижка', 'Менша ціна, відсоток або сума'],
    shipping: ['Доставка', 'Безкоштовна або швидка доставка'],
    gift: ['Подарунок', 'Щось додатково до покупки'],
    bundle: ['Комплект', 'Кілька товарів за однією ціною'],
    installments: ['Розстрочка', 'Оплата частинами'],
    trial: ['Пробний період', 'Спробувати, приміряти, повернути'],
    none: ['Без оферу', 'Немає окремої пропозиції'],
  }),
  cta: dimension('Заклик', 'Що просить зробити', {
    buy: ['Купити', 'Замовити, купити, до кошика'],
    learn: ['Дізнатися більше', 'Перейти, подивитися каталог'],
    consult: ['Консультація', 'Залишити заявку, передзвонимо'],
    message: ['Написати', 'Повідомлення в месенджері чи Direct'],
    install: ['Встановити', 'Завантажити застосунок'],
    limited: ['Обмежений час', '«Встигни до…»'],
    none: ['Без заклику', 'Немає прохання діяти'],
  }),
  tone: dimension('Тон', 'Яким голосом говорить повідомлення', {
    confident: ['Впевненість', 'Стверджує прямо, без вагань'],
    proud: ['Гордість', 'Пишається походженням, командою, спільнотою'],
    fear_of_loss: ['Страх втратити', 'Нагадує, що можна не встигнути або пошкодувати'],
    humor: ['Гумор', 'Жарт, іронія'],
    care: ['Турбота', 'Дбає про людину чи близьких'],
    wonder: ['Подив', 'Дивує фактом або видовищем'],
    neutral: ['Нейтрально', 'Опис без емоційного забарвлення'],
  }),
} as const;

export type Dimension = keyof typeof TAXONOMY;
export type Tags = Partial<Record<Dimension, string | null>>;

export const DIMENSIONS = Object.keys(TAXONOMY) as Dimension[];

/** Ознаки, за якими найчастіше порівнюють бренди. */
export const COMPARED_DIMENSIONS = ['angle', 'hook', 'proof', 'offer', 'delivery'] as const;

function entries(dimensionKey: Dimension): Record<string, Entry> {
  return TAXONOMY[dimensionKey].values;
}

export function valueKeys(dimensionKey: Dimension): [string, ...string[]] {
  return Object.keys(entries(dimensionKey)) as [string, ...string[]];
}

export function isDimension(key: string): key is Dimension {
  return Object.hasOwn(TAXONOMY, key);
}

export function isValue(dimensionKey: Dimension, value: string): boolean {
  return Object.hasOwn(entries(dimensionKey), value);
}

export function valueLabel(dimensionKey: Dimension, value: string): string {
  return entries(dimensionKey)[value]?.[0] ?? value;
}

export function valueDefinition(dimensionKey: Dimension, value: string): string {
  return entries(dimensionKey)[value]?.[1] ?? '';
}

/** Визначення для моделі: вона бачить їх там, де вибирає значення. */
export function describeDimension(dimensionKey: Dimension): string {
  const { label, question } = TAXONOMY[dimensionKey];
  const values = Object.entries(entries(dimensionKey)).map(
    ([value, [, definition]]) => `${value}: ${definition}`,
  );
  return `${label}. ${question}. ${values.join('; ')}. null, якщо цього не видно`;
}

export function valueOptions(dimensionKey: Dimension) {
  return Object.entries(entries(dimensionKey)).map(([value, [label, definition]]) => ({
    value,
    label,
    definition,
  }));
}
