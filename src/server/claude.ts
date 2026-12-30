import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { awaitsAnalysis } from '@/domain/ad';
import { closingWords } from '@/domain/answer';
import { ideaCode } from '@/domain/codes';
import { inParts } from '@/domain/parts';
import { SCRIPTS_AT_ONCE, type ScriptsOrder } from '@/domain/script';
import { plural } from '@/domain/time';
import { type Report, syncAccount } from './account';
import { listAds } from './ads';
import { listBrands } from './brands';
import { blocksOf, cliFolder, explain, readAnswer, runCli } from './cli';
import { QUESTIONS_PER_RUN } from './connector';
import { listAccounts } from './creatives';
import { crmOf, syncOrders } from './crm';
import { databaseCode } from './errors';
import { listIdeas } from './ideas';
import { askLibrary, saveLibrary } from './library';
import { analyzePrompt, ideasPrompt, scriptsPrompt } from './prompts';
import type { Workspace } from './schema';
import { markLaunched } from './trials';

/**
 * Доручає роботу Claude Code: окремий ключ чи підписка не потрібні. Коли він читає чужу рекламу,
 * то бачить лише інструменти AdForge, без файлів, терміналу, інтернету та інших підключень, тож
 * напис на ній не змусить його зробити щось стороннє.
 * Для розгорнутого сервісу цей шлях не годиться: там розбір піде через API з власним ключем.
 */

export type Task = 'analyze' | 'ideas' | 'collect' | 'sync' | 'scripts';

export type Job = {
  task: Task;
  /** Для чого пишуться сценарії. */
  scripts: ScriptsOrder | null;
  status: 'running' | 'done' | 'failed';
  /** Скільки реклам, ідей або брендів зроблено і скільки всього. null, якщо наперед невідомо. */
  done: number;
  total: number | null;
  /** Що саме робиться зараз, а наприкінці що вийшло або чому не вийшло. */
  message: string | null;
};

const TOOLS = {
  analyze: ['list_ads', 'get_ad', 'save_analysis'],
  ideas: [
    'list_brands',
    'get_insights',
    'get_results',
    'list_ideas',
    'list_ads',
    'get_ad',
    'add_idea',
  ],
  scripts: [
    'get_product',
    'list_brands',
    'get_results',
    'get_insights',
    'list_ads',
    'get_ad',
    'save_script',
  ],
};

const shared = globalThis as typeof globalThis & { adforgeJobs?: Map<string, Job> };
shared.adforgeJobs ??= new Map();
const jobs = shared.adforgeJobs;

export function jobOf(workspaceId: string): Job | null {
  return jobs.get(workspaceId) ?? null;
}

const countNew = async (workspaceId: string) =>
  (await listAds(workspaceId)).filter(awaitsAnalysis).length;

/** Точний список реклами Meta дає лише за номером сторінки. */
const withPage = async (workspaceId: string) =>
  (await listBrands(workspaceId)).flatMap((brand) =>
    brand.metaPageId ? { brand, pageId: brand.metaPageId } : [],
  );

/** Повертається одразу: хід роботи видно через jobOf, а результати через дані простору. */
export async function startJob(
  workspace: Workspace,
  task: Task,
  origin: string,
  order: ScriptsOrder | null = null,
): Promise<Job> {
  const current = jobOf(workspace.id);
  if (current?.status === 'running') return current;

  const total = {
    analyze: () => countNew(workspace.id),
    ideas: () => null,
    collect: async () => (await withPage(workspace.id)).length,
    sync: () => null,
    scripts: () => SCRIPTS_AT_ONCE,
  }[task];
  const job: Job = {
    ...{ task, scripts: order, status: 'running', done: 0, message: null },
    total: await total(),
  };
  jobs.set(workspace.id, job);

  WORK[task](workspace, job, origin).then(
    (message) => {
      job.status = 'done';
      job.message = message;
    },
    (error: unknown) => {
      job.status = 'failed';
      job.message = reasonOf(error);
    },
  );
  return job;
}

/** У тексті помилки бази стоїть увесь запит: людині він нічого не пояснить. */
function reasonOf(error: unknown): string {
  if (error instanceof Error && databaseCode(error) === undefined) return error.message;
  console.error(error);
  return 'Не вдалося зберегти. Спробуй ще раз.';
}

/** Розбирає всю нову рекламу частинами. Спиняється, коли черговий захід нічого не додав. */
async function analyze(workspace: Workspace, job: Job, origin: string): Promise<string> {
  let left = job.total ?? 0;
  while (left > 0) {
    const [before, doneBefore] = [left, job.done];
    const measure = async () => {
      left = await countNew(workspace.id);
      job.done = doneBefore + Math.max(0, before - left);
    };
    const watch = setInterval(() => measure().catch(() => {}), 2000);
    try {
      await runClaude(analyzePrompt(workspace.slug), TOOLS.analyze, origin);
    } finally {
      clearInterval(watch);
    }
    await measure();
    if (job.done > doneBefore) continue;
    if (job.done === 0) throw new Error('Claude відповів, але жодного розбору не зберіг.');
    return `Розібрано ${job.done}, пропущено ${left}.`;
  }
  return `Розібрано ${job.done}.`;
}

async function suggest(workspace: Workspace, job: Job, origin: string): Promise<string> {
  const before = (await listIdeas(workspace.id)).length;
  const answer = await runClaude(ideasPrompt(workspace.slug), TOOLS.ideas, origin);
  job.done = (await listIdeas(workspace.id)).length - before;
  const closing = closingWords(answer);
  if (job.done <= 0) throw new Error(closing || 'Claude не додав жодної ідеї. Спробуй ще раз.');
  return `Додано ${job.done} ${plural(job.done, 'ідею', 'ідеї', 'ідей')}. ${closing}`.trim();
}

/** Захід, у якому Claude за проханням із кнопки саме пише сценарії цього товару. */
export function writingFor(workspaceId: string, product: string): Job | null {
  const job = jobOf(workspaceId);
  return job?.status === 'running' && job.scripts?.product === product ? job : null;
}

async function write(workspace: Workspace, job: Job, origin: string): Promise<string> {
  if (!job.scripts) throw new Error('Обери товар, для якого писати сценарії.');
  job.message = 'Claude читає опис товару, твої цифри й рекламу на дошці.';
  const prompt = scriptsPrompt(workspace.slug, job.scripts);
  const onTool = (tool: string) => {
    if (tool === 'get_ad') job.message = 'Claude подивився рекламу й пише перший сценарій.';
  };
  const answer = await runClaude(prompt, TOOLS.scripts, origin, {
    flags: WRITER,
    onTool,
  }).catch((error: unknown) => {
    // Збережене лишається, навіть якщо захід обірвався на пів дорозі.
    if (job.done === 0) throw error;
    return `Готово ${job.done} із ${SCRIPTS_AT_ONCE}. Далі не вийшло: ${reasonOf(error)}`;
  });
  const closing = closingWords(answer);
  if (job.done === 0) {
    throw new Error(closing || 'Claude не зберіг жодного сценарію. Спробуй ще раз.');
  }
  return closing;
}

/** Питає Meta про кожен бренд, чию сторінку знаємо, і звіряє відповіді з дошкою. */
async function collect(workspace: Workspace, job: Job): Promise<string> {
  const known = await withPage(workspace.id);
  const silent: string[] = [];
  const partial: string[] = [];
  let added = 0;
  let gone = 0;
  for (const part of inParts(known, QUESTIONS_PER_RUN)) {
    const answers = await askLibrary(
      part.map(({ pageId }) => pageId),
      workspace.country,
    );
    for (const { brand, pageId } of part) {
      const library = answers.get(pageId);
      if (library) {
        const saved = await saveLibrary(workspace.id, brand, library);
        added += saved.added;
        gone += saved.gone;
        if (!library.complete) partial.push(brand.name);
      } else silent.push(brand.name);
      job.done += 1;
    }
  }
  return [
    added > 0
      ? `Додано ${added} ${plural(added, 'нову рекламу', 'нові реклами', 'нових реклам')}.`
      : 'Нової реклами немає.',
    gone > 0 && `Більше не крутиться: ${gone}.`,
    partial.length > 0 &&
      `Не весь список: ${partial.join(', ')}. Meta віддає лише 50 найновіших оголошень сторінки.`,
    silent.length > 0 && `Meta не відповіла про ${silent.join(', ')}. Спробуй ще раз.`,
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * Перечитує всі підключені кабінети, а потім замовлення, які вони привели. Валюти в кабінетах
 * можуть бути різні, тож підсумок у кожного свій.
 */
async function sync(workspace: Workspace, job: Job): Promise<string> {
  const accounts = await listAccounts(workspace.id);
  if (accounts.length === 0) throw new Error('Спершу підключи кабінет на сторінці «Креативи».');
  const report: Report = (message, done, total) => {
    Object.assign(job, { message, done, total });
  };
  const outcomes: (string | null)[] = [];
  let failed = false;
  // Закритий доступ до одного кабінету чи CRM не має спиняти решту.
  const attempt = (work: Promise<string | null>) =>
    work.catch((error: unknown) => {
      failed = true;
      return reasonOf(error);
    });
  for (const account of accounts) {
    const outcome = await attempt(syncAccount(workspace, account, report));
    outcomes.push(accounts.length > 1 ? `${account.name}: ${outcome}` : outcome);
  }
  const crm = await crmOf(workspace.id);
  if (crm) outcomes.push(await attempt(syncOrders(workspace, crm, report)));
  const launched = await markLaunched(workspace.id);
  if (launched.length > 0)
    outcomes.push(`Упізнано за кодом: ${launched.map(ideaCode).join(', ')}.`);

  const summary = outcomes.filter(Boolean).join(' ');
  if (failed) throw new Error(summary);
  return summary;
}

const WORK = { analyze, ideas: suggest, collect, sync, scripts: write };

const SERVER = 'mcp__adforge__';

/**
 * Хто пише сценарії. Без цього модель обирає сама програма Claude Code, а давно не оновлена бере
 * стару: на ній сценарії не встигли й за 20 хвилин, а ця пише перший приблизно за хвилину.
 */
const WRITER = ['--model', 'claude-opus-5-6', '--effort', 'medium'];

type RunOptions = { flags?: string[]; onTool?: (tool: string) => void };

async function runClaude(
  prompt: string,
  tools: string[],
  origin: string,
  { flags = [], onTool = () => {} }: RunOptions = {},
): Promise<string> {
  const folder = await cliFolder();
  const config = path.join(folder, 'mcp.json');
  await writeFile(
    config,
    JSON.stringify({ mcpServers: { adforge: { type: 'http', url: `${origin}/mcp` } } }),
  );

  const args = [
    '--print',
    '--verbose',
    '--output-format',
    'stream-json',
    '--no-session-persistence',
    '--disable-slash-commands',
    '--setting-sources',
    'local',
    '--strict-mcp-config',
    '--mcp-config',
    config,
    '--tools',
    '',
    '--allowedTools',
    tools.map((tool) => SERVER + tool).join(','),
    '--permission-mode',
    'dontAsk',
    ...flags,
  ];

  const { code, output, errors } = await runCli(args, {
    cwd: folder,
    input: prompt,
    onLine: (line) => {
      for (const block of blocksOf(line)) {
        if (block.type === 'tool_use') onTool(block.name.replace(SERVER, ''));
      }
      return false;
    },
  });
  const last = output.trimEnd().split('\n').at(-1) ?? '';
  const answer = readAnswer(last);
  if (code === 0 && answer && !answer.failed) return answer.text;
  throw new Error(explain(answer?.text || errors || last, code));
}
