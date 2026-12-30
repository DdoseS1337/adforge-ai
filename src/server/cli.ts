import { type ChildProcess, spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

/** Запуск Claude Code, який уже стоїть і авторизований на цьому компʼютері. */

const TIME_LIMIT_MS = 20 * 60_000;
/** Так у помилках позначено запуск, який ми спинили самі. */
const LATE = 'adforge: час вийшов';

/** Якщо сам застосунок запущено з Claude Code, вкладений запуск треба від нього відвʼязати. */
const INHERITED = [
  'CLAUDECODE',
  'CLAUDE_CODE_ENTRYPOINT',
  'CLAUDE_CODE_SSE_PORT',
  // Ця змінна сильніша за --effort.
  'CLAUDE_CODE_EFFORT_LEVEL',
];

type CliOptions = {
  cwd?: string;
  input?: string;
  timeout?: number;
  env?: Record<string, string>;
  /** Отримує кожен рядок відповіді, щойно він прийшов. true: решти можна не чекати. */
  onLine?: (line: string) => boolean;
};

type CliResult = { code: number | null; output: string; errors: string };

/** Власна тека для запусків, щоб Claude Code не читав файлів проєкту. */
export async function cliFolder(): Promise<string> {
  const folder = path.join(os.tmpdir(), 'adforge-claude');
  await mkdir(folder, { recursive: true });
  return folder;
}

export async function runCli(
  args: string[],
  { cwd, input = '', timeout = TIME_LIMIT_MS, env: extra, onLine }: CliOptions = {},
): Promise<CliResult> {
  const env = { ...process.env, ...extra };
  for (const name of INHERITED) delete env[name];
  const options = { cwd, env, windowsHide: true } as const;
  // На Windows claude це .cmd, його запускає лише оболонка. Аргументи сталі, текст іде через stdin.
  const child =
    process.platform === 'win32'
      ? spawn(['claude', ...args.map((arg) => `"${arg}"`)].join(' '), { ...options, shell: true })
      : spawn('claude', args, options);

  let output = '';
  let errors = '';
  let unread = 0;
  let listen = onLine;
  child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
    output += chunk;
    while (listen && output.includes('\n', unread)) {
      const end = output.indexOf('\n', unread);
      const line = output.slice(unread, end);
      unread = end + 1;
      if (listen(line)) {
        listen = undefined;
        stop(child);
      }
    }
  });
  child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
    errors += chunk;
  });
  child.stdin.on('error', () => {});
  child.stdin.end(input);

  const timer = setTimeout(() => {
    errors += LATE;
    stop(child);
  }, timeout);
  const code = await new Promise<number | null>((resolve) => {
    child.on('error', () => resolve(127));
    child.on('close', resolve);
  });
  clearTimeout(timer);
  return { code, output, errors };
}

/** На Windows треба зупинити й процес, який запустила оболонка, а не лише її саму. */
function stop(child: ChildProcess) {
  if (process.platform === 'win32' && child.pid) {
    spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true });
  } else {
    child.kill();
  }
}

export type Content = string | { text?: string }[];

type StreamBlock =
  | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> }
  | { type: 'tool_result'; tool_use_id: string; content: Content }
  | { type: 'text' | 'thinking' };

/** Що сталося в одному рядку stream-json: виклики інструментів, їхні відповіді, слова моделі. */
export function blocksOf(line: string): StreamBlock[] {
  try {
    const content = JSON.parse(line).message?.content;
    return Array.isArray(content) ? content : [];
  } catch {
    return [];
  }
}

/** Читає підсумок запуску: увесь вивід у форматі json або останній рядок у stream-json. */
export function readAnswer(output: string): { text: string; failed: boolean } | null {
  try {
    const { type, result, is_error } = JSON.parse(output) as Record<string, unknown>;
    if (type !== 'result') return null;
    return { text: typeof result === 'string' ? result : '', failed: is_error === true };
  } catch {
    return null;
  }
}

/** Чи готовий Claude Code до роботи. Нічого не витрачає: лише питає про стан входу. */
export async function checkClaude(): Promise<{ ready: boolean; message: string }> {
  const { code, output, errors } = await runCli(['auth', 'status'], { timeout: 15_000 });
  try {
    const status = JSON.parse(output) as { loggedIn?: unknown };
    if (status.loggedIn === true)
      return { ready: true, message: 'Claude Code знайдено, вхід виконано.' };
    return { ready: false, message: explain('login', code) };
  } catch {
    return { ready: false, message: explain(errors || output, code) };
  }
}

/** Пояснює людині, чому Claude Code не впорався. */
export function explain(details: string, code: number | null): string {
  if (code === 127 || code === 9009 || /not recognized|not found|ENOENT/i.test(details)) {
    return 'Не знайшов Claude Code на цьому компʼютері. Встанови його або підключи Claude вручну: сторінка «Підключити Claude».';
  }
  if (details.includes(LATE)) return 'Claude не вклався в час. Спробуй ще раз.';
  if (/version_too_old|or newer is required/i.test(details)) {
    return 'Claude Code на цьому компʼютері застарілий. Відкрий термінал, виконай claude update і спробуй ще раз.';
  }
  if (/login|api key|unauthorized|authentication|oauth/i.test(details)) {
    return 'Claude Code просить увійти. Відкрий термінал, запусти claude і введи /login.';
  }
  if (/limit|quota|credit/i.test(details)) {
    return `Вичерпано ліміт Claude: ${details.slice(0, 160)}`;
  }
  return `Claude не завершив роботу: ${details.trim().slice(0, 240) || `код ${code}`}`;
}
