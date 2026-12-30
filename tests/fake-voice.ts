import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

/** Висота, якою «говорить» цей диктор: музика ролика таких чистих нот не тягне. */
export const PITCH = 1330;

type Asked = { path: string; key: string | null; body: Record<string, unknown> };
type Reply = {
  seconds?: number;
  /** Найбільша гучність, від 0 до 1. */
  loud?: number;
  status?: number;
  /** Відповідь замість звуку. */
  text?: string;
};

/** Запис із рівним тоном. */
export function toneWav({ seconds = 1, loud = 0.2, rate = 24_000 } = {}): Buffer {
  const count = Math.round(seconds * rate);
  const wav = Buffer.alloc(44 + count * 2);
  wav.write('RIFF', 0, 'latin1');
  wav.writeUInt32LE(36 + count * 2, 4);
  wav.write('WAVEfmt ', 8, 'latin1');
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36, 'latin1');
  wav.writeUInt32LE(count * 2, 40);
  for (let i = 0; i < count; i++) {
    const wave = Math.sin((2 * Math.PI * PITCH * i) / rate) * loud;
    wav.writeInt16LE(Math.round(wave * 32_767), 44 + i * 2);
  }
  return wav;
}

/** Піднімає сервер голосу на час роботи `work` і підʼєднує до нього застосунок. */
export async function withVoice<T>(
  work: (asked: Asked[]) => Promise<T>,
  { status = 200, text, ...sound }: Reply = {},
): Promise<T> {
  const asked: Asked[] = [];
  const server = createServer(async (request, response) => {
    asked.push({
      path: request.url ?? '',
      key: request.headers.authorization ?? null,
      body: JSON.parse(Buffer.concat(await request.toArray()).toString()),
    });
    response
      .writeHead(status, { 'content-type': text === undefined ? 'audio/wav' : 'application/json' })
      .end(text ?? toneWav(sound));
  });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  process.env.VOICE_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.VOICE_NAME = 'oksana';
  try {
    return await work(asked);
  } finally {
    process.env.VOICE_BASE_URL = '';
    process.env.VOICE_NAME = '';
    await new Promise((closed) => server.close(closed));
  }
}
