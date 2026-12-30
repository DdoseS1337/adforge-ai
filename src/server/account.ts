import { and, asc, eq, gte, inArray, isNull, sql } from 'drizzle-orm';
import {
  AD_FIELDS,
  type AdDay,
  CREATIVE_FIELDS,
  DAY_FIELDS,
  kindOf,
  type MetaAccount,
  type MetaAd,
  type MetaCreative,
  readAccounts,
  readAds,
  readCreatives,
  readDays,
  readImages,
  readPreview,
  readSpend,
  splitByDays,
} from '@/domain/meta-account';
import { inParts } from '@/domain/parts';
import { GONE, isRunning } from '@/domain/results';
import { addDays, dateLabel, daysBetween, type IsoDate, plural, today } from '@/domain/time';
import { addFiles, deleteCards, insertAd } from './ads';
import { loadCreatives, spentUntil } from './creatives';
import { inWorkspace, type Tx } from './db';
import { deleteFiles, MediaError, storeUpload } from './media';
import { askAllPages, askMeta, type Question } from './meta';
import { matchOrders } from './orders';
import {
  type AdAccount,
  accountAds,
  adAccounts,
  adDays,
  ads,
  brands,
  creatives,
  type Workspace,
} from './schema';
import { readAdImage } from './site';

/**
 * Читає рекламний кабінет Meta: що крутиться, якою картинкою і скільки витрачено за день. У самому
 * кабінеті нічого не змінює. Готових підсумків не беремо: їх щоразу рахує база з днів, тому за
 * будь-який відрізок цифри сходяться між собою.
 */

/** Покупку Meta дописує й після показу, найдовше через 28 днів, тож останні дні перечитуємо. */
const LATE_DAYS = 28;
/** Історію Meta тримає 37 місяців. */
const HISTORY_DAYS = 1100;
/** Копійки, на які розходяться заокруглені дні та заокруглений підсумок. */
const ROUNDING = 0.05;

const ADS_PER_PAGE = 500;
const ADS_AT_ONCE = 50;
export const FILES_AT_ONCE = 50;
const DOWNLOADS_AT_ONCE = 5;

/** Без цих двох параметрів Meta додає до цифр поради та пояснення для моделі. */
const PLAIN = { include_additional_context: false, reporting_purpose: ['metric_lookup'] };

/** Кабінети, до яких має доступ людина, чий конектор підключено. */
export const listMetaAccounts = (): Promise<MetaAccount[]> =>
  askAllPages((next) => ({
    tool: 'ads_get_ad_accounts',
    input: { limit: 50, ...next },
    read: readAccounts,
  }));

/** Усі оголошення, які хоч щось витратили, від найдорожчого. */
const listMetaAds = (account: AdAccount): Promise<MetaAd[]> =>
  askAllPages((next) => ({
    tool: 'ads_get_ad_entities',
    input: {
      ad_account_id: account.externalId,
      level: 'ad',
      fields: AD_FIELDS,
      date_preset: 'maximum',
      filtering: [{ field: 'amount_spent', operator: 'GREATER_THAN', value: ['0'] }],
      sort: 'amount_spent_descending',
      limit: ADS_PER_PAGE,
      ...PLAIN,
      ...next,
    },
    read: readAds,
  }));

const between = (since: IsoDate, until: IsoDate) => JSON.stringify({ since, until });

const daysOf = (
  account: AdAccount,
  adIds: string[],
  since: IsoDate,
  until: IsoDate,
): Question<AdDay[]> => ({
  tool: 'ads_get_ad_entities',
  input: {
    ad_account_id: account.externalId,
    level: 'ad',
    object_ids: adIds,
    fields: DAY_FIELDS,
    time_range: between(since, until),
    time_increment: '1',
    // Без межі Meta сама обрізає відповідь на двохсотому рядку й про це не каже.
    limit: 5000,
    ...PLAIN,
  },
  read: readDays,
});

/** Витрати всього кабінету одним числом: з ним звіряємо суму оголошень. */
const spendOf = (account: AdAccount, until: IsoDate): Question<number> => ({
  tool: 'ads_get_ad_entities',
  input: {
    ad_account_id: account.externalId,
    level: 'ad_account',
    fields: ['id', 'amount_spent'],
    time_range: between(addDays(until, -HISTORY_DAYS), until),
    ...PLAIN,
  },
  read: readSpend,
});

export const filesOf = (creativeIds: string[]): Question<MetaCreative[]> => ({
  tool: 'ads_get_creatives',
  input: { creative_ids: creativeIds, fields: CREATIVE_FIELDS },
  read: readCreatives,
});

const imagesOf = (account: AdAccount, hashes: string[]): Question<Map<string, string>> => ({
  tool: 'ads_get_ad_images',
  input: { ad_account_id: account.externalId, hashes, fields: ['hash', 'url'] },
  read: readImages,
});

const previewOf = (creativeId: string): Question<{ hash: string | null }> => ({
  tool: 'ads_get_ad_preview',
  input: { creative_id: creativeId },
  read: readPreview,
});

export async function linkAccount(
  workspaceId: string,
  { id, name, currency }: Pick<MetaAccount, 'id' | 'name' | 'currency'>,
) {
  await inWorkspace(workspaceId, (tx) =>
    tx
      .insert(adAccounts)
      .values({ workspaceId, externalId: id, name, currency })
      .onConflictDoUpdate({
        target: [adAccounts.workspaceId, adAccounts.externalId],
        set: { name },
      }),
  );
}

/** Прибирає кабінет разом з його цифрами та картками. У самій Meta нічого не змінюється. */
export async function unlinkAccount(workspaceId: string, accountId: string) {
  const unused = await inWorkspace(workspaceId, async (tx) => {
    const cards = await tx
      .select({ adId: creatives.adId })
      .from(creatives)
      .where(eq(creatives.accountId, accountId));
    const files = await deleteCards(
      tx,
      cards.map(({ adId }) => adId),
    );
    await tx.delete(adAccounts).where(eq(adAccounts.id, accountId));
    // Замовлення, які кабінет ділив з іншими, тепер цілком належать решті.
    await matchOrders(tx, workspaceId);
    return files;
  });
  await Promise.all(unused.map((sha256) => deleteFiles(workspaceId, sha256)));
}

type KnownAd = typeof accountAds.$inferSelect & { spent: number; lastDay: IsoDate | null };

async function listKnown(tx: Tx, account: AdAccount): Promise<Map<string, KnownAd>> {
  const rows = await tx
    .select({
      ad: accountAds,
      spent: sql<number>`coalesce(sum(${adDays.spend}), 0)::float8`,
      lastDay: sql<IsoDate | null>`max(${adDays.day})::text`,
    })
    .from(accountAds)
    .innerJoin(creatives, eq(creatives.id, accountAds.creativeId))
    .leftJoin(adDays, eq(adDays.accountAdId, accountAds.id))
    .where(eq(creatives.accountId, account.id))
    .groupBy(accountAds.id);
  return new Map(rows.map(({ ad, ...sums }) => [ad.externalId, { ...ad, ...sums }]));
}

/** Назви й стани міняються й там, де витрат уже немає. */
async function updateKnown(tx: Tx, listed: Map<string, MetaAd>, known: Map<string, KnownAd>) {
  for (const old of known.values()) {
    const ad = listed.get(old.externalId);
    const next = ad
      ? { name: ad.name, campaign: ad.campaign, objective: ad.objective, status: ad.status }
      : { status: GONE };
    const changed = Object.entries(next).some(([name, value]) => old[name as 'status'] !== value);
    if (changed) await tx.update(accountAds).set(next).where(eq(accountAds.id, old.id));
  }
}

type Wanted = { ad: MetaAd; since: IsoDate; old: KnownAd | undefined; newFile: boolean };

/** Що читати цього разу: нове, замінене й те, де ще могли зʼявитися витрати або покупки. */
function chooseWanted(
  listed: MetaAd[],
  known: Map<string, KnownAd>,
  { readUntil }: AdAccount,
  until: IsoDate,
): Wanted[] {
  const recent = addDays(readUntil ?? until, -LATE_DAYS);
  return listed.flatMap((ad): Wanted[] => {
    const old = known.get(ad.id);
    const newFile = old?.metaCreativeId !== ad.creativeId;
    if (old?.lastDay) {
      const spends = ad.spend > old.spent + ROUNDING;
      if (!newFile && !spends && old.lastDay < recent) return [];
      return [{ ad, since: addDays(old.lastDay, -LATE_DAYS), old, newFile }];
    }
    // Із запасом на день: у часовому поясі кабінету запуск міг бути ще вчора.
    const age = daysBetween(ad.createdOn, until) + 1;
    return [{ ad, since: addDays(until, -Math.min(age, HISTORY_DAYS)), old, newFile }];
  });
}

async function ownBrand(tx: Tx, workspace: Workspace): Promise<string> {
  const [own] = await tx
    .select({ id: brands.id })
    .from(brands)
    .where(eq(brands.kind, 'own'))
    .orderBy(asc(brands.createdAt))
    .limit(1);
  if (own) return own.id;
  const [created] = await tx
    .insert(brands)
    .values({ workspaceId: workspace.id, kind: 'own', name: workspace.name })
    .returning({ id: brands.id });
  if (!created) throw new Error('Бренд не зберігся');
  return created.id;
}

/**
 * Картка файла: одна на всі оголошення, у яких він крутиться. null, якщо файл новий і цифр ще
 * немає: порожня картка нічого не скаже, тож почекає до завтра.
 */
async function fileCard(
  tx: Tx,
  workspace: Workspace,
  account: AdAccount,
  file: MetaCreative,
  hasNumbers: boolean,
) {
  const [known] = await tx
    .select({ id: creatives.id })
    .from(creatives)
    .where(and(eq(creatives.accountId, account.id), eq(creatives.fileKey, file.fileKey)))
    .limit(1);
  if (known) return { id: known.id, added: false };
  if (!hasNumbers) return null;

  const card = await insertAd(tx, workspace.id, {
    brandId: await ownBrand(tx, workspace),
    source: 'meta',
    title: file.title,
    copyText: file.text,
  });
  const [created] = await tx
    .insert(creatives)
    .values({
      workspaceId: workspace.id,
      accountId: account.id,
      adId: card.id,
      fileKey: file.fileKey,
      // Картинки каталогу Meta підставляє сама, для кожної людини інші.
      coverSettled: kindOf(file.fileKey) === 'set',
    })
    .returning({ id: creatives.id });
  if (!created) throw new Error('Картка не збереглася');
  return { id: created.id, added: true };
}

/** Дні оголошення, починаючи із since: усе, що було за них збережено раніше, замінюємо. */
type History = { since: IsoDate; days: AdDay[] };

/** Зберігає одне оголошення з його днями. Повертає, чи зʼявилася нова картка. */
async function saveAd(
  tx: Tx,
  workspace: Workspace,
  account: AdAccount,
  { ad, old }: Wanted,
  { since, days }: History,
  file: MetaCreative | undefined,
): Promise<boolean> {
  const card = file && (await fileCard(tx, workspace, account, file, days.length > 0));
  const creativeId = file ? card?.id : old?.creativeId;
  if (!creativeId) return false;

  const values = {
    // Замінили картинку: Meta рахує все оголошення разом, тож до нового файла переходить і минуле.
    creativeId,
    metaCreativeId: ad.creativeId,
    name: ad.name,
    campaign: ad.campaign,
    objective: ad.objective,
    status: ad.status,
    ...(file && { landingUrl: file.landingUrl, urlTags: file.urlTags }),
  };
  const [saved] = await tx
    .insert(accountAds)
    .values({ workspaceId: workspace.id, externalId: ad.id, ...values })
    .onConflictDoUpdate({ target: [accountAds.workspaceId, accountAds.externalId], set: values })
    .returning({ id: accountAds.id });
  if (!saved) throw new Error('Оголошення не збереглося');

  await tx.delete(adDays).where(and(eq(adDays.accountAdId, saved.id), gte(adDays.day, since)));
  if (days.length > 0) {
    await tx.insert(adDays).values(
      days.map(({ adId: _, ...day }) => ({
        workspaceId: workspace.id,
        accountAdId: saved.id,
        ...day,
      })),
    );
  }
  return card?.added ?? false;
}

/** Дати на картці: доки файл крутиться, його видно й сьогодні, а далі до останнього показу. */
async function updateDates(workspace: Workspace, account: AdAccount) {
  const files = await loadCreatives(workspace.id, account, spentUntil(account));
  await inWorkspace(workspace.id, async (tx) => {
    for (const file of files) {
      const days = file.ads.flatMap((ad) => [ad.first, ad.last]).sort();
      const last = isRunning(file) ? null : (days.at(-1) ?? null);
      await tx
        .update(ads)
        .set({ startedAt: days[0] ?? null, lastSeenAt: last ?? today(), endedAt: last })
        .where(eq(ads.id, file.card.id));
    }
    // Файл, який замінили в усіх оголошеннях, більше ніде не крутиться.
    const replaced = tx
      .select({ adId: creatives.adId })
      .from(creatives)
      .leftJoin(accountAds, eq(accountAds.creativeId, creatives.id))
      .where(and(eq(creatives.accountId, account.id), isNull(accountAds.id)));
    await tx
      .update(ads)
      .set({ endedAt: ads.lastSeenAt })
      .where(and(inArray(ads.id, replaced), isNull(ads.endedAt)));
  });
}

export type Report = (step: string, done: number, total: number | null) => void;

/** Оновлює один кабінет і коротко розповідає, що вийшло. */
export async function syncAccount(
  workspace: Workspace,
  account: AdAccount,
  report: Report,
): Promise<string> {
  const until = addDays(today(), -1);
  report('Питаю Meta, які є оголошення', 0, null);
  const listed = await listMetaAds(account);
  const known = await inWorkspace(workspace.id, async (tx) => {
    const rows = await listKnown(tx, account);
    await updateKnown(tx, new Map(listed.map((ad) => [ad.id, ad])), rows);
    return rows;
  });

  const wanted = chooseWanted(listed, known, account, until);
  let [read, added, silent] = [0, 0, 0];
  let accountSpend: number | null = null;
  for (const part of inParts(wanted, ADS_AT_ONCE)) {
    report('Читаю витрати', read, wanted.length);
    const groups = splitByDays(part, until);
    const newFiles = [
      ...new Set(part.filter((item) => item.newFile).map(({ ad }) => ad.creativeId)),
    ];
    const [fileAnswers, [spend, ...dayAnswers]] = await Promise.all([
      askMeta(inParts(newFiles, FILES_AT_ONCE).map(filesOf)),
      askMeta([
        spendOf(account, until),
        ...groups.map((group) =>
          daysOf(
            account,
            group.ads.map(({ ad }) => ad.id),
            group.since,
            until,
          ),
        ),
      ]),
    ]);
    accountSpend = spend ?? accountSpend;
    const files = new Map(fileAnswers.flatMap((list) => list ?? []).map((file) => [file.id, file]));
    const history = new Map<string, History>();
    for (const [index, { since, ads: group }] of groups.entries()) {
      const answer = dayAnswers[index];
      if (!answer) continue;
      const days = Map.groupBy(answer, (row) => row.adId);
      for (const { ad } of group) history.set(ad.id, { since, days: days.get(ad.id) ?? [] });
    }

    await inWorkspace(workspace.id, async (tx) => {
      // Від найдорожчого: коли файл спільний, назву й текст картка бере в головного оголошення.
      for (const item of part) {
        const found = history.get(item.ad.id);
        const file = item.newFile ? files.get(item.ad.creativeId) : undefined;
        if (!found || (item.newFile && !file)) silent += 1;
        else if (await saveAd(tx, workspace, account, item, found, file)) added += 1;
      }
    });
    read += part.length;
  }

  await inWorkspace(workspace.id, async (tx) => {
    const saved = [...(await listKnown(tx, account)).values()];
    const adsSpend = saved.reduce((sum, ad) => sum + ad.spent, 0);
    await tx
      .update(adAccounts)
      .set({
        syncedAt: new Date(),
        // Поки прочитано не все, свіжіші дні одних оголошень спотворили б порівняння з рештою.
        ...(silent === 0 && { readUntil: until }),
        ...(accountSpend !== null && { unseenSpend: Math.max(0, accountSpend - adsSpend) }),
      })
      .where(eq(adAccounts.id, account.id));
  });
  await updateDates(workspace, { ...account, readUntil: silent === 0 ? until : account.readUntil });

  const bare = await loadCovers(workspace.id, account, report).catch((error: unknown) => {
    console.warn('Картинки кабінету не прочиталися:', error);
    return null;
  });
  if (listed.length === 0) return 'У цьому кабінеті ще немає витрат на рекламу.';
  return [
    added > 0
      ? `Нових креативів: ${added}.`
      : known.size > 0
        ? 'Нових креативів немає.'
        : 'Реклама запущена сьогодні, перші цифри будуть завтра.',
    silent > 0
      ? `Meta не відповіла про ${silent} ${plural(silent, 'оголошення', 'оголошення', 'оголошень')}. Спробуй ще раз.`
      : known.size + added > 0 && `Цифри до ${dateLabel(until)} включно.`,
    bare === null
      ? 'Картинки не завантажились, спробуй оновити ще раз.'
      : bare > 0 && `Без картинки: ${bare}.`,
  ]
    .filter(Boolean)
    .join(' ');
}

/** Завантажує картинки, яких ще немає. Повертає, скільки файлів лишилося без неї. */
async function loadCovers(workspaceId: string, account: AdAccount, report: Report) {
  const cards = await inWorkspace(workspaceId, (tx) =>
    tx
      .select({
        id: creatives.id,
        no: ads.no,
        fileKey: creatives.fileKey,
        metaCreativeId: sql<string>`min(${accountAds.metaCreativeId})`,
      })
      .from(creatives)
      .innerJoin(ads, eq(ads.id, creatives.adId))
      .innerJoin(accountAds, eq(accountAds.creativeId, creatives.id))
      .where(and(eq(creatives.accountId, account.id), eq(creatives.coverSettled, false)))
      .groupBy(creatives.id, ads.no),
  );
  if (cards.length === 0) return 0;
  report('Завантажую картинки', 0, cards.length);

  // Відбиток картинки видно з ключа, а обкладинку відео підкаже лише попередній перегляд.
  const hashes = new Map<string, string | null>();
  for (const { id, fileKey } of cards) {
    if (fileKey.startsWith('image:')) hashes.set(id, fileKey.slice('image:'.length));
  }
  const hidden = cards.filter(({ id }) => !hashes.has(id));
  const previews = await askMeta(hidden.map((card) => previewOf(card.metaCreativeId))).catch(
    () => [],
  );
  for (const [index, { id }] of hidden.entries()) {
    const preview = previews[index];
    if (preview) hashes.set(id, preview.hash);
  }

  const addresses = new Map<string, string | null>();
  const parts = inParts(
    [...new Set(hashes.values())].filter((hash) => hash !== null),
    FILES_AT_ONCE,
  );
  const answers = await askMeta(parts.map((part) => imagesOf(account, part)));
  for (const [index, part] of parts.entries()) {
    const images = answers[index];
    if (images) for (const hash of part) addresses.set(hash, images.get(hash) ?? null);
  }

  let done = 0;
  let bare = 0;
  for (const part of inParts(cards, DOWNLOADS_AT_ONCE)) {
    await Promise.all(
      part.map(async ({ id, no }) => {
        const hash = hashes.get(id);
        const address = hash ? addresses.get(hash) : hash;
        const outcome = address ? await saveCover(workspaceId, no, address) : 'none';
        if (outcome !== 'saved') bare += 1;
        // undefined: Meta промовчала, тож наступного разу питаємо знову.
        if (address === undefined || outcome === 'later') return;
        await inWorkspace(workspaceId, (tx) =>
          tx.update(creatives).set({ coverSettled: true }).where(eq(creatives.id, id)),
        );
      }),
    );
    done += part.length;
    report('Завантажую картинки', done, cards.length);
  }
  return bare;
}

async function saveCover(workspaceId: string, no: number, address: string) {
  try {
    await addFiles(workspaceId, no, [await storeUpload(workspaceId, await readAdImage(address))]);
    return 'saved';
  } catch (error) {
    // Файл, який не є картинкою, нею не стане, а мережа ще може ожити.
    return error instanceof MediaError ? 'none' : 'later';
  }
}
