import { vi } from 'vitest';
import { runCli } from '@/server/cli';

/**
 * Вдає Claude Code з конекторами: читає виклики з прохання застосунку й повертає відповіді тим
 * самим потоком. Файл, який цим користується, сам підміняє runCli.
 */

export type Call = { server: string; tool: string; input: Record<string, unknown> };

/** Що саме застосунок попросив викликати. */
export const callsIn = (prompt = ''): Call[] =>
  prompt.split('\n').flatMap((line) => {
    const [, server, tool, input] =
      line.match(/^mcp__claude_ai_([\w-]+?)__([\w-]+) (\{.*\})$/) ?? [];
    return server && tool && input ? [{ server, tool, input: JSON.parse(input) }] : [];
  });

const row = (type: string, content: object[]) => JSON.stringify({ type, message: { content } });

export const asks = (id: string, { server, tool, input }: Call) =>
  row('assistant', [{ type: 'tool_use', id, name: `mcp__claude_ai_${server}__${tool}`, input }]);

/** Claude узявся за наш власний інструмент. */
export const uses = (tool: string) =>
  row('assistant', [{ type: 'tool_use', id: tool, name: `mcp__adforge__${tool}`, input: {} }]);

export const answers = (id: string, content: unknown) =>
  row('user', [{ type: 'tool_result', tool_use_id: id, content }]);

export const ends = (result?: string, is_error = false) =>
  JSON.stringify({ type: 'result', result, is_error });

type Ending = { code?: number; errors?: string };

/** Віддає рядки, доки застосунок не скаже, що далі не треба. Повертає, скільки їх прочитано. */
export function stream(
  lines: (prompt: string | undefined) => string[],
  { code = 0, errors = '' }: Ending = {},
) {
  let sent = 0;
  vi.mocked(runCli).mockImplementation(async (_args, options) => {
    const all = lines(options?.input);
    const read: string[] = [];
    for (const line of all) {
      read.push(line);
      if (options?.onLine?.(line)) break;
    }
    sent += read.length;
    return { code, output: `${read.join('\n')}\n`, errors };
  });
  return () => sent;
}

/** Відповідає на кожен виклик. null: конектор промовчав. */
export const replyWith = (reply: (call: Call) => string | null, ending?: Ending) =>
  stream((prompt) => {
    const calls = callsIn(prompt).map((call, index) => ({ id: `call-${index}`, call }));
    return [
      ...calls.map(({ id, call }) => asks(id, call)),
      ...calls.flatMap(({ id, call }) => {
        const text = reply(call);
        return text === null ? [] : [answers(id, text)];
      }),
      ends('Готово'),
    ];
  }, ending);
