import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { awaitsAnalysis } from '@/domain/ad';
import { closingWords } from '@/domain/answer';
import { inParts } from '@/domain/parts';
import { plural } from '@/domain/time';
import { type Report, syncAccount } from './account';
import { listAds } from './ads';
import { listBrands } from './brands';
import { cliFolder, explain, readAnswer, runCli } from './cli';
import { QUESTIONS_PER_RUN } from './connector';
import { listAccounts } from './creatives';
import { crmOf, syncOrders } from './crm';
import { databaseCode } from './errors';
import { listIdeas } from './ideas';
import { askLibrary, saveLibrary } from './library';
import { analyzePrompt, ideasPrompt } from './prompts';
import type { Workspace } from './schema';

/**
 * Доручає роботу Claude Code: окремий ключ чи підписка не потрібні. Коли він читає чужу рекламу,
 * то бачить лише інструменти AdForge, без файлів, терміналу, інтернету та інших підключень, тож
 * напис на ній не змусить його зробити щось стороннє.
 * Для розгорнутого сервісу цей шлях не годиться: там розбір піде через API з власним ключем.
 */

export type Task = 'analyze' | 'ideas' | 'collect' | 'sync';

export type Job = {
  task: Task;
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
export async function startJob(workspace: Workspace, task: Task, origin: string): Promise<Job> {
  const current = jobOf(workspace.id);
  if (current?.status === 'running') return current;

  const total = {
    analyze: () => countNew(workspace.id),
    ideas: () => null,
    collect: async () => (await withPage(workspace.id)).length,
    sync: () => null,
  }[task];
  const job: Job = { task, status: 'running', done: 0, total: await total(), message: null };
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

  const summary = outcomes.filter(Boolean).join(' ');
  if (failed) throw new Error(summary);
  return summary;
}

const WORK = { analyze, ideas: suggest, collect, sync };

async function runClaude(prompt: string, tools: string[], origin: string): Promise<string> {
  const folder = await cliFolder();
  const config = path.join(folder, 'mcp.json');
  await writeFile(
    config,
    JSON.stringify({ mcpServers: { adforge: { type: 'http', url: `${origin}/mcp` } } }),
  );

  const args = [
    '--print',
    '--output-format',
    'json',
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
    tools.map((tool) => `mcp__adforge__${tool}`).join(','),
    '--permission-mode',
    'dontAsk',
  ];

  const { code, output, errors } = await runCli(args, { cwd: folder, input: prompt });
  const answer = readAnswer(output);
  if (code === 0 && answer && !answer.failed) return answer.text;
  throw new Error(explain(answer?.text || errors || output, code));
}
