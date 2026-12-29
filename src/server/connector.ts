import { readFile, rm, rmdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { inParts } from '@/domain/parts';
import { cliFolder, explain, readAnswer, runCli } from './cli';
import { courierPrompt } from './prompts';

/**
 * Запитання до конектора, підключеного на claude.ai. Доступ до нього є в Claude, а не в
 * застосунку, тож Claude тут лише посередник: параметри складає застосунок, відповіді читає з
 * потоку сам і спиняє Claude на останній, тому модель нічого не переписує й не рахує.
 */
export type Connector = {
  /** Як його названо на claude.ai. */
  title: string;
  /** Як назвати його людині: «Meta не відповіла». */
  name: string;
  /** Що дописати до кожного виклику одного запуску. */
  stamp?: () => Record<string, unknown>;
  /** Параметри, які модель може додати сама: на відповідь вони не впливають. */
  harmless?: ReadonlySet<string>;
};

export type Question<T, Tool extends string = string> = {
  tool: Tool;
  input: Record<string, unknown>;
  /** Розбирає відповідь. null, якщо це щось інше: тоді питаємо ще раз. */
  read: (text: string) => T | null;
};

export type Answers<Questions extends readonly Question<unknown>[]> = {
  -readonly [Index in keyof Questions]: Questions[Index] extends Question<infer T>
    ? T | null
    : never;
};

/** Більше запитів за один запуск модель може викликати не всі. */
export const QUESTIONS_PER_RUN = 10;
const ATTEMPTS = 2;
const TIME_LIMIT_MS = 4 * 60_000;

/**
 * Ставить усі запитання й повертає відповіді в тому самому порядку. null: конектор не відповів
 * навіть з другої спроби. Помилку кидаємо, лише коли не прийшло нічого: інакше пропало б уже
 * прочитане.
 */
export async function askConnector<const Questions extends readonly Question<unknown>[]>(
  connector: Connector,
  questions: Questions,
): Promise<Answers<Questions>> {
  const answers: unknown[] = questions.map(() => null);
  let waiting = questions.map((question, index) => ({ question, index }));
  let reason = '';
  for (let attempt = 0; attempt < ATTEMPTS && waiting.length > 0; attempt++) {
    for (const part of inParts(waiting, QUESTIONS_PER_RUN)) {
      const { texts, failure } = await ask(
        connector,
        part.map(({ question }) => question),
      );
      for (const [place, { question, index }] of part.entries()) {
        const text = texts[place] ?? null;
        if (text === null) continue;
        answers[index] = question.read(text);
        if (answers[index] === null) reason = text;
      }
      if (!failure) continue;
      // Без входу чи конектора питати далі марно.
      if (answers.every((answer) => answer === null)) throw new Error(failure);
      return answers as Answers<Questions>;
    }
    waiting = waiting.filter(({ index }) => answers[index] === null);
  }
  if (questions.length > 0 && waiting.length === questions.length) {
    const said = reason.slice(0, 200).trim();
    throw new Error(
      said
        ? `Замість даних ${connector.name} відповіла: «${said}».`
        : `${connector.name} не відповіла. Спробуй ще раз.`,
    );
  }
  return answers as Answers<Questions>;
}

/**
 * Так Claude Code перейменовує конектор: усе, крім латиниці, цифр, «_» і «-», стає «_». Назва йде
 * в командний рядок, тож зайвих знаків тут не має бути ще й тому.
 */
const serverOf = ({ title }: Connector) =>
  `claude_ai_${title}`.replace(/[^A-Za-z0-9-]+/g, '_').replace(/_$/, '');

const plainName = (tool: string) => tool.replace(/[^\w-]/g, '_');

type Content = string | { text?: string }[];

const textOf = (content: Content) =>
  typeof content === 'string' ? content : content.map((part) => part.text ?? '').join('');

type StreamBlock =
  | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> }
  | { type: 'tool_result'; tool_use_id: string; content: Content }
  | { type: 'text' | 'thinking' };

function blocksOf(line: string): StreamBlock[] {
  try {
    const content = JSON.parse(line).message?.content;
    return Array.isArray(content) ? content : [];
  } catch {
    return [];
  }
}

/** Чи модель передала саме ці параметри: зайвий фільтр або інша дата змінили б відповідь. */
function isSame(
  sent: Record<string, unknown>,
  asked: Record<string, unknown>,
  harmless: Connector['harmless'],
) {
  const extra = Object.keys(sent).filter((name) => !(name in asked));
  return (
    extra.every((name) => harmless?.has(name)) &&
    Object.entries(asked).every(([name, value]) => isDeepStrictEqual(sent[name], value))
  );
}

/** Один запуск. failure: Claude не дійшов до конектора взагалі, і друга спроба нічого не змінить. */
async function ask(connector: Connector, questions: Question<unknown>[]) {
  const server = serverOf(connector);
  const names = questions.map(({ tool }) => `mcp__${server}__${plainName(tool)}`);
  const calls = new Map<string, number>();
  const raw = new Map<number, { id: string; text: string }>();

  const stamp = connector.stamp?.() ?? {};
  const { code, output, errors } = await runCli(
    [
      '--print',
      '--verbose',
      '--output-format',
      'stream-json',
      '--no-session-persistence',
      '--disable-slash-commands',
      // Конектори видно лише разом із налаштуваннями користувача.
      '--setting-sources',
      'user',
      '--model',
      'sonnet',
      '--max-turns',
      '8',
      '--tools',
      'ToolSearch',
      '--allowedTools',
      ['ToolSearch', ...new Set(names)].join(','),
      '--permission-mode',
      'dontAsk',
    ],
    {
      cwd: await cliFolder(),
      input: courierPrompt(
        connector.name,
        questions.map(({ input }, index) => ({
          tool: names[index] ?? '',
          input: { ...input, ...stamp },
        })),
      ),
      timeout: TIME_LIMIT_MS,
      env: { MAX_MCP_OUTPUT_TOKENS: '1000000' },
      onLine: (line) => {
        for (const block of blocksOf(line)) {
          if (block.type === 'tool_use') {
            const index = questions.findIndex(
              ({ input }, place) =>
                !raw.has(place) &&
                block.name === names[place] &&
                isSame(block.input, input, connector.harmless),
            );
            if (index !== -1) calls.set(block.id, index);
          }
          if (block.type === 'tool_result') {
            const index = calls.get(block.tool_use_id);
            if (index === undefined) continue;
            raw.set(index, { id: block.tool_use_id, text: textOf(block.content) });
          }
        }
        return raw.size === questions.length;
      },
    },
  );

  const texts = await Promise.all(
    questions.map(async (_, index) => {
      const answer = raw.get(index);
      return answer ? unfold(server, answer.id, answer.text) : null;
    }),
  );
  return { texts, failure: raw.size > 0 ? null : failureOf(connector, output, errors, code) };
}

/** Чому не прийшло жодної відповіді. */
function failureOf(
  { title }: Connector,
  output: string,
  errors: string,
  code: number | null,
): string {
  const end = readAnswer(output.trimEnd().split('\n').at(-1) ?? '');
  if (!end || (end.failed && end.text)) return explain(end?.text || errors, code);
  return `Claude не бачить конектора «${title}». Перевір на claude.ai, у Settings, Connectors, чи його підключено.`;
}

/** Так Claude Code пише, що відповідь задовга для потоку й лежить у файлі. */
const SAVED =
  /^(?:<persisted-output>|Error: result \()[\s\S]{0,300}?saved to:? (.+?\.(?:txt|json))[.\s]/;

/**
 * Довгу відповідь дочитуємо з файла. Беремо лише файл цього самого виклику в теці Claude і одразу
 * прибираємо: там дані рекламного кабінету або CRM.
 */
async function unfold(server: string, id: string, text: string): Promise<string> {
  const file = text.match(SAVED)?.[1];
  if (!file) return text;
  const home = process.env.CLAUDE_CONFIG_DIR ?? path.join(os.homedir(), '.claude');
  const inside = path.relative(path.join(home, 'projects'), file);
  const { name, ext, dir: folder } = path.parse(file);
  const ours = name === id || (name.startsWith(`mcp-${server}-`) && /-\d+$/.test(name));
  if (!ours || inside.startsWith('..') || path.isAbsolute(inside)) return text;

  const whole = await readFile(file, 'utf8')
    // Відповідь, яка прийшла частинами, лежить у файлі тим самим списком частин.
    .then((saved) => (ext === '.json' ? textOf(JSON.parse(saved)) : saved))
    .catch(() => text);
  await rm(file, { force: true });
  // Теки запуску теж більше не потрібні. Якщо там є щось іще, вони лишаться.
  await rmdir(folder)
    .then(() => rmdir(path.dirname(folder)))
    .catch(() => {});
  return whole;
}
