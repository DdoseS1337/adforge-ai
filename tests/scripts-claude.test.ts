import type { Client } from '@modelcontextprotocol/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Script } from '@/domain/script';
import { jobOf, startJob } from '@/server/claude';
import { runCli } from '@/server/cli';
import { readBrief } from '@/server/scripts';
import { updateProduct } from '@/server/studio';
import { ends, uses } from './fake-connectors';
import { callTool, connect } from './mcp-client';
import { COMFY, PHONE, PRODUCT, sampleScript, withShots } from './sample-script';
import { studio } from './studio-kit';

vi.mock('@/server/cli', async (original) => ({
  ...(await original<typeof import('@/server/cli')>()),
  runCli: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(runCli).mockReset();
});

let client: Client;
beforeAll(async () => {
  client = await connect();
});
afterAll(() => client.close());

type Made = { id: string; slug: string; productId: string };
type Claude = {
  id: string;
  /** Береться за інструмент. */
  uses: (tool: string) => void;
  /** Зберігає сценарій так, як це робить Claude. */
  saves: (changes?: Partial<Script>) => Promise<string>;
};

/** Простір, у якому Claude щойно попросили написати сценарії. `work` це те, що він робить. */
async function asked(work: (claude: Claude) => Promise<string>, { code = 0, phone = true } = {}) {
  const made: Made = await studio();
  const { id, slug, productId } = made;
  await updateProduct(id, productId, { price: PRODUCT.price, about: PRODUCT.about });
  vi.mocked(runCli).mockImplementation(async (_args, options) => {
    const answer = await work({
      id,
      uses: (tool) => options?.onLine?.(uses(tool)),
      saves: async (changes) => {
        const script = sampleScript({ evidence: [], ...changes });
        const args = { workspace: slug, product: productId, script };
        return (await callTool(client, 'save_script', args)).text;
      },
    });
    return code === 0
      ? { code, output: ends(answer), errors: '' }
      : { code, output: '', errors: answer };
  });
  const workspace = { id, slug } as Parameters<typeof startJob>[0];
  const order = { product: productId, phone };
  const job = await startJob(workspace, 'scripts', 'http://127.0.0.1:3100', order);
  expect(job).toMatchObject({ scripts: order, total: 3 });
  await expect.poll(() => jobOf(id)?.status).not.toBe('running');
  return { ...made, job: jobOf(id) };
}

describe('кнопка «Написати сценарії»', () => {
  it('доручає Claude один товар і лише потрібні інструменти', async () => {
    const { slug, productId, job } = await asked(async ({ saves }) => {
      await saves();
      return 'Почни з першого: його можна зібрати одразу.';
    });
    expect(job).toMatchObject({
      status: 'done',
      done: 1,
      message: 'Почни з першого: його можна зібрати одразу.',
    });
    const [args = [], options] = vi.mocked(runCli).mock.calls[0] ?? [];
    expect(args[args.indexOf('--tools') + 1]).toBe('');
    // Без цього модель залежала б від того, яка версія Claude Code стоїть на компʼютері.
    expect(args.join(' ')).toContain('--model claude-opus-5-6 --effort medium');
    const allowed = args[args.indexOf('--allowedTools') + 1]?.split(',');
    expect(allowed).toContain('mcp__adforge__save_script');
    expect(allowed).not.toContain('mcp__adforge__add_idea');
    expect(options?.input).toContain(`для товару ${productId} в AdForge, простір ${slug}`);
  });

  it('показує кожен збережений сценарій одразу й не дає їм повторюватися', async () => {
    const seen: unknown[] = [];
    await asked(async ({ id, uses, saves }) => {
      const sees = (said: unknown = jobOf(id)?.message) => seen.push([jobOf(id)?.done, said]);
      sees();
      uses('get_ad');
      sees();
      sees(await saves({ title: 'Перший' }));
      sees(await saves({ title: 'Другий', angle: 'time' }));
      sees(await saves({ title: 'Другий', angle: 'time', hook: 'pain' }));
      return 'Почни з другого.';
    });
    expect(seen).toEqual([
      [0, expect.stringContaining('читає опис товару')],
      [0, expect.stringContaining('пише перший сценарій')],
      [1, 'Збережено «Перший».'],
      [1, expect.stringContaining('- такий самий хук уже має «Перший»')],
      [2, 'Збережено «Другий».'],
    ]);
  });

  it('без зйомки телефоном Claude знає про це, а код такого кадру не пропустить', async () => {
    const answers: string[] = [];
    await asked(
      async ({ saves }) => {
        const { shots: filmed } = withShots({ 1: { make: PHONE } });
        const { shots: drawn } = withShots({ 1: { make: COMFY } });
        answers.push(await saves({ shots: filmed }), await saves({ shots: drawn }));
        return 'Готово.';
      },
      { phone: false },
    );
    expect(answers).toEqual([
      expect.stringContaining('- кадр 2: телефоном цього разу не знімаємо'),
      expect.stringContaining('Збережено'),
    ]);
    const [, options] = vi.mocked(runCli).mock.calls[0] ?? [];
    expect(options?.input).toContain('phone: цього разу ні');
  });

  it('якщо нічого не збережено, показує, що сказав Claude', async () => {
    const { job } = await asked(async () => 'Бракує опису: невідомо, з чого зроблено кружку.');
    expect(job).toMatchObject({
      status: 'failed',
      done: 0,
      message: 'Бракує опису: невідомо, з чого зроблено кружку.',
    });
  });

  it('якщо захід обірвався, збережене лишається, і людина знає, скільки готово', async () => {
    const { id, productId, job } = await asked(
      async ({ saves }) => {
        await saves();
        return 'You have hit your session limit';
      },
      { code: 1 },
    );
    expect(job).toMatchObject({ status: 'done', done: 1 });
    expect(job?.message).toMatch(/^Готово 1 із 3\. Далі не вийшло: /);
    expect((await readBrief(id, productId)).scripts).toHaveLength(1);
  });
});
