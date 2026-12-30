import type { Script } from '@/domain/script';
import type { Scene } from '@/domain/studio';
import { listAds } from '@/server/ads';
import { addProductPhoto, readBrief, saveScript } from '@/server/scripts';
import { listProducts, updateProduct } from '@/server/studio';
import { cardOf, DEMO } from './demo';
import { studioFile } from './studio';

/** Три сценарії для вигаданої кружки: з готових фото, з кадрами ComfyUI і для зйомки телефоном. */

const COMFORT = 'Подвійна сталева стінка: рука не відчуває, що всередині кипʼяток.';
const LID = 'Кришка з носиком відкривається одним пальцем і закривається на клямку.';
const HANDLE = 'Зверху складна ручка, щоб повісити на гачок або рюкзак.';
const CAR = 'Вміщується в підстаканник авто.';
const COLOURS = 'Чотири кольори. Доставка по Україні.';
const ABOUT = ['Термокружка на 450 мл, матовий корпус.', COMFORT, LID, HANDLE, CAR, COLOURS].join(
  '\n',
);

/** Фото, на яке обертається товар у передостанньому кадрі. */
const OUTSIDE = { label: 'У лісі', file: 'mug-4x5.webp' };

type Shot = Script['shots'][number];
type DemoScript = Omit<Script, 'evidence'> & {
  /** Реклама демо за імʼям файла: номер вона отримує аж на дошці. */
  evidence: { file: string; takes: string }[];
};

const priceShot = (seconds: number, voice: string): Shot => ({
  part: 'price',
  seconds,
  see: 'Кружка вгорі кадру, під нею з ударом стає ціна.',
  camera: 'Стоїть',
  text: ['890 ₴', 'Обери колір'],
  textAt: 0,
  voice,
  sound: 'Удар і коротка тиша',
  facts: ['890 ₴', 'Чотири кольори'],
  make: { way: 'code', motion: 'price', photos: ['Товар'] },
});

const outsideShot = (seconds: number): Shot => ({
  part: 'why',
  seconds,
  see: 'Кружка обертається й опиняється на пеньку в ранковому лісі.',
  camera: 'Стоїть, картинка обертається',
  text: ['450 мл', 'і в дорогу'],
  textAt: 1,
  voice: 'Налий, закрий і рушай.',
  sound: 'Свист, удар, спів птахів',
  facts: ['Термокружка на 450 мл'],
  make: { way: 'code', motion: 'swap', photos: ['Товар', OUTSIDE.label] },
});

/** Світло в усіх місцях одне: тоді вони виглядають як один ролик. */
const LIGHT = 'soft grey daylight';
const weather = (seconds: number, scene: Omit<Scene, 'light'>, shot: Partial<Shot>): Shot => ({
  part: 'action',
  seconds,
  see: scene.title,
  camera: 'Стоїть',
  text: [],
  textAt: 0,
  voice: '',
  sound: 'Шум негоди, на зміні кадру удар',
  facts: [],
  ...shot,
  make: { way: 'comfy', scene: { ...scene, light: LIGHT }, photos: [] },
});

const SCRIPTS: DemoScript[] = [
  {
    title: 'Що за тінь?',
    hook: 'question',
    angle: 'comfort',
    idea: 'Спершу видно лише контур, а потім кожна деталь показує, чим кружка зручна.',
    why: 'Загадка дає причину не гортати далі, а сам товар видно вже на другій секунді. Наприкінці кличемо обрати колір: наша реклама з кольорами вже окупається.',
    test: 'Чи тримає загадка глядача довше, ніж картинка з чотирма кружками.',
    evidence: [
      { file: 'l3', takes: 'Вибір кольору в кінці: ця реклама вже продає' },
      { file: 't2', takes: 'Коротка причина на кожен кадр' },
    ],
    theme: 'arcade',
    look: {
      place: 'Темний екран гри',
      light: 'Неон і спалах на кожному ударі',
      sound: 'Швидкий електронний ритм',
    },
    shots: [
      {
        part: 'hook',
        seconds: 3,
        see: 'Світиться лише контур, час збігає, спалах, і зʼявляється кружка.',
        camera: 'Стоїть, контур дрижить',
        text: ['Що за тінь?'],
        textAt: 0,
        voice: 'Вгадай, доки біжить час.',
        sound: 'Цокання, тоді удар',
        facts: [],
        make: { way: 'code', motion: 'guess', photos: ['Товар'] },
      },
      {
        part: 'action',
        seconds: 3,
        see: 'Камера стрибає до кришки, потім до дна й відʼїжджає.',
        camera: 'Різкі наїзди',
        text: ['Кришка на клямку'],
        textAt: 0,
        voice: 'Кришка закривається на клямку.',
        sound: 'Клацання на кожному наїзді',
        facts: [LID],
        make: { way: 'code', motion: 'zoom', photos: ['Товар'] },
      },
      {
        part: 'action',
        seconds: 3.5,
        see: 'Кружка падає згори й твердо стає на підлогу.',
        camera: 'Здригається від удару',
        text: ['Подвійна сталь'],
        textAt: 0,
        voice: 'Усередині кипʼяток, а рука цього не відчуває.',
        sound: 'Глухий металевий удар',
        facts: [COMFORT],
        make: { way: 'code', motion: 'drop', photos: ['Товар'] },
      },
      outsideShot(3.5),
      priceShot(3, 'Є чотири кольори. Який твій?'),
    ],
    ad: {
      title: 'Вгадаєш за тінню?',
      text: 'Подвійна сталь, кришка на клямку, ручка для гачка. 450 мл, чотири кольори, 890 ₴.',
    },
    questions: ['Скільки годин тримає тепло? Без виміру про це мовчимо.'],
  },
  {
    title: 'Чай і негода',
    hook: 'surprise',
    angle: 'reliability',
    idea: 'Навколо дощ, вітер і сніг, а кружка стоїть собі спокійно.',
    why: 'Конкурент тримає рекламу з морозом уже понад два місяці. Беремо негоду навколо товару, а про градуси мовчимо, бо виміру в нас немає.',
    test: 'Чи продасть негода краще за спокійний ліс, який збирав самі кліки.',
    evidence: [
      { file: 'p1', takes: 'Негода навколо товару замість слів про якість' },
      { file: 'l2', takes: 'Урок: гарний ліс без ціни й деталей приніс кліки, а не покупки' },
    ],
    theme: 'field',
    look: { place: 'Табір, озеро й гірський ліс', light: 'Похмурий день', sound: 'Барабани' },
    shots: [
      weather(
        3,
        {
          title: 'Злива в таборі',
          place: 'a campsite in heavy rain, a blurred canvas tent and low dark clouds behind',
          surface: 'a flat wet grey stone',
          above: 'low dark rain clouds',
          below: 'the front side of the wet grey stone and puddles in short grass',
          motion:
            'Heavy rain falls and splashes on the stone. The tent and the grass shake in the wind.',
        },
        {
          part: 'hook',
          see: 'Злива бʼє по каменю й намету, а кружка стоїть посеред кадру.',
          text: ['Злива почалася,', 'а чай уже є'],
          voice: 'Намет тремтить, а кружка ні.',
        },
      ),
      weather(
        3,
        {
          title: 'Вітер на озері',
          place: 'a lakeside in strong wind, choppy water, bending reeds in the distance',
          surface: 'the weathered wooden planks of a small pier',
          above: 'fast grey clouds over the lake',
          below: 'the weathered wooden planks of the pier, running towards the camera',
          motion: 'Waves hit the pier and throw small splashes. The reeds bend in the wind.',
        },
        {
          see: 'Хвилі бʼють у причал, бризки летять повз кружку.',
          text: ['Кришка на клямку'],
          voice: 'Кришка закривається на клямку.',
          facts: [LID],
        },
      ),
      weather(
        3.5,
        {
          title: 'Сніг у горах',
          place: 'a mountain forest clearing in thick falling snow, blurred spruce trees behind',
          surface: 'a flat dark tree stump',
          above: 'tall spruce trees and a pale snowy sky',
          below: 'the rest of the dark tree stump and white ground before it',
          motion: 'Large snowflakes fall and drift past. Spruce branches sway slowly.',
        },
        {
          see: 'Густий сніг падає на пеньок, а кружка стоїть.',
          text: ['Подвійна сталь'],
          voice: 'Усередині кипʼяток, а рука цього не відчуває.',
          facts: [COMFORT],
        },
      ),
      outsideShot(3.5),
      priceShot(3.5, 'Є чотири кольори. Обирай свій.'),
    ],
    ad: {
      title: 'Негода є, чай є',
      text: 'Подвійна сталева стінка й кришка на клямку. 450 мл, чотири кольори, 890 ₴.',
    },
    questions: ['Чи не протікає кришка, якщо покласти кружку на бік?'],
  },
  {
    title: 'Руки зайняті',
    hook: 'pain',
    angle: 'simplicity',
    idea: 'Обидві руки зайняті, а кружка відкривається одним пальцем.',
    why: 'Конкурент перелічує три причини купити кружку. Ми беремо одну незручність і показуємо її руками.',
    test: 'Чи продає живий показ краще, ніж кадри з самих фото.',
    evidence: [
      { file: 't2', takes: 'Підстаканник авто як зрозуміла причина купити' },
      { file: 'l3', takes: 'Вибір кольору в кінці: ця реклама вже продає' },
    ],
    theme: 'clean',
    look: {
      place: 'Підʼїзд і авто',
      light: 'Денне світло з вікна',
      sound: 'Легкий ритм, клацання',
    },
    shots: [
      {
        part: 'hook',
        seconds: 3,
        see: 'Людина йде з пакетом і парасолею, кружка в тій самій руці.',
        camera: 'Іде назустріч',
        text: ['Руки зайняті?'],
        textAt: 0,
        voice: 'Пакет, парасоля, ще й кава.',
        sound: 'Кроки, шурхіт пакета',
        facts: [],
        make: {
          way: 'phone',
          tip: 'Денне світло збоку, телефон на рівні грудей. Іди повільно просто на камеру.',
          prompt:
            'Vertical phone video: a person walks towards the camera with a paper bag and an umbrella, holding a green travel tumbler in the same hand, soft daylight from a window.',
        },
      },
      {
        part: 'action',
        seconds: 3,
        see: 'Великий палець відкидає кришку, видно носик.',
        camera: 'Крупно, стоїть',
        text: ['Одним пальцем'],
        textAt: 0,
        voice: 'Відкриваєш одним пальцем.',
        sound: 'Клацання кришки',
        facts: [LID],
        make: {
          way: 'phone',
          tip: 'Кружка на рівні очей, світло з вікна. Рука нерухома, рухається лише палець.',
          prompt:
            'Vertical close-up phone video: a thumb flips open the lid of a green travel tumbler, the hand stays still, bright window light, blurred hallway behind.',
        },
      },
      {
        part: 'action',
        seconds: 3.5,
        see: 'Рука ставить кружку в підстаканник авто.',
        camera: 'Згори, стоїть',
        text: ['У підстаканник'],
        textAt: 0,
        voice: 'Стає в підстаканник авто.',
        sound: 'Глухий стук',
        facts: [CAR],
        make: {
          way: 'phone',
          tip: 'Авто стоїть. Телефон над підстаканником, рука заходить у кадр збоку.',
          prompt:
            'Vertical top-down phone video in a parked car: a hand puts a green travel tumbler into the cup holder, daylight through the side window.',
        },
      },
      {
        part: 'why',
        seconds: 3.5,
        see: 'Рука піднімає складну ручку й чіпляє кружку на гачок біля дверей.',
        camera: 'Повільно наближається',
        text: ['Або на гачок'],
        textAt: 0,
        voice: 'Або вішаєш її на гачок.',
        sound: 'Дзвін металу',
        facts: [HANDLE],
        make: {
          way: 'phone',
          tip: 'Гачок на світлій стіні, вікно збоку. Повісь кружку й прибери руку з кадру.',
          prompt:
            'Vertical phone video: a hand hangs a green travel tumbler by its folding handle on a wall hook, light wall, soft daylight, the tumbler swings a little.',
        },
      },
      priceShot(3, 'Є чотири кольори. Який твій?'),
    ],
    ad: {
      title: 'Відкривається одним пальцем',
      text: 'Кришка на клямку, складна ручка, місце в підстаканнику. 450 мл, чотири кольори, 890 ₴.',
    },
    questions: ['Чи можна мити кружку в посудомийці?'],
  },
];

/** Додає в демо ціну, опис і сценарії кружки. Повертає false, якщо їх немає куди класти або вони є. */
export async function addScripts(workspaceId: string): Promise<boolean> {
  const { name, text } = DEMO.studio.mug;
  const product = (await listProducts(workspaceId)).find((item) => item.name === name);
  if (!product) return false;
  const { photos, scripts } = await readBrief(workspaceId, product.id);
  if (scripts.length > 0) return false;

  await updateProduct(workspaceId, product.id, { price: text.price, about: ABOUT });
  if (!photos.some(({ label }) => label === OUTSIDE.label)) {
    await addProductPhoto(workspaceId, product.id, {
      label: OUTSIDE.label,
      photo: await studioFile(OUTSIDE.file),
    });
  }
  const board = await listAds(workspaceId);
  const written = SCRIPTS.map(({ evidence, ...script }) => ({
    ...script,
    evidence: evidence.flatMap(({ file, takes }) => {
      const card = cardOf(board, file);
      return card ? [{ ad: card.no, takes }] : [];
    }),
  }));
  // Останній збережений стоїть на сторінці першим.
  for (const [beside, script] of written.toReversed().entries()) {
    const problems = await saveScript(workspaceId, product.id, script, {
      author: 'claude',
      beside,
    });
    if (problems.length > 0) {
      throw new Error(`Сценарій демо «${script.title}» не зберігся: ${problems.join('; ')}`);
    }
  }
  return true;
}
