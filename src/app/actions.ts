'use server';

import { refresh } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import * as z from 'zod';
import { IDEA_STATUSES, ideaSchema } from '@/domain/analysis';
import {
  normalizeDomain,
  parseAdLink,
  parseSite,
  parseSites,
  SITE_EXPECTED,
  type Site,
} from '@/domain/links';
import { parseMoney } from '@/domain/money';
import { isReading } from '@/domain/order-query';
import { RULES, type RulesKey } from '@/domain/rules';
import {
  captionSchema,
  SCRIPT_REASONS,
  type ScriptReason,
  type ScriptsOrder,
  scriptSchema,
  scriptsOrderSchema,
  voiceSchema,
} from '@/domain/script';
import {
  adTextSchema,
  batchSchema,
  CAMERAS,
  FIRST_FORMATS,
  phraseSchema,
  REJECT_REASONS,
  type RejectReason,
} from '@/domain/studio';
import { isDimension } from '@/domain/taxonomy';
import { today } from '@/domain/time';
import { OUTCOMES, type Outcome as TrialOutcome } from '@/domain/trial';
import { linkAccount, listMetaAccounts, unlinkAccount } from '@/server/account';
import { createAd, deleteAd, deleteMedia, setTag, updateAd } from '@/server/ads';
import {
  addBrand,
  adoptAdvertisers,
  deleteBrand,
  markReviewed,
  updateBrand,
} from '@/server/brands';
import { setStudioLimit } from '@/server/budget';
import { jobOf, startJob, type Task } from '@/server/claude';
import { setOwnTarget, setTarget } from '@/server/creatives';
import { linkCrm, unlinkCrm } from '@/server/crm';
import { describeScene } from '@/server/describe';
import { databaseCode, UserError } from '@/server/errors';
import { createIdea, deleteIdea, updateIdea } from '@/server/ideas';
import type { Workspace } from '@/server/schema';
import {
  deleteProductPhoto,
  judgeScript,
  launchScript,
  REDRAWS,
  type Redraw,
  redrawFrame,
  requireWords,
  updateScript,
} from '@/server/scripts';
import {
  addScene,
  cutProduct,
  deleteProduct,
  deleteScene,
  deleteShot,
  describeAgain,
  dropBroken,
  judgeShot,
  orderClip,
  orderScenes,
  orderTall,
  repeatShot,
  retryShots,
  saveAd,
  stopShots,
  updateProduct,
} from '@/server/studio';
import { decideTrial, saveTerms } from '@/server/trials';
import { createWorkspace, findWorkspace } from '@/server/workspaces';

/** Помилку повертаємо значенням: у робочій збірці текст винятку до браузера не доходить. */
type Outcome<T = unknown> = { ok: true; value: T } | { ok: false; error: string };

async function run<T>(
  slug: string,
  work: (workspace: Workspace) => Promise<T>,
): Promise<Outcome<T>> {
  const workspace = await findWorkspace(z.string().parse(slug));
  if (!workspace) return { ok: false, error: 'Такого простору немає.' };
  try {
    const value = await work(workspace);
    refresh();
    return { ok: true, value };
  } catch (error) {
    if (error instanceof UserError) return { ok: false, error: error.message };
    if (error instanceof z.ZodError) {
      return { ok: false, error: error.issues[0]?.message ?? 'Перевір введене.' };
    }
    const code = databaseCode(error);
    if (code === '23505') return { ok: false, error: 'Така реклама вже є на дошці.' };
    if (code === '23514') return { ok: false, error: 'Дати суперечать одна одній.' };
    console.error(error);
    return { ok: false, error: 'Не вдалося зберегти. Спробуй ще раз.' };
  }
}

const number = z.number().int().positive();
const isoDate = z.iso.date();

export async function createWorkspaceAction(
  _: string | null,
  form: FormData,
): Promise<string | null> {
  const name = z.string().trim().min(2).max(60).safeParse(form.get('name'));
  if (!name.success) return 'Назва має бути від 2 до 60 символів.';
  const address = String(form.get('site') ?? '').trim();
  const site = parseSite(address);
  if (address && !site) return `«${address}» не підходить. ${SITE_EXPECTED}`;
  const country = z
    .string()
    .regex(/^[A-Z]{2}$/)
    .catch('UA')
    .parse(form.get('country'));

  const workspace = await createWorkspace({ name: name.data, country });
  if (site) await addBrand(workspace.id, site, { kind: 'own', name: name.data });
  redirect(`/${workspace.slug}/competitors`);
}

export type AddedSites = {
  added: string[];
  existed: string[];
  /** Не підійшло: повертаємо, щоб можна було виправити. */
  rejected: string[];
  /** Додано, але головну сторінку прочитати не вдалося. */
  warnings: string[];
};

const SITES_AT_ONCE = 30;

export async function addBrandsAction(slug: string, input: string, kind: 'own' | 'competitor') {
  return run(slug, async (workspace): Promise<AddedSites> => {
    const { sites, rejected } = parseSites(z.string().max(4000).parse(input));
    if (sites.length > SITES_AT_ONCE) {
      throw new UserError(`За один раз можна додати до ${SITES_AT_ONCE} адрес.`);
    }
    const added: string[] = [];
    const existed = new Set<string>();
    const warnings: string[] = [];
    const add = async (site: Site) => {
      const outcome = await addBrand(workspace.id, site, {
        kind: z.enum(['own', 'competitor']).parse(kind),
      });
      const { name } = outcome.brand;
      if (outcome.status === 'exists') existed.add(name);
      else {
        added.push(name);
        if (outcome.warning) warnings.push(`${name}: ${outcome.warning}`);
      }
    };
    // Соцмережі після сайтів: сайт міг уже привести той самий бренд із цією сторінкою.
    await Promise.all(sites.filter((site) => 'domain' in site).map(add));
    for (const page of sites.filter((site) => 'profile' in site)) await add(page);
    return {
      added,
      existed: [...existed].filter((name) => !added.includes(name)),
      rejected,
      warnings,
    };
  });
}

/** Рекламодавців, яких Claude прочитав на знімках, робить конкурентами. */
export async function adoptAdvertisersAction(slug: string, names: string[]) {
  return run(slug, (workspace) =>
    adoptAdvertisers(
      workspace.id,
      z.array(z.string().trim().min(1).max(120)).min(1).max(100).parse(names),
    ),
  );
}

export async function updateBrandAction(
  slug: string,
  id: string,
  input: { name: string; site: string; metaLibrary: string },
) {
  return run(slug, async (workspace) => {
    const name = z
      .string()
      .trim()
      .min(1, 'Назва не може бути порожньою.')
      .max(80)
      .parse(input.name);
    const site = z.string().trim().max(300).parse(input.site);
    const domain = site ? normalizeDomain(site) : null;
    if (site && !domain) throw new UserError(`«${site}» не схоже на адресу сайту.`);
    const reference = z.string().trim().max(2000).parse(input.metaLibrary);
    const metaPageId = /^\d{5,20}$/.test(reference)
      ? reference
      : (parseAdLink(reference)?.pageId ?? null);
    if (reference && !metaPageId) {
      throw new UserError('У посиланні немає номера сторінки (view_all_page_id).');
    }
    return updateBrand(workspace.id, z.uuid().parse(id), { name, domain, metaPageId });
  });
}

export async function deleteBrandAction(slug: string, id: string) {
  return run(slug, (workspace) => deleteBrand(workspace.id, z.uuid().parse(id)));
}

export async function markReviewedAction(slug: string, id: string) {
  return run(slug, (workspace) => markReviewed(workspace.id, z.uuid().parse(id)));
}

export async function addLinkAction(slug: string, text: string, brandId: string | null) {
  return run(slug, (workspace) => {
    const link = parseAdLink(z.string().max(2000).parse(text));
    if (!link) throw new UserError('Це не схоже на посилання.');
    if (link.pageId && !link.externalId) {
      throw new UserError(
        'Це сторінка бренду в бібліотеці, а не одна реклама. Додай її в налаштуваннях конкурента.',
      );
    }
    return createAd(workspace.id, {
      source: link.source,
      link: link.link,
      externalId: link.externalId,
      brandId: z.uuid().nullable().parse(brandId),
    });
  });
}

const adChanges = z
  .object({
    brandId: z.uuid().nullable(),
    startedAt: isoDate.nullable(),
    link: z.string().trim().max(2000),
    copyText: z.string().max(5000),
    note: z.string().max(2000),
    starred: z.boolean(),
    running: z.boolean(),
  })
  .partial()
  .strict();

export async function updateAdAction(slug: string, no: number, input: z.input<typeof adChanges>) {
  return run(slug, async (workspace) => {
    const { running, link, ...changes } = adChanges.parse(input);
    if (changes.startedAt && changes.startedAt > today()) {
      throw new UserError('Дата початку не може бути в майбутньому.');
    }
    const parsed = link ? parseAdLink(link) : null;
    if (link && !parsed) throw new UserError('Це не схоже на посилання.');
    await updateAd(workspace.id, number.parse(no), {
      ...changes,
      ...(link !== undefined && {
        link: parsed?.link ?? null,
        ...(parsed && { source: parsed.source, externalId: parsed.externalId }),
      }),
      ...(running === true && { lastSeenAt: today(), endedAt: null }),
      ...(running === false && { endedAt: today() }),
    });
  });
}

export async function setTagAction(
  slug: string,
  no: number,
  dimension: string,
  value: string | null,
) {
  return run(slug, async (workspace) => {
    if (!isDimension(dimension)) throw new UserError('Такої ознаки немає в словнику.');
    await setTag(workspace.id, number.parse(no), dimension, z.string().nullable().parse(value));
  });
}

export async function deleteAdAction(slug: string, no: number) {
  return run(slug, (workspace) => deleteAd(workspace.id, number.parse(no)));
}

export async function deleteMediaAction(slug: string, id: string) {
  return run(slug, (workspace) => deleteMedia(workspace.id, z.uuid().parse(id)));
}

const newIdea = ideaSchema.partial().required({ title: true });

export async function createIdeaAction(
  slug: string,
  input: z.input<typeof newIdea>,
  adNos: number[],
) {
  return run(slug, (workspace) =>
    createIdea(workspace.id, ideaSchema.parse(newIdea.parse(input)), {
      adNos: z.array(number).max(12).parse(adNos),
      author: 'person',
    }),
  );
}

const ideaChanges = ideaSchema
  .extend({
    title: z.string().trim().min(3, 'Назва ідеї коротша за 3 символи.').max(120),
    status: z.enum(Object.keys(IDEA_STATUSES) as [keyof typeof IDEA_STATUSES]),
  })
  .partial();

export async function updateIdeaAction(
  slug: string,
  no: number,
  input: z.input<typeof ideaChanges>,
) {
  return run(slug, async (workspace) => {
    // partial() лишає значення за замовчуванням: беремо тільки передані поля.
    const parsed = ideaChanges.parse(input);
    const changes = Object.fromEntries(Object.entries(parsed).filter(([name]) => name in input));
    await updateIdea(workspace.id, number.parse(no), changes);
  });
}

export async function deleteIdeaAction(slug: string, no: number) {
  return run(slug, (workspace) => deleteIdea(workspace.id, number.parse(no)));
}

const thisApp = async () => `http://${(await headers()).get('host')}`;

export async function startJobAction(slug: string, task: Exclude<Task, 'scripts'>) {
  return run(slug, async (workspace) => {
    const known = z.enum(['analyze', 'ideas', 'collect', 'sync']).parse(task);
    await startJob(workspace, known, await thisApp());
  });
}

/** Доручає Claude написати сценарії для товару. Без опису й ціни йому нема на що спертися. */
export async function writeScriptsAction(slug: string, order: ScriptsOrder) {
  return run(slug, async (workspace) => {
    const wanted = scriptsOrderSchema.parse(order);
    await requireWords(workspace.id, wanted.product);
    await startJob(workspace, 'scripts', await thisApp(), wanted);
  });
}

/** Питає Meta через Claude, тож відповідь іде секунд двадцять. */
export async function listMetaAccountsAction(slug: string) {
  return run(slug, () =>
    listMetaAccounts().catch((error: Error) => {
      throw new UserError(error.message);
    }),
  );
}

const metaAccount = z.object({
  id: z.string().regex(/^\d{5,20}$/),
  name: z.string().trim().min(1).max(200),
  currency: z.string().regex(/^[A-Z]{3}$/),
});

/** Підключає кабінет і одразу береться його читати. */
export async function linkAccountAction(slug: string, input: z.input<typeof metaAccount>) {
  return run(slug, async (workspace) => {
    await linkAccount(workspace.id, metaAccount.parse(input));
    await startJob(workspace, 'sync', await thisApp());
  });
}

/** Посеред читання джерела не міняємо: старі цифри змішалися б із новими. */
function mustBeIdle(workspace: Workspace) {
  if (jobOf(workspace.id)?.status === 'running') {
    throw new UserError('Зачекай, доки Claude закінчить, і спробуй ще раз.');
  }
}

export async function unlinkAccountAction(slug: string, id: string) {
  return run(slug, async (workspace) => {
    mustBeIdle(workspace);
    await unlinkAccount(workspace.id, z.uuid().parse(id));
  });
}

const crmSettings = z.object({
  connector: z.string().trim().min(1, 'Впиши назву конектора, як на claude.ai.').max(80),
  tool: z
    .string()
    .trim()
    .regex(/^[\w-]{1,64}$/, 'Інструмент це одне слово латиницею, наприклад run_sql.'),
  query: z
    .string()
    .max(20_000, 'Запит задовгий: конектори приймають до 20 000 символів.')
    .transform((text) => text.trim().replace(/;$/, ''))
    .refine(isReading, 'Запит має лише читати: один select, без змін у CRM.'),
});

/** Підключає CRM або міняє запит до неї й одразу перечитує замовлення. */
export async function linkCrmAction(slug: string, input: z.input<typeof crmSettings>) {
  return run(slug, async (workspace) => {
    mustBeIdle(workspace);
    await linkCrm(workspace.id, crmSettings.parse(input));
    await startJob(workspace, 'sync', await thisApp());
  });
}

export async function unlinkCrmAction(slug: string) {
  return run(slug, async (workspace) => {
    mustBeIdle(workspace);
    await unlinkCrm(workspace.id);
  });
}

/** Порожнє поле означає, що суми немає. */
function moneyFrom(text: string, name: string, least = 0.01): number | null {
  if (!text.trim()) return null;
  const sum = parseMoney(z.string().max(40).parse(text));
  if (sum === null || sum < least) {
    throw new UserError(`${name} це сума, наприклад 15 або 12,50.`);
  }
  return sum;
}

export async function setTargetAction(slug: string, accountId: string, text: string) {
  return run(slug, (workspace) =>
    setTarget(workspace.id, z.uuid().parse(accountId), moneyFrom(text, 'Ціль')),
  );
}

export async function setOwnTargetAction(slug: string, no: number, text: string) {
  return run(slug, (workspace) =>
    setOwnTarget(workspace.id, number.parse(no), moneyFrom(text, 'Ціль')),
  );
}

const termsInput = z.object({
  question: z
    .string()
    .trim()
    .min(1, 'Впиши, що перевіряємо.')
    .max(300, 'Питання задовге: до 300 знаків.'),
  target: z.string(),
  budget: z.string(),
  currency: z.string().length(3),
});

export async function saveTermsAction(
  slug: string,
  ideaNo: number,
  input: z.input<typeof termsInput>,
) {
  return run(slug, async (workspace) => {
    const { question, currency, ...sums } = termsInput.parse(input);
    const target = moneyFrom(sums.target, 'Ціна одного продажу');
    const budget = moneyFrom(sums.budget, 'Бюджет тесту');
    if (target === null || budget === null) {
      throw new UserError('Впиши обидві суми: за один продаж і на весь тест.');
    }
    await saveTerms(workspace.id, number.parse(ideaNo), { question, target, budget, currency });
  });
}

export async function decideTrialAction(
  slug: string,
  ideaNo: number,
  outcome: TrialOutcome | null,
) {
  return run(slug, (workspace) => {
    const decision = z
      .enum(Object.keys(OUTCOMES) as [TrialOutcome])
      .nullable()
      .parse(outcome);
    return decideTrial(workspace.id, number.parse(ideaNo), decision);
  });
}

/** Нуль теж ліміт: студія не малюватиме нічого. */
export async function setStudioLimitAction(slug: string, text: string) {
  return run(slug, (workspace) => setStudioLimit(workspace.id, moneyFrom(text, 'Ліміт', 0)));
}

const productChanges = z
  .object({
    name: z.string().trim().min(1, 'Впиши назву товару.').max(80),
    phrase: phraseSchema,
    seeThrough: z.boolean(),
    price: z.string().trim().max(40, 'Ціна задовга: до 40 знаків.'),
    link: z.union(
      [z.literal(''), z.url({ protocol: /^https?$/ }).max(500)],
      'Потрібна повна адреса сторінки, наприклад https://shop.example/tovar.',
    ),
    about: z.string().trim().max(6000, 'Опис задовгий: до 6000 знаків.'),
    rules: z.enum(Object.keys(RULES) as [RulesKey]),
  })
  .partial()
  .strict();

export async function updateProductAction(
  slug: string,
  id: string,
  input: z.input<typeof productChanges>,
) {
  return run(slug, (workspace) =>
    updateProduct(workspace.id, z.uuid().parse(id), productChanges.parse(input)),
  );
}

/** Claude дивиться на фото, тож відповідь іде кілька секунд. */
export async function describeProductAction(slug: string, id: string) {
  return run(slug, (workspace) => describeAgain(workspace.id, z.uuid().parse(id)));
}

export async function cutProductAction(slug: string, id: string) {
  return run(slug, (workspace) => cutProduct(workspace.id, z.uuid().parse(id)));
}

export async function deleteProductAction(slug: string, id: string) {
  return run(slug, (workspace) => deleteProduct(workspace.id, z.uuid().parse(id)));
}

export async function deleteProductPhotoAction(slug: string, id: string) {
  return run(slug, (workspace) => deleteProductPhoto(workspace.id, z.uuid().parse(id)));
}

const scriptVerdict = z.discriminatedUnion('verdict', [
  z.object({ verdict: z.enum(['chosen']).nullable(), reason: z.null() }),
  z.object({
    verdict: z.literal('rejected'),
    reason: z.enum(Object.keys(SCRIPT_REASONS) as [ScriptReason]),
  }),
]);

export async function judgeScriptAction(
  slug: string,
  id: string,
  input: z.input<typeof scriptVerdict>,
) {
  return run(slug, (workspace) =>
    judgeScript(workspace.id, z.uuid().parse(id), scriptVerdict.parse(input)),
  );
}

const frame = z.number().int().min(0).max(5);
const scriptChanges = z
  .object({
    shot: z.object({
      index: frame,
      text: captionSchema.optional(),
      voice: voiceSchema.optional(),
    }),
    ad: scriptSchema.shape.ad,
  })
  .partial()
  .strict();

export async function updateScriptAction(
  slug: string,
  id: string,
  input: z.input<typeof scriptChanges>,
) {
  return run(slug, (workspace) =>
    updateScript(workspace.id, z.uuid().parse(id), scriptChanges.parse(input)),
  );
}

export async function launchScriptAction(slug: string, id: string, batch: string) {
  return run(slug, (workspace) =>
    launchScript(workspace.id, z.uuid().parse(id), batchSchema.parse(batch)),
  );
}

export async function redrawFrameAction(
  slug: string,
  id: string,
  index: number,
  from: Redraw,
  batch: string,
) {
  return run(slug, (workspace) =>
    redrawFrame(
      ...([workspace.id, z.uuid().parse(id), frame.parse(index)] as const),
      ...([batchSchema.parse(batch), z.enum(REDRAWS).parse(from)] as const),
    ),
  );
}

/** Складає сцену з побажання через Claude і зберігає її поруч із готовими. */
export async function addSceneAction(slug: string, wish: string) {
  return run(slug, async (workspace) => {
    const text = z
      .string()
      .trim()
      .min(5, 'Опиши місце хоча б кількома словами.')
      .max(1500)
      .parse(wish);
    return addScene(workspace.id, await describeScene(text));
  });
}

export async function deleteSceneAction(slug: string, id: string) {
  return run(slug, (workspace) => deleteScene(workspace.id, z.uuid().parse(id)));
}

const count = z.number().int().min(1).max(4);

const sceneOrder = z.object({
  batch: batchSchema,
  productId: z.uuid('Обери товар.'),
  scene: z.string().min(1, 'Обери сцену.').max(40),
  formats: z.array(z.enum(FIRST_FORMATS)).min(1, 'Обери хоча б один формат.'),
  count,
  ideaNo: number.nullable(),
});

export async function orderScenesAction(slug: string, input: z.input<typeof sceneOrder>) {
  return run(slug, (workspace) => orderScenes(workspace.id, sceneOrder.parse(input)));
}

const nextOrder = z.object({ batch: batchSchema, parentId: z.uuid(), count });

export async function orderTallAction(slug: string, input: z.input<typeof nextOrder>) {
  return run(slug, (workspace) => orderTall(workspace.id, nextOrder.parse(input)));
}

const clipOrder = nextOrder.extend({
  camera: z.enum(Object.keys(CAMERAS) as [keyof typeof CAMERAS]),
});

export async function orderClipAction(slug: string, input: z.input<typeof clipOrder>) {
  return run(slug, (workspace) => orderClip(workspace.id, clipOrder.parse(input)));
}

export async function repeatShotAction(slug: string, id: string, batch: string) {
  return run(slug, (workspace) =>
    repeatShot(workspace.id, z.uuid().parse(id), batchSchema.parse(batch)),
  );
}

const shotIds = z.array(z.uuid()).min(1).max(100);

export async function retryShotsAction(slug: string, ids: string[]) {
  return run(slug, (workspace) => retryShots(workspace.id, shotIds.parse(ids)));
}

/** Прибирає те, що не вийшло. */
export async function dropBrokenAction(slug: string, ids: string[]) {
  return run(slug, (workspace) => dropBroken(workspace.id, shotIds.parse(ids)));
}

/** Зупиняє все, що ще не готове, або лише один сценарій. */
export async function stopShotsAction(slug: string, scriptId?: string) {
  return run(slug, (workspace) => stopShots(workspace.id, z.uuid().optional().parse(scriptId)));
}

const verdict = z.discriminatedUnion('verdict', [
  z.object({ verdict: z.literal('accepted') }),
  z.object({
    verdict: z.literal('rejected'),
    reason: z.enum(Object.keys(REJECT_REASONS) as [RejectReason]),
  }),
  z.object({ verdict: z.null() }),
]);

export async function judgeShotAction(slug: string, id: string, input: z.input<typeof verdict>) {
  return run(slug, async (workspace) => {
    const decision = verdict.parse(input);
    const reason = decision.verdict === 'rejected' ? decision.reason : null;
    await judgeShot(workspace.id, z.uuid().parse(id), decision.verdict, reason);
  });
}

export async function deleteShotAction(slug: string, id: string) {
  return run(slug, (workspace) => deleteShot(workspace.id, z.uuid().parse(id)));
}

const adOrder = z.object({ batch: batchSchema, parentId: z.uuid(), text: adTextSchema });

export async function saveAdAction(slug: string, input: z.input<typeof adOrder>) {
  return run(slug, (workspace) => saveAd(workspace.id, adOrder.parse(input)));
}
