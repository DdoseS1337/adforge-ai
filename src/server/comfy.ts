import {
  Comfy,
  ComfyError,
  type FailureCategory,
  Forbidden,
  IdempotencyKeyReuse,
  InsufficientCredits,
  type Job,
  NotFound,
  QueueFull,
  RateLimited,
  Unauthorized,
} from '@comfyorg/sdk';
import { env } from './env';
import { GRAPHS, type GraphName, type GraphNodes, inputField, nodeId } from './graphs';

/**
 * Єдине місце, яке знає про ComfyUI. Розмову веде офіційний SDK, а Comfy Cloud, орендований
 * сервер чи свій компʼютер відрізняються лише адресою й ключем у .env.
 */
export type Engine = {
  place: 'cloud' | 'own';
  host: string;
  /** Скільки коштує година роботи. null: ціни не задано, тож рахуємо лише час. */
  usdPerHour: number | null;
};

const CLOUD = 'cloud.comfy.org';

/** null, якщо студію ще не підключено. */
export function engineOf({ url, key, usdPerHour } = env.comfy): Engine | null {
  if (!url && !key) return null;
  const host = url ? (URL.parse(url)?.host ?? url) : CLOUD;
  return { place: host === CLOUD ? 'cloud' : 'own', host, usdPerHour };
}

const connect = () => new Comfy({ timeoutMs: 30_000, clientInfo: 'adforge' });

/** ComfyUI роботи точно не взяв: повторити безпечно. */
export class NotSent extends Error {}
/** Не взяв, бо до сервера не достукатися: наступна робота теж не дійде. */
export class Unreachable extends NotSent {
  constructor() {
    super('ComfyUI не відповідає. Перевір, чи ввімкнено сервер.');
  }
}
/** Відповідь загубилася: робота могла й запуститися. */
export class LostAnswer extends Error {}
/** Роботу з цим ключем ComfyUI вже має, а її номера ми не дочекалися. */
export class AlreadySent extends Error {}

/** Зʼєднання навіть не відкрилося, отже запит нікуди не пішов. */
const CLOSED_DOOR = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'EAI_AGAIN',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'UND_ERR_CONNECT_TIMEOUT',
]);

function neverLeft(error: unknown): boolean {
  const cause = error instanceof Error ? error.cause : null;
  return Boolean(
    cause && typeof cause === 'object' && 'code' in cause && CLOSED_DOOR.has(String(cause.code)),
  );
}

/** Чого не впізнали, показуємо як є: здогад лише заплутав би. */
function failureText(category: FailureCategory | null, message: string): string {
  if (category === 'out_of_gpu_memory' || /out of memory/i.test(message)) {
    return 'Відеокарті забракло памʼяті.';
  }
  if (category === 'content_refused') {
    return 'Comfy відмовився малювати: картинка або опис не пройшли його правил.';
  }
  const [model] = message.match(/[\w.-]+\.safetensors/) ?? [];
  if (model && /not in|not found|no such|missing/i.test(message)) {
    return `На сервері немає файла моделі ${model}.`;
  }
  if (/deserializing header/i.test(message)) {
    return 'Файл моделі на сервері пошкоджений або не докачався. Завантаж моделі ще раз.';
  }
  return `ComfyUI зупинився: ${message.trim().slice(0, 240) || 'причини не сказав'}`;
}

function refusalText(error: ComfyError): string {
  if (error instanceof Unauthorized || error instanceof Forbidden) {
    return 'ComfyUI не прийняв ключ. Перевір COMFY_API_KEY у файлі .env.';
  }
  if (error instanceof InsufficientCredits) return 'У Comfy скінчилися кредити.';
  if (error instanceof QueueFull || error instanceof RateLimited) {
    return 'Черга ComfyUI повна. Спробуй трохи згодом.';
  }
  return failureText(null, `${error.message} ${JSON.stringify(error.details ?? '')}`);
}

export type ComfyOrder = {
  graph: GraphName;
  /** Колір бачить модель, а непрозоре вона не чіпає. */
  image: Uint8Array;
  inputs: Record<string, string | number>;
};

/** Надсилає роботу й повертає її номер. Той самий ключ двічі роботи не запустить. */
export async function sendJob(order: ComfyOrder, key: string): Promise<string> {
  const client = connect();
  const nodes: GraphNodes = structuredClone(GRAPHS[order.graph]);
  const workflow = client.workflows.fromJson(nodes);
  const image = client.assets.fromBytes(order.image, {
    filename: 'adforge.png',
    contentType: 'image/png',
  });
  try {
    // Спершу файл, а вже потім робота: тоді невдале завантаження точно нічого не запустило.
    await image.commit();
  } catch (error) {
    throw error instanceof ComfyError ? new NotSent(refusalText(error)) : new Unreachable();
  }
  for (const [title, value] of Object.entries({ ...order.inputs, image })) {
    const id = nodeId(nodes, title);
    workflow.setInput(id, inputField(nodes, id), value);
  }
  try {
    return (await client.submit(workflow, { idempotencyKey: key })).id;
  } catch (error) {
    if (error instanceof IdempotencyKeyReuse) throw new AlreadySent();
    // 5xx віддає й шлюз, за яким ComfyUI міг роботу прийняти.
    if (error instanceof ComfyError && (error.httpStatus ?? 500) < 500) {
      throw new NotSent(refusalText(error));
    }
    if (neverLeft(error)) throw new Unreachable();
    throw new LostAnswer();
  }
}

export type JobState =
  | { status: 'queued' }
  | { status: 'running' }
  | { status: 'done'; seconds: number | null; file: Uint8Array }
  | { status: 'failed'; seconds: number | null; error: string }
  | { status: 'canceled'; seconds: number | null }
  /** Сервер про цю роботу вже не знає: його перезапустили або файл стерто. */
  | { status: 'gone' };

/** Скільки робота тривала. Власний сервер цього не каже: тоді null, і час міряє той, хто питає. */
function secondsOf({ metrics, startedAt, completedAt }: Job): number | null {
  if (typeof metrics?.execution_ms === 'number') return metrics.execution_ms / 1000;
  return startedAt && completedAt ? (completedAt.getTime() - startedAt.getTime()) / 1000 : null;
}

/** Питає про роботу, а готову одразу забирає. Якщо звʼязку немає, кидає помилку: спитаємо ще. */
export async function readJob(graph: GraphName, id: string): Promise<JobState> {
  let job: Job;
  try {
    job = await connect().jobs.get(id);
  } catch (error) {
    if (!(error instanceof NotFound)) throw error;
    return { status: 'gone' };
  }
  const seconds = secondsOf(job);
  if (job.status === 'succeeded') {
    const [output] = job.getOutputs(nodeId(GRAPHS[graph], 'result'));
    if (!output) {
      return { status: 'failed', seconds, error: 'ComfyUI закінчив, але файла не віддав.' };
    }
    return { status: 'done', seconds, file: await output.toBytes({ timeoutMs: 120_000 }) };
  }
  if (job.status === 'failed') {
    const error = failureText(job.failureCategory, job.error?.message ?? '');
    return { status: 'failed', seconds, error };
  }
  if (job.status === 'canceled') return { status: 'canceled', seconds };
  if (job.status === 'expired') return { status: 'gone' };
  return { status: job.status === 'queued' ? 'queued' : 'running' };
}

/** Просить зупинити роботу й каже, чи вона вже почалася. */
export async function stopJob(id: string): Promise<boolean> {
  try {
    const job = await connect().jobs.get(id);
    const begun = job.status !== 'queued' && job.status !== 'expired';
    await job.cancel();
    return begun;
  } catch (error) {
    if (!(error instanceof NotFound)) throw error;
    return false;
  }
}

/** Чи відповідає власний сервер. Хмару не питаємо: вона завжди на місці. */
export async function isAlive(engine: Engine): Promise<boolean> {
  if (engine.place === 'cloud') return true;
  const answer = await fetch(new URL('/api/v2/health', env.comfy.url), {
    signal: AbortSignal.timeout(2500),
    cache: 'no-store',
  }).catch(() => null);
  return answer?.ok ?? false;
}
