import { randomUUID } from 'node:crypto';
import { access, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { runCli } from '@/server/cli';
import { askConnector } from '@/server/connector';
import { askMeta, type Question } from '@/server/meta';
import { answers, asks, callsIn, ends, replyWith, stream } from './fake-connectors';

vi.mock('@/server/cli', async (original) => ({
  ...(await original<typeof import('@/server/cli')>()),
  runCli: vi.fn(),
}));

/** Відповідь вигляду «є: …» підходить, усе інше ні. */
const read = (text: string) => (text.startsWith('є: ') ? text.slice(3) : null);
const question = (name: string): Question<string> => ({
  tool: 'ads_get_creatives',
  input: { creative_ids: [name], fields: ['id'] },
  read,
});
const nameOf = (input: Record<string, unknown>) => (input.creative_ids as string[])[0] ?? '';
const runs = () => vi.mocked(runCli).mock.calls;

beforeEach(() => {
  vi.mocked(runCli).mockReset();
});

describe('Запитання до Meta через Claude Code', () => {
  it('дозволяє лише названі інструменти читання й спиняється на останній відповіді', async () => {
    const sent = stream((prompt) => {
      const [first, second] = callsIn(prompt);
      if (!first || !second) throw new Error('Бракує викликів');
      return [
        '{"type":"system","subtype":"init"}',
        'не JSON',
        asks('a', first),
        asks('b', second),
        answers('b', [{ type: 'text', text: 'є: друга' }]),
        answers('a', 'є: перша'),
        ends('Готово'),
      ];
    });
    const image: Question<string> = { tool: 'ads_get_ad_images', input: { hashes: ['x'] }, read };
    expect(await askMeta([question('1'), image])).toEqual(['перша', 'друга']);
    expect(sent()).toBe(6);

    const [args, options] = runs()[0] ?? [];
    expect(args?.[args.indexOf('--allowedTools') + 1]).toBe(
      'ToolSearch,mcp__claude_ai_meta-ads__ads_get_creatives,mcp__claude_ai_meta-ads__ads_get_ad_images',
    );
    expect(args?.[args.indexOf('--tools') + 1]).toBe('ToolSearch');
    expect(args?.[args.indexOf('--permission-mode') + 1]).toBe('dontAsk');
    const codes = callsIn(options?.input).map(({ input }) => input.client_conversation_id);
    expect(codes[0]).toMatch(/^[A-Za-z0-9]{20}$/);
    expect(codes[1]).toBe(codes[0]);
  });

  it('відповіді на змінені параметри не вірить', async () => {
    stream((prompt) => {
      const [call] = callsIn(prompt);
      if (!call) throw new Error('Бракує виклику');
      const { input } = call;
      return [
        asks('a', { ...call, input: { ...input, creative_ids: ['2'] } }),
        answers('a', 'є: чужа'),
        asks('b', { ...call, input: { ...input, limit: 5 } }),
        answers('b', 'є: обрізана'),
        // Порядок параметрів і позначка моделі відповіді не міняють.
        asks('c', { ...call, input: { client_model: 'x', fields: ['id'], creative_ids: ['1'] } }),
        answers('c', 'є: своя'),
      ];
    });
    expect(await askMeta([question('1')])).toEqual(['своя']);
  });

  it('питає вдруге лише те, на що не відповіли', async () => {
    let refusals = 1;
    replyWith(({ input }) => {
      if (nameOf(input) !== '2') return `є: ${nameOf(input)}`;
      return refusals-- > 0 ? '(#2) Internal Server Error' : 'є: 2';
    });
    expect(await askMeta(['1', '2', '3'].map(question))).toEqual(['1', '2', '3']);
    expect(runs().map(([, options]) => callsIn(options?.input).length)).toEqual([3, 1]);
  });

  it('довгий список ділить на кілька запусків, а порожній нічого не запускає', async () => {
    replyWith(({ input }) => `є: ${nameOf(input)}`);
    const names = Array.from({ length: 23 }, (_, index) => String(index));
    expect(await askMeta(names.map(question))).toEqual(names);
    expect(runs().map(([, options]) => callsIn(options?.input).length)).toEqual([10, 10, 3]);

    vi.mocked(runCli).mockClear();
    expect(await askMeta([])).toEqual([]);
    expect(runs()).toHaveLength(0);
  });

  it('віддає прочитане, навіть якщо далі ліміт вичерпано', async () => {
    replyWith(({ input }) => (nameOf(input) === '1' ? 'є: 1' : null));
    const first = vi.mocked(runCli).getMockImplementation();
    stream(() => [ends('Claude usage limit reached', true)], { code: 1 });
    const second = vi.mocked(runCli).getMockImplementation();
    if (!first || !second) throw new Error('Немає підміни');
    vi.mocked(runCli).mockReset().mockImplementationOnce(first).mockImplementation(second);

    expect(await askMeta([question('1'), question('2')])).toEqual(['1', null]);
    await expect(askMeta([question('2')])).rejects.toThrow(/Вичерпано ліміт Claude/);
  });

  it.each([
    ['конектора немає', [ends('Готово')], /не бачить конектора «meta-ads»/],
    ['конектор так і не підключився', [ends(undefined, true)], /не бачить конектора «meta-ads»/],
    ['потрібен вхід', [ends('Invalid API key · Please run /login', true)], /просить увійти/],
    ['вичерпано ліміт', [ends('Claude usage limit reached', true)], /Вичерпано ліміт Claude/],
    ['не дочекалися', ['{"type":"system"}'], /не завершив роботу: код 1/],
  ])('пояснює, чому не дійшло до Meta: %s', async (_name, lines, message) => {
    stream(() => lines, { code: 1 });
    await expect(askMeta([question('1')])).rejects.toThrow(message);
    expect(runs()).toHaveLength(1);
  });

  it('передає слова Meta, якщо вона відмовила двічі', async () => {
    replyWith(() => 'No active ad account');
    await expect(askMeta([question('1')])).rejects.toThrow(
      'Замість даних Meta відповіла: «No active ad account',
    );
    expect(runs()).toHaveLength(2);
  });
});

describe('Запитання до CRM через той самий Claude Code', () => {
  const crm = { title: 'Лісова: Keep CRM (MCP)', name: 'CRM' };
  const sql = 'select \'два  пробіли\' as a, -- коментар\n  "b" from c';
  const ask = (tool = 'run_sql') => askConnector(crm, [{ tool, input: { sql }, read }]);

  it('назву конектора перекладає так, як її бачить Claude Code, а запит передає дослівно', async () => {
    const seen: unknown[] = [];
    replyWith((call) => {
      seen.push(call);
      return 'є: рядки';
    });
    expect(await ask()).toEqual(['рядки']);
    // Жодних додаткових параметрів: незнайомий конектор міг би на них образитися.
    expect(seen).toEqual([{ server: 'Keep_CRM_MCP', tool: 'run_sql', input: { sql } }]);
    expect(runs()[0]?.[1]?.input).toMatch(/^Дістань дані з CRM\./);
  });

  it('зайвого параметра, якого CRM не просить, не пробачає', async () => {
    stream((prompt) => {
      const [call] = callsIn(prompt);
      if (!call) throw new Error('Бракує виклику');
      return [
        asks('a', { ...call, input: { ...call.input, client_model: 'x' } }),
        answers('a', 'є: інше'),
        ends('Готово'),
      ];
    });
    await expect(ask()).rejects.toThrow('Claude не бачить конектора «Лісова: Keep CRM (MCP)»');
  });

  it('знаки, які зрозуміла б оболонка, до командного рядка не доходять', async () => {
    replyWith(() => 'є: рядки');
    await ask('run_sql" & calc & "');
    const args = runs()[0]?.[0] ?? [];
    expect(args[args.indexOf('--allowedTools') + 1]).toMatch(/^[\w,-]+$/);
  });

  it('помилку у відповіді передає словами CRM', async () => {
    replyWith(() => 'column "utm_sorce" does not exist');
    await expect(ask()).rejects.toThrow(
      'Замість даних CRM відповіла: «column "utm_sorce" does not exist».',
    );
  });
});

describe('Довга відповідь, яку Claude Code поклав у файл', () => {
  const saved = (file: string) =>
    `<persisted-output>\nOutput too large (49.3KB). Full output saved to: ${file}\n\nPreview (first 2KB):\nє: поч`;
  const exists = (file: string) =>
    access(file).then(
      () => true,
      () => false,
    );

  async function claudeHome() {
    const home = await mkdtemp(path.join(os.tmpdir(), 'adforge-test-'));
    vi.stubEnv('CLAUDE_CONFIG_DIR', home);
    onTestFinished(() => rm(home, { recursive: true, force: true }));
    const results = path.join(home, 'projects', 'папка', randomUUID(), 'tool-results');
    await mkdir(results, { recursive: true });
    return { home, results };
  }

  it('читає файл свого виклику й одразу прибирає його', async () => {
    const { results } = await claudeHome();
    const file = path.join(results, 'call-0.txt');
    await writeFile(file, 'є: уся відповідь');
    replyWith(() => saved(file));

    expect(await askMeta([question('1')])).toEqual(['уся відповідь']);
    expect(await exists(path.dirname(results))).toBe(false);
  });

  it('знає і другий вигляд: коли відповідь завелика навіть для початку', async () => {
    const { results } = await claudeHome();
    const file = path.join(results, 'mcp-claude_ai_meta-ads-ads_get_creatives-1798475819127.txt');
    await writeFile(file, 'є: величезна відповідь');
    await writeFile(path.join(results, 'чуже.txt'), 'лишити');
    replyWith(
      () =>
        `Error: result (2 278 262 characters) exceeds maximum allowed tokens. Output has been saved to ${file}.\nFormat: JSON`,
    );

    expect(await askMeta([question('1')])).toEqual(['величезна відповідь']);
    expect(await exists(file)).toBe(false);
    expect(await exists(path.join(results, 'чуже.txt'))).toBe(true);
  });

  it('відповідь, яка прийшла частинами, складає з частин', async () => {
    const { results } = await claudeHome();
    const file = path.join(results, 'call-0.json');
    const parts = [
      { type: 'text', text: 'є: пер' },
      { type: 'text', text: 'ша\nдруга' },
    ];
    await writeFile(file, JSON.stringify(parts));
    replyWith(() => saved(file));

    expect(await askMeta([question('1')])).toEqual(['перша\nдруга']);
    expect(await exists(file)).toBe(false);
  });

  it('чужих файлів не читає й не видаляє', async () => {
    const { home, results } = await claudeHome();
    const outside = path.join(home, 'call-0.txt');
    const foreign = path.join(results, 'toolu_інший.txt');
    for (const file of [outside, foreign]) {
      await writeFile(file, 'є: таємне');
      replyWith(() => saved(file));
      await expect(askMeta([question('1')])).rejects.toThrow('Замість даних Meta відповіла');
      expect(await exists(file)).toBe(true);
    }
  });
});
