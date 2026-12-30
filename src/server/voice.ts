import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import * as z from 'zod';
import { env } from './env';
import { UserError } from './errors';
import { filePath, storeVoice } from './media';

/**
 * Голос диктора. Говорить будь-який сервер, що приймає POST /v1/audio/speech: безкоштовний на
 * цьому компʼютері або чужий із ключем. Записане лишається серед файлів простору, тож та сама
 * репліка вдруге не коштує ні часу, ні грошей.
 */

export type Speaker = { url: string; key: string; model: string; voice: string };

/** null: голос не підключено. */
export function speakerOf(): Speaker | null {
  const { url, voice } = env.voice;
  return url && voice ? env.voice : null;
}

const WAIT_MS = 90_000;
const MAX_BYTES = 20 * 1024 * 1024;

export type Recording = {
  file: string;
  seconds: number;
  /** На скільки помножити гучність, щоб усі голоси звучали однаково. */
  gain: number;
};

/** Начитує одну репліку або бере вже начитану. */
export async function speak(
  workspaceId: string,
  line: string,
  speaker: Speaker,
  signal?: AbortSignal,
): Promise<Recording> {
  const { url, model, voice } = speaker;
  const key = createHash('sha256')
    .update(JSON.stringify([url, model, voice, line]))
    .digest('hex');
  const file = filePath(workspaceId, key, 'voice');
  const known = await readFile(file).catch(() => null);
  if (known) return { file, ...measure(known) };
  const recorded = await record(line, speaker, signal);
  const sound = measure(recorded);
  await storeVoice(workspaceId, key, recorded);
  return { file, ...sound };
}

async function record(
  input: string,
  { url, key, model, voice }: Speaker,
  signal?: AbortSignal,
): Promise<Buffer> {
  const timeout = AbortSignal.timeout(WAIT_MS);
  const response = await fetch(`${url.replace(/\/+$/, '')}/v1/audio/speech`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(key && { authorization: `Bearer ${key}` }),
    },
    body: JSON.stringify({ model, voice, input, response_format: 'wav' }),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  }).catch((error: unknown) => {
    signal?.throwIfAborted();
    console.error('Голос не відповів:', error);
    throw new UserError('Диктор не відповідає. Запусти сервер голосу й спробуй ще раз.');
  });
  if (!response.ok) throw new UserError(await refusalOf(response));
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_BYTES) throw new UserError('Запис голосу завеликий.');
  return bytes;
}

const refusal = z.object({
  error: z.union([
    z.string(),
    z.object({ message: z.string() }).transform(({ message }) => message),
  ]),
});

async function refusalOf(response: Response): Promise<string> {
  const { data } = refusal.safeParse(await response.json().catch(() => null));
  return `Диктор відмовився (${response.status})${data ? `: ${data.error.slice(0, 200)}` : '.'}`;
}

/** Такою голосною має бути мова: музика під нею тихіша вдвічі. */
const LOUDNESS = 0.16;
/** Тихіше за це пауза, а не слово. */
const SILENCE = 0.006;

/** Скільки запис триває і наскільки його треба підсилити. Приймаємо WAV, 16 біт. */
export function measure(wav: Buffer): Pick<Recording, 'seconds' | 'gain'> {
  const { samples, rate, channels } = readWav(wav);
  const block = Math.max(1, Math.round(rate * channels * 0.05));
  let [sum, count] = [0, 0];
  for (let from = 0; from + block <= samples.length; from += block) {
    let power = 0;
    for (let i = from; i < from + block; i++) power += ((samples[i] ?? 0) / 32_768) ** 2;
    power /= block;
    if (Math.sqrt(power) < SILENCE) continue;
    sum += power;
    count += 1;
  }
  if (count === 0) throw new UserError('Диктор повернув тишу.');
  const gain = LOUDNESS / Math.sqrt(sum / count);
  return { seconds: samples.length / channels / rate, gain: Math.min(4, Math.max(0.25, gain)) };
}

function readWav(wav: Buffer) {
  const wrong = () => new UserError('Сервер голосу має повертати WAV, 16 біт.');
  if (wav.length < 44 || wav.toString('latin1', 0, 4) !== 'RIFF') throw wrong();
  let [rate, channels] = [0, 0];
  for (let at = 12; at + 8 <= wav.length; ) {
    const name = wav.toString('latin1', at, at + 4);
    const size = wav.readUInt32LE(at + 4);
    const from = at + 8;
    if (name === 'fmt ') {
      channels = wav.readUInt16LE(from + 2);
      rate = wav.readUInt32LE(from + 4);
      if (wav.readUInt16LE(from + 14) !== 16) throw wrong();
    }
    if (name === 'data') {
      if (!rate || !channels) throw wrong();
      // Сервер, який віддає звук на ходу, розміру ще не знає і пише туди найбільше число.
      const long = Math.min(size, wav.length - from) & ~1;
      const samples = new Int16Array(long / 2);
      for (let i = 0; i < samples.length; i++) samples[i] = wav.readInt16LE(from + i * 2);
      return { samples, rate, channels };
    }
    at = from + size + (size % 2);
  }
  throw wrong();
}
