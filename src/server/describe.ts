import * as z from 'zod';
import { phraseSchema, type Scene, sceneSchema } from '@/domain/studio';
import { cliFolder, explain, readAnswer, runCli } from './cli';
import { UserError } from './errors';
import { productPrompt, sceneOrder } from './prompts';

/**
 * Перекладає для моделі: вона розуміє англійські описи, а людина пише звичайними словами.
 * Працює через Claude Code, без жодного інструмента: він лише дивиться й відповідає.
 */

const TIME_LIMIT_MS = 2 * 60_000;

const productSchema = z.object({
  phrase: phraseSchema.min(3),
  seeThrough: z.boolean(),
  warning: z.string().trim().max(240).nullable(),
});
export type ProductWords = z.infer<typeof productSchema>;

type Picture = { data: string; mimeType: string };

/** Як назвати товар моделі, чи він прозорий і чи можна його рекламувати. */
export const describeProduct = (photo: Picture): Promise<ProductWords> =>
  ask(productPrompt(), productSchema, photo);

/** Сцена з побажання людини: ті самі поля, що й у готових сцен. */
export const describeScene = (wish: string): Promise<Scene> => ask(sceneOrder(wish), sceneSchema);

async function ask<T>(prompt: string, schema: z.ZodType<T>, picture?: Picture): Promise<T> {
  const image = picture && {
    type: 'image',
    source: { type: 'base64', media_type: picture.mimeType, data: picture.data },
  };
  const content = [image, { type: 'text', text: prompt }].filter(Boolean);
  const { code, output, errors } = await runCli(
    [
      '--print',
      '--verbose',
      '--input-format',
      'stream-json',
      '--output-format',
      'stream-json',
      '--no-session-persistence',
      '--disable-slash-commands',
      '--setting-sources',
      'local',
      '--strict-mcp-config',
      '--model',
      'sonnet',
      '--tools',
      '',
      '--permission-mode',
      'dontAsk',
    ],
    {
      cwd: await cliFolder(),
      input: `${JSON.stringify({ type: 'user', message: { role: 'user', content } })}\n`,
      timeout: TIME_LIMIT_MS,
    },
  );
  const answer = readAnswer(output.trimEnd().split('\n').at(-1) ?? '');
  if (!answer || answer.failed) throw new UserError(explain(answer?.text || errors, code));
  const parsed = schema.safeParse(readJson(answer.text));
  if (parsed.success) return parsed.data;
  console.error(parsed.error);
  throw new UserError('Claude відповів не так, як просили. Спробуй ще раз або впиши опис вручну.');
}

/** Обʼєкт із відповіді, навіть якщо Claude обгорнув його у ```json. */
function readJson(text: string): unknown {
  try {
    return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
  } catch {
    return null;
  }
}
