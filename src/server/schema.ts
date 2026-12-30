import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
  vector,
} from 'drizzle-orm/pg-core';
import type { Analysis, IdeaStatus } from '@/domain/analysis';
import type { Source } from '@/domain/links';
import type { RulesKey } from '@/domain/rules';
import type { Script, ScriptReason } from '@/domain/script';
import type { Socials } from '@/domain/socials';
import type { Format, Recipe, RejectReason, Scene, ShotKind, ShotStatus } from '@/domain/studio';
import type { Dimension } from '@/domain/taxonomy';
import type { Facts, Outcome } from '@/domain/trial';

/**
 * Кожен рядок належить одному простору. Дочірні таблиці посилаються на батьківські парою
 * (workspace_id, id), тож звʼязати дані двох просторів не дасть сама база.
 * Політики доступу й права ролі застосунку живуть у migrations/0001_row_security.sql.
 */

/** Сторона зменшеної сірої копії, за якою порівнюємо картинки. */
export const PREVIEW_SIDE = 16;

const id = () => uuid('id').primaryKey().defaultRandom();
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
const money = (name: string) => numeric(name, { precision: 14, scale: 2, mode: 'number' });
const workspaceId = () =>
  uuid('workspace_id')
    .notNull()
    .references(() => workspaces.id, { onDelete: 'cascade' });

export const workspaces = pgTable('workspaces', {
  id: id(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  /** Країна, за якою відкриваємо бібліотеки реклами. */
  country: text('country').notNull().default('UA'),
  isDemo: boolean('is_demo').notNull().default(false),
  adCounter: integer('ad_counter').notNull().default(0),
  ideaCounter: integer('idea_counter').notNull().default(0),
  /** Скільки студія може витратити за місяць. null: ліміту немає. */
  studioLimitUsd: money('studio_limit_usd').default(10),
  /** Росте з кожною зміною даних: за ним відкриті сторінки бачать, що час оновитися. */
  revision: integer('revision').notNull().default(0),
  createdAt: createdAt(),
});

export const brands = pgTable(
  'brands',
  {
    id: id(),
    workspaceId: workspaceId(),
    kind: text('kind', { enum: ['own', 'competitor'] }).notNull(),
    name: text('name').notNull(),
    domain: text('domain'),
    description: text('description'),
    socials: jsonb('socials').$type<Socials>().notNull().default({}),
    metaPageId: text('meta_page_id'),
    iconSha256: text('icon_sha256'),
    /** Коли бібліотеку реклами бренду востаннє переглядали: людина або «Знайти нове». */
    reviewedAt: date('reviewed_at'),
    /** Номери реклам, картки яких людина видалила: «Знайти нове» їх не повертає. */
    hiddenAds: text('hidden_ads').array().notNull().default([]),
    createdAt: createdAt(),
  },
  (t) => [
    unique('brands_workspace_id_id').on(t.workspaceId, t.id),
    unique('brands_workspace_id_domain').on(t.workspaceId, t.domain),
    check('brands_kind', sql`${t.kind} in ('own', 'competitor')`),
  ],
);

export const ads = pgTable(
  'ads',
  {
    id: id(),
    workspaceId: workspaceId(),
    no: integer('no').notNull(),
    brandId: uuid('brand_id'),
    source: text('source').$type<Source>().notNull().default('other'),
    externalId: text('external_id'),
    link: text('link'),
    /** Заголовок із бібліотеки реклами. */
    title: text('title').notNull().default(''),
    /** Номери однакових оголошень, запущених разом. null: рекламу додали вручну. */
    copies: text('copies').array(),
    startedAt: date('started_at'),
    lastSeenAt: date('last_seen_at').notNull(),
    endedAt: date('ended_at'),
    copyText: text('copy_text').notNull().default(''),
    note: text('note').notNull().default(''),
    starred: boolean('starred').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('ads_workspace_id_id').on(t.workspaceId, t.id),
    unique('ads_workspace_id_no').on(t.workspaceId, t.no),
    unique('ads_workspace_id_external').on(t.workspaceId, t.source, t.externalId),
    index('ads_by_brand').on(t.workspaceId, t.brandId),
    foreignKey({
      name: 'ads_brand',
      columns: [t.workspaceId, t.brandId],
      foreignColumns: [brands.workspaceId, brands.id],
    }),
    check('ads_source', sql`${t.source} in ('meta', 'google', 'tiktok', 'other')`),
    check('ads_ended_after_start', sql`${t.endedAt} >= ${t.startedAt}`),
  ],
);

export const media = pgTable(
  'media',
  {
    id: id(),
    workspaceId: workspaceId(),
    adId: uuid('ad_id').notNull(),
    kind: text('kind', { enum: ['image', 'video', 'frame'] }).notNull(),
    position: integer('position').notNull(),
    /** Момент кадру у відео. */
    timeMs: integer('time_ms'),
    sha256: text('sha256').notNull(),
    mime: text('mime').notNull(),
    bytes: integer('bytes').notNull(),
    width: integer('width'),
    height: integer('height'),
    /** Яскравість клітинок зменшеної копії: за нею знаходимо ту саму рекламу, збережену двічі. */
    preview: vector('preview', { dimensions: PREVIEW_SIDE ** 2 }),
    createdAt: createdAt(),
  },
  (t) => [
    index('media_by_ad').on(t.workspaceId, t.adId, t.position),
    foreignKey({
      name: 'media_ad',
      columns: [t.workspaceId, t.adId],
      foreignColumns: [ads.workspaceId, ads.id],
    }).onDelete('cascade'),
    check('media_kind', sql`${t.kind} in ('image', 'video', 'frame')`),
  ],
);

/** Розбори не змінюються: новий розбір це новий рядок, старий лишається для порівняння. */
export const analyses = pgTable(
  'analyses',
  {
    id: id(),
    workspaceId: workspaceId(),
    adId: uuid('ad_id').notNull(),
    payload: jsonb('payload').$type<Analysis>().notNull(),
    author: text('author').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('analyses_by_ad').on(t.workspaceId, t.adId, t.createdAt),
    foreignKey({
      name: 'analyses_ad',
      columns: [t.workspaceId, t.adId],
      foreignColumns: [ads.workspaceId, ads.id],
    }).onDelete('cascade'),
  ],
);

/** Мітка моделі й виправлення людини окремо: так видно, де модель помиляється. */
export const adTags = pgTable(
  'ad_tags',
  {
    workspaceId: workspaceId(),
    adId: uuid('ad_id').notNull(),
    dimension: text('dimension').$type<Dimension>().notNull(),
    value: text('value'),
    evidence: text('evidence').notNull().default(''),
    humanValue: text('human_value'),
    humanSetAt: timestamp('human_set_at', { withTimezone: true }),
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.adId, t.dimension] }),
    foreignKey({
      name: 'ad_tags_ad',
      columns: [t.workspaceId, t.adId],
      foreignColumns: [ads.workspaceId, ads.id],
    }).onDelete('cascade'),
  ],
);

export const ideas = pgTable(
  'ideas',
  {
    id: id(),
    workspaceId: workspaceId(),
    no: integer('no').notNull(),
    title: text('title').notNull(),
    product: text('product').notNull().default(''),
    hookText: text('hook_text').notNull().default(''),
    scene: text('scene').notNull().default(''),
    offer: text('offer').notNull().default(''),
    cta: text('cta').notNull().default(''),
    why: text('why').notNull().default(''),
    status: text('status').$type<IdeaStatus>().notNull().default('new'),
    author: text('author', { enum: ['person', 'claude'] }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('ideas_workspace_id_id').on(t.workspaceId, t.id),
    unique('ideas_workspace_id_no').on(t.workspaceId, t.no),
    check('ideas_status', sql`${t.status} in ('new', 'making', 'launched', 'rejected')`),
    check('ideas_author', sql`${t.author} in ('person', 'claude')`),
  ],
);

/** Реклама, на яку спирається ідея. */
export const ideaAds = pgTable(
  'idea_ads',
  {
    workspaceId: workspaceId(),
    ideaId: uuid('idea_id').notNull(),
    adId: uuid('ad_id').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.ideaId, t.adId] }),
    index('idea_ads_by_ad').on(t.workspaceId, t.adId),
    foreignKey({
      name: 'idea_ads_idea',
      columns: [t.workspaceId, t.ideaId],
      foreignColumns: [ideas.workspaceId, ideas.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'idea_ads_ad',
      columns: [t.workspaceId, t.adId],
      foreignColumns: [ads.workspaceId, ads.id],
    }).onDelete('cascade'),
  ],
);

/** Тест ідеї в кабінеті: умови записано до запуску, а висновок підтвердила людина. */
export const trials = pgTable(
  'trials',
  {
    workspaceId: workspaceId(),
    ideaId: uuid('idea_id').notNull(),
    question: text('question').notNull(),
    /** Скільки готові платити за один продаж. */
    target: money('target').notNull(),
    /** Скільки витратити на весь тест. */
    budget: money('budget').notNull(),
    currency: text('currency').notNull(),
    /** Коли записано умови. Щойно оголошення побачили люди, вони вже не міняються. */
    registeredAt: timestamp('registered_at', { withTimezone: true }).notNull().defaultNow(),
    outcome: text('outcome').$type<Outcome>(),
    /** Цифри, за якими записано висновок. */
    facts: jsonb('facts').$type<Facts>(),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.ideaId] }),
    foreignKey({
      name: 'trials_idea',
      columns: [t.workspaceId, t.ideaId],
      foreignColumns: [ideas.workspaceId, ideas.id],
    }).onDelete('cascade'),
    check('trials_sums', sql`${t.target} > 0 and ${t.budget} > 0`),
    check('trials_outcome', sql`${t.outcome} in ('works', 'fails', 'unclear')`),
    check('trials_decided', sql`num_nulls(${t.outcome}, ${t.facts}, ${t.decidedAt}) in (0, 3)`),
  ],
);

/** Рекламний кабінет Meta, з якого читаємо власну рекламу. Валюта в кабінеті одна. */
export const adAccounts = pgTable(
  'ad_accounts',
  {
    id: id(),
    workspaceId: workspaceId(),
    externalId: text('external_id').notNull(),
    name: text('name').notNull(),
    currency: text('currency').notNull(),
    /** Скільки готові платити за одну покупку. */
    targetCost: money('target_cost'),
    /** Останній день, за який прочитано витрати. */
    readUntil: date('read_until'),
    /** Скільки ще витрат за прочитані дні Meta показує в кабінеті, але не в оголошеннях. */
    unseenSpend: money('unseen_spend').notNull().default(0),
    /** До якого дня прочитано журнал змін: із нього видно, які мітки були раніше. */
    labelsReadUntil: date('labels_read_until'),
    syncedAt: timestamp('synced_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    unique('ad_accounts_workspace_id_id').on(t.workspaceId, t.id),
    unique('ad_accounts_workspace_id_external').on(t.workspaceId, t.externalId),
  ],
);

/** Файл, який крутиться в кабінеті: одна картка на дошці, хоч би в скількох оголошеннях він був. */
export const creatives = pgTable(
  'creatives',
  {
    id: id(),
    workspaceId: workspaceId(),
    accountId: uuid('account_id').notNull(),
    adId: uuid('ad_id').notNull(),
    /** Відбиток картинки, номер відео або набору товарів каталогу: image:…, video:…, set:… */
    fileKey: text('file_key').notNull(),
    /** Своя ціль, якщо цей товар окупається не так, як решта. */
    targetCost: money('target_cost'),
    /** Картинку вже збережено, або Meta її не має: питати більше нема чого. */
    coverSettled: boolean('cover_settled').notNull().default(false),
  },
  (t) => [
    unique('creatives_workspace_id_id').on(t.workspaceId, t.id),
    unique('creatives_workspace_id_file').on(t.workspaceId, t.accountId, t.fileKey),
    unique('creatives_workspace_id_ad').on(t.workspaceId, t.adId),
    foreignKey({
      name: 'creatives_account',
      columns: [t.workspaceId, t.accountId],
      foreignColumns: [adAccounts.workspaceId, adAccounts.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'creatives_ad',
      columns: [t.workspaceId, t.adId],
      foreignColumns: [ads.workspaceId, ads.id],
    }).onDelete('cascade'),
  ],
);

/** Оголошення кабінету: де саме крутиться файл. */
export const accountAds = pgTable(
  'account_ads',
  {
    id: id(),
    workspaceId: workspaceId(),
    creativeId: uuid('creative_id').notNull(),
    externalId: text('external_id').notNull(),
    /** Наповнення оголошення в Meta. Змінилося, отже файл міг стати іншим. */
    metaCreativeId: text('meta_creative_id').notNull(),
    name: text('name').notNull(),
    campaign: text('campaign').notNull(),
    objective: text('objective').notNull(),
    status: text('status').notNull(),
    /** Куди веде й з якими мітками. */
    landingUrl: text('landing_url'),
    urlTags: text('url_tags'),
  },
  (t) => [
    unique('account_ads_workspace_id_id').on(t.workspaceId, t.id),
    unique('account_ads_workspace_id_external').on(t.workspaceId, t.externalId),
    index('account_ads_by_creative').on(t.workspaceId, t.creativeId),
    foreignKey({
      name: 'account_ads_creative',
      columns: [t.workspaceId, t.creativeId],
      foreignColumns: [creatives.workspaceId, creatives.id],
    }).onDelete('cascade'),
  ],
);

/** Що дало оголошення за день. Покупки й виручку рахує Meta, а не CRM. */
export const adDays = pgTable(
  'ad_days',
  {
    workspaceId: workspaceId(),
    accountAdId: uuid('account_ad_id').notNull(),
    day: date('day').notNull(),
    spend: money('spend').notNull(),
    impressions: integer('impressions').notNull(),
    clicks: integer('clicks').notNull(),
    purchases: integer('purchases').notNull(),
    revenue: money('revenue').notNull(),
    plays: integer('plays').notNull(),
    /** Перегляди до кінця або щонайменше 15 секунд. */
    thruplays: integer('thruplays').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.accountAdId, t.day] }),
    foreignKey({
      name: 'ad_days_account_ad',
      columns: [t.workspaceId, t.accountAdId],
      foreignColumns: [accountAds.workspaceId, accountAds.id],
    }).onDelete('cascade'),
  ],
);

/** Мітки, з якими оголошення крутилося до заміни наповнення. Теперішні лежать у ньому самому. */
export const pastLabels = pgTable(
  'past_labels',
  {
    workspaceId: workspaceId(),
    accountAdId: uuid('account_ad_id').notNull(),
    metaCreativeId: text('meta_creative_id').notNull(),
    /** День заміни: він належить і старим міткам, і новим. */
    until: date('until').notNull(),
    landingUrl: text('landing_url'),
    urlTags: text('url_tags'),
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.accountAdId, t.until, t.metaCreativeId] }),
    foreignKey({
      name: 'past_labels_account_ad',
      columns: [t.workspaceId, t.accountAdId],
      foreignColumns: [accountAds.workspaceId, accountAds.id],
    }).onDelete('cascade'),
  ],
);

/** Звідки брати замовлення: конектор CRM на claude.ai і запит, який склала людина. */
export const crms = pgTable('crms', {
  workspaceId: workspaceId().primaryKey(),
  connector: text('connector').notNull(),
  tool: text('tool').notNull(),
  query: text('query').notNull(),
  currency: text('currency'),
  /** Чому прочитані цифри неповні, якщо конектор сам про це каже. */
  warning: text('warning'),
  syncedAt: timestamp('synced_at', { withTimezone: true }),
});

/** Замовлення за день з однаковими мітками. Без імен, телефонів та номерів замовлень. */
export const orderDays = pgTable(
  'order_days',
  {
    id: id(),
    workspaceId: workspaceId(),
    day: date('day').notNull(),
    source: text('source').notNull(),
    medium: text('medium').notNull(),
    campaign: text('campaign').notNull(),
    content: text('content').notNull(),
    /** Без скасованих. */
    orders: integer('orders').notNull(),
    cancelled: integer('cancelled').notNull(),
    revenue: money('revenue').notNull(),
  },
  (t) => [
    unique('order_days_workspace_id_id').on(t.workspaceId, t.id),
    index('order_days_by_day').on(t.workspaceId, t.day),
  ],
);

/** Яка частка замовлень припадає на оголошення. Без жодного рядка їх привела інша реклама. */
export const orderShares = pgTable(
  'order_shares',
  {
    workspaceId: workspaceId(),
    orderDayId: uuid('order_day_id').notNull(),
    accountAdId: uuid('account_ad_id').notNull(),
    share: doublePrecision('share').notNull(),
    /** Ту саму мітку мають різні файли, тож частку пораховано за покупками Meta. */
    split: boolean('split').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.orderDayId, t.accountAdId] }),
    index('order_shares_by_ad').on(t.workspaceId, t.accountAdId),
    foreignKey({
      name: 'order_shares_order_day',
      columns: [t.workspaceId, t.orderDayId],
      foreignColumns: [orderDays.workspaceId, orderDays.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'order_shares_account_ad',
      columns: [t.workspaceId, t.accountAdId],
      foreignColumns: [accountAds.workspaceId, accountAds.id],
    }).onDelete('cascade'),
  ],
);

/**
 * Товар, який студія ставить у сцени. Додаючи його, людина підтверджує, що фото своє, а сам товар
 * цивільний і дозволений у рекламі: інших зображень генерація не бачить.
 */
export const products = pgTable(
  'products',
  {
    id: id(),
    workspaceId: workspaceId(),
    name: text('name').notNull(),
    /** Як назвати товар моделі: кілька слів англійською. Порожньо: назви ще немає. */
    phrase: text('phrase').notNull().default(''),
    /** Крізь товар видно тло, тож модель малює його сама: на справжніх пікселях сіре тло студії. */
    seeThrough: boolean('see_through').notNull().default(false),
    /** Чому рекламний кабінет може цей товар не пропустити. */
    warning: text('warning'),
    /** Ціна так, як її показуємо в рекламі: «1 200 грн». */
    price: text('price').notNull().default(''),
    /** Сторінка товару. */
    link: text('link').notNull().default(''),
    /** Опис, який схвалила людина. У сценаріях можна казати лише те, що є тут. */
    about: text('about').notNull().default(''),
    /** Категорія, від якої залежать попередження й заборонені слова. */
    rules: text('rules').$type<RulesKey>().notNull().default('none'),
    photoSha256: text('photo_sha256').notNull(),
    photoMime: text('photo_mime').notNull(),
    /** Товар без тла. null: ще не вирізано. */
    cutoutSha256: text('cutout_sha256'),
    createdAt: createdAt(),
  },
  (t) => [
    unique('products_workspace_id_id').on(t.workspaceId, t.id),
    unique('products_workspace_id_photo').on(t.workspaceId, t.photoSha256),
    check('products_rules', sql`${t.rules} in ('none', 'medical')`),
  ],
);

/** Ще фото товару: деталі, вміст, інший бік. У сценаріях їх називають за підписом. */
export const productPhotos = pgTable(
  'product_photos',
  {
    id: id(),
    workspaceId: workspaceId(),
    productId: uuid('product_id').notNull(),
    label: text('label').notNull(),
    sha256: text('sha256').notNull(),
    mime: text('mime').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique('product_photos_label').on(t.workspaceId, t.productId, t.label),
    foreignKey({
      name: 'product_photos_product',
      columns: [t.workspaceId, t.productId],
      foreignColumns: [products.workspaceId, products.id],
    }).onDelete('cascade'),
  ],
);

/** Сценарії роликів. Людина обирає, який знімати, або відхиляє й каже чому. */
export const scripts = pgTable(
  'scripts',
  {
    id: id(),
    workspaceId: workspaceId(),
    productId: uuid('product_id').notNull(),
    /** Ідея, під кодом якої ролик піде в кабінет. Зʼявляється, коли сценарій запускають. */
    ideaId: uuid('idea_id'),
    words: jsonb('words').$type<Script>().notNull(),
    verdict: text('verdict', { enum: ['chosen', 'rejected'] }),
    reason: text('reason').$type<ScriptReason>(),
    author: text('author', { enum: ['person', 'claude'] }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('scripts_workspace_id_id').on(t.workspaceId, t.id),
    index('scripts_by_product').on(t.workspaceId, t.productId, t.createdAt),
    foreignKey({
      name: 'scripts_product',
      columns: [t.workspaceId, t.productId],
      foreignColumns: [products.workspaceId, products.id],
    }).onDelete('cascade'),
    // У міграції дописано (idea_id): без цього база стерла б і номер простору.
    foreignKey({
      name: 'scripts_idea',
      columns: [t.workspaceId, t.ideaId],
      foreignColumns: [ideas.workspaceId, ideas.id],
    }).onDelete('set null'),
    check('scripts_verdict', sql`${t.verdict} in ('chosen', 'rejected')`),
    check('scripts_author', sql`${t.author} in ('person', 'claude')`),
  ],
);

/** Власні сцени простору. Готові живуть у коді: src/domain/scenes.ts. */
export const scenes = pgTable('scenes', {
  id: id(),
  workspaceId: workspaceId(),
  words: jsonb('words').$type<Scene>().notNull(),
  createdAt: createdAt(),
});

/**
 * Один рядок це один файл студії разом з усім, із чого він вийшов. Стан запуску лежить тут, а не
 * в памʼяті, тож перезапуск застосунку роботи не губить.
 */
export const shots = pgTable(
  'shots',
  {
    id: id(),
    workspaceId: workspaceId(),
    productId: uuid('product_id').notNull(),
    ideaId: uuid('idea_id'),
    /** Картинка, з якої зроблено 9:16, ролик або рекламу з текстом. */
    parentId: uuid('parent_id'),
    /** Сценарій, для якого зроблено файл, і номер кадру в ньому, з нуля. Цілий ролик номера не має. */
    scriptId: uuid('script_id'),
    scriptShot: integer('script_shot'),
    kind: text('kind').$type<ShotKind>().notNull(),
    format: text('format').$type<Format>(),
    recipe: jsonb('recipe').$type<Recipe>().notNull().default({}),
    /** Що саме пішло в модель: опис, зерно й відбиток графа. null, доки не надіслано. */
    prompt: text('prompt'),
    seed: integer('seed').notNull(),
    graph: text('graph'),
    /** Ключ від повторного запуску: з тим самим ключем другої роботи ComfyUI не створить. */
    key: text('key').notNull(),
    status: text('status').$type<ShotStatus>().notNull().default('waiting'),
    /** Скільки разів надсилали. Більше двох не буває: далі вирішує людина. */
    sends: integer('sends').notNull().default(0),
    remoteId: text('remote_id'),
    /** Коли ComfyUI взяв роботу. */
    sentAt: timestamp('sent_at', { withTimezone: true }),
    error: text('error'),
    sha256: text('sha256'),
    mime: text('mime'),
    bytes: integer('bytes'),
    width: integer('width'),
    height: integer('height'),
    seconds: doublePrecision('seconds'),
    /** У мільйонних долара. null, якщо ціну години не задано. */
    costMicroUsd: integer('cost_micro_usd'),
    verdict: text('verdict', { enum: ['accepted', 'rejected'] }),
    reason: text('reason').$type<RejectReason>(),
    createdAt: createdAt(),
  },
  (t) => [
    unique('shots_workspace_id_id').on(t.workspaceId, t.id),
    unique('shots_workspace_id_key').on(t.workspaceId, t.key),
    index('shots_by_product').on(t.workspaceId, t.productId, t.createdAt),
    index('shots_open')
      .on(t.workspaceId)
      .where(sql`${t.status} in ('waiting', 'sending', 'running')`),
    foreignKey({
      name: 'shots_product',
      columns: [t.workspaceId, t.productId],
      foreignColumns: [products.workspaceId, products.id],
    }).onDelete('cascade'),
    // У міграції дописано (idea_id): без цього база стерла б і номер простору.
    foreignKey({
      name: 'shots_idea',
      columns: [t.workspaceId, t.ideaId],
      foreignColumns: [ideas.workspaceId, ideas.id],
    }).onDelete('set null'),
    foreignKey({
      name: 'shots_parent',
      columns: [t.workspaceId, t.parentId],
      foreignColumns: [t.workspaceId, t.id],
    }),
    // Тут теж дописано (script_id): ролик переживає сценарій, за яким його знято.
    foreignKey({
      name: 'shots_script',
      columns: [t.workspaceId, t.scriptId],
      foreignColumns: [scripts.workspaceId, scripts.id],
    }).onDelete('set null'),
    index('shots_by_script').on(t.workspaceId, t.scriptId),
    check(
      'shots_kind',
      sql`${t.kind} in ('cutout', 'scene', 'tall', 'clip', 'ad', 'take', 'film')`,
    ),
    check('shots_format', sql`${t.format} in ('1x1', '4x5', '9x16')`),
    check(
      'shots_status',
      sql`${t.status} in ('waiting', 'sending', 'running', 'done', 'failed', 'unknown', 'canceled')`,
    ),
    check('shots_verdict', sql`${t.verdict} in ('accepted', 'rejected')`),
    check('shots_done_has_file', sql`${t.status} <> 'done' or ${t.sha256} is not null`),
  ],
);

/**
 * Журнал витрат: рядок на кожен запуск ComfyUI, який щось коштував. Лише додається: файл можна
 * видалити, а витрачене на нього лишається.
 */
export const spendings = pgTable(
  'spendings',
  {
    id: id(),
    workspaceId: workspaceId(),
    /** Файл, заради якого запускали. Його вже може не бути, тому це не посилання. */
    shotId: uuid('shot_id').notNull(),
    /** Номер роботи в ComfyUI: за ним рядок звіряють із рахунком, і двічі він не запишеться. */
    remoteId: text('remote_id').notNull(),
    kind: text('kind').$type<ShotKind>().notNull(),
    seconds: doublePrecision('seconds').notNull(),
    /** У мільйонних долара. null, якщо ціну години не задано. */
    costMicroUsd: integer('cost_micro_usd'),
    createdAt: createdAt(),
  },
  (t) => [
    unique('spendings_workspace_id_remote').on(t.workspaceId, t.remoteId),
    index('spendings_by_day').on(t.workspaceId, t.createdAt),
  ],
);

export type Workspace = typeof workspaces.$inferSelect;
export type Brand = typeof brands.$inferSelect;
export type Ad = typeof ads.$inferSelect;
export type Media = typeof media.$inferSelect;
export type Idea = typeof ideas.$inferSelect;
export type AdAccount = typeof adAccounts.$inferSelect;
export type Crm = typeof crms.$inferSelect;
export type Product = typeof products.$inferSelect;
export type ProductPhoto = typeof productPhotos.$inferSelect;
export type ScriptRow = typeof scripts.$inferSelect;
export type Shot = typeof shots.$inferSelect;
