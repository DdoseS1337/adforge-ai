import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { crc32 } from 'node:zlib';
import sharp from 'sharp';
import type { GraphNodes } from '@/server/graphs';
import { ffmpeg, inFolder } from '@/server/video';

/**
 * Вдає сервер ComfyUI: та сама API v2, якою говорить SDK, але замість моделі проста заливка.
 * Непрозоре на картинці лишає незмінним, як це роблять справжні графи.
 */

export type FakeJob = {
  id: string;
  key: string;
  kind: 'cutout' | 'scene' | 'clip';
  /** Значення вузлів графа за їхніми назвами. */
  inputs: Record<string, unknown>;
  image: Buffer;
  resultNode: string;
  status: 'running' | 'succeeded' | 'failed' | 'canceled' | 'expired';
  /** Чекає, доки сервер домалює попередні. */
  queued: boolean;
  error?: { code: string; message: string; category?: string };
  drawing?: Promise<{ bytes: Buffer; type: string }>;
  file?: { bytes: Buffer; type: string };
};

type Draw = (job: FakeJob) => Promise<{ bytes: Buffer; type: string }>;

export type FakeComfy = {
  url: string;
  /** Усе, що справді запустилося. */
  jobs: FakeJob[];
  /** Черга дивних відповідей на запуск. Порожня черга означає, що сервер поводиться нормально. */
  submits: ('lost' | 'dropped' | 'full')[];
  /** Робота вже запустилася, а відповідь про це ще летить до застосунку. */
  reply: () => Promise<void>;
  /** Чим закінчиться робота. null: ще малюється. */
  finish: (job: FakeJob) => 'done' | { code: string; message: string; category?: string } | null;
  draw: Draw;
  close: () => Promise<void>;
};

/** Ховає в PNG граф і опис так само, як це робить ComfyUI. */
export function hideNotes(png: Buffer, text = 'spruce forest'): Buffer {
  const data = Buffer.from(`workflow\0{"prompt":"${text}"}`, 'latin1');
  const chunk = Buffer.alloc(data.length + 12);
  chunk.writeUInt32BE(data.length);
  chunk.write('tEXt', 4, 'latin1');
  data.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, 8 + data.length)), 8 + data.length);
  // Одразу після заголовка: підпис 8 байтів і блок IHDR 25.
  return Buffer.concat([png.subarray(0, 33), chunk, png.subarray(33)]);
}

const box = (type: string, ...parts: Buffer[]) => {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(8 + parts.reduce((sum, { length }) => sum + length, 0));
  head.write(type, 4, 'latin1');
  return Buffer.concat([head, ...parts]);
};

/** Найменший MP4 з тими самими блоками, що й у ComfyUI: граф лежить у moov/udta/meta. */
export const fakeVideo = (text = 'spruce forest') =>
  Buffer.concat([
    box('ftyp', Buffer.from('isom\0\0\x02\0isomiso2avc1mp41', 'latin1')),
    box(
      'moov',
      box('mvhd', Buffer.alloc(100)),
      box('trak', box('tkhd', Buffer.alloc(84))),
      box('udta', box('meta', Buffer.from(`{"prompt":"${text}"}`, 'latin1'))),
    ),
    box('mdat', Buffer.from('кадри', 'utf8')),
  ]);

/** Місце зйомки, яке телефон записує у відео. */
export const PLACE = '+48.0000+024.0000/';

/** Нерухомий ролик, схожий на справжній: 16 кадрів на секунду, менший за рекламу, граф усередині. */
export const makeClip = (
  picture: Buffer,
  { width = 720, height = 1280, frames = 81 } = {},
): Promise<Buffer> =>
  inFolder(async (folder) => {
    const [from, to] = [path.join(folder, 'picture.png'), path.join(folder, 'clip.mp4')];
    await writeFile(from, picture);
    await ffmpeg([
      ...['-loop', '1', '-framerate', '16', '-i', from, '-frames:v', String(frames)],
      ...['-vf', `scale=${width}:${height}:out_color_matrix=bt709:out_range=tv,format=yuv420p`],
      ...['-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '12'],
      ...['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'],
      ...['-metadata', 'comment={"prompt":"spruce forest"}'],
      // Так само, під власними назвами, пише свої дані й телефон.
      ...['-metadata', `location=${PLACE}`, '-movflags', 'use_metadata_tags', to],
    ]);
    return readFile(to);
  });

/** Колір, яким вигадана модель заливає все, що їй дозволили малювати. */
export const PAINT = { r: 125, g: 154, b: 134 };
const paint = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: PAINT } });

/** Маска: усе, що помітно відрізняється від кута фото. */
async function maskOf(photo: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(photo)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const mask = Buffer.alloc(width * height);
  for (let i = 0; i < mask.length; i++) {
    const far = [0, 1, 2].some((c) => Math.abs((data[i * 3 + c] ?? 0) - (data[c] ?? 0)) > 24);
    mask[i] = far ? 255 : 0;
  }
  return sharp(mask, { raw: { width, height, channels: 1 } })
    .png()
    .toBuffer();
}

export const drawPlainly: Draw = async ({ kind, image, inputs }) => {
  if (kind === 'cutout') return { bytes: await maskOf(image), type: 'image/png' };
  if (kind === 'clip') {
    // Товар тут навмисно зник: видно, чи поверне його на місце застосунок.
    const size = { width: Number(inputs.width), height: Number(inputs.height) };
    const picture = await paint(size.width, size.height).png().toBuffer();
    return { bytes: await makeClip(picture, size), type: 'video/mp4' };
  }
  const { width, height } = await sharp(image).metadata();
  const picture = await paint(width, height)
    .composite([{ input: image }])
    .png({ compressionLevel: 1 })
    .toBuffer();
  return { bytes: hideNotes(picture), type: 'image/png' };
};

const LATER = '2099-01-01T00:00:00Z';
const NOW = '2026-12-01T09:00:00Z';

export async function startFakeComfy(port = 0): Promise<FakeComfy> {
  const files = new Map<string, { bytes: Buffer; type: string }>();
  const comfy: Omit<FakeComfy, 'url' | 'close'> = {
    jobs: [],
    submits: [],
    reply: async () => {},
    finish: () => 'done',
    draw: drawPlainly,
  };

  const keep = (bytes: Buffer, type: string) => {
    const id = randomUUID();
    files.set(id, { bytes, type });
    return id;
  };

  /** Сервер малює по черзі, навіть коли про попередню роботу ніхто не питає. */
  async function advance(job: FakeJob) {
    const before = comfy.jobs[comfy.jobs.indexOf(job) - 1];
    if (before) await advance(before);
    if (!before || before.status === 'succeeded' || before.status === 'failed') job.queued = false;
    if (job.status !== 'running' || job.queued) return;
    const end = comfy.finish(job);
    if (end === 'done') {
      job.drawing ??= comfy.draw(job);
      job.file = await job.drawing;
      job.status = 'succeeded';
    } else if (end) {
      job.error = end;
      job.status = 'failed';
    }
  }

  const describe = (job: FakeJob) => ({
    id: job.id,
    status: job.status === 'running' && job.queued ? 'queued' : job.status,
    created_at: NOW,
    // Офіційний проксі цих двох значень теж не заповнює.
    started_at: null,
    completed_at: null,
    expires_at: LATER,
    queue_position: null,
    progress: null,
    outputs: job.file
      ? [
          {
            node_id: job.resultNode,
            name: 'adforge_00001_',
            type: job.file.type.startsWith('video') ? 'video' : 'image',
            content_type: job.file.type,
            size_bytes: job.file.bytes.length,
            id: keep(job.file.bytes, job.file.type),
            hash: null,
            url: `${url}/api/v2/assets/unused/content`,
            url_expires_at: LATER,
          },
        ]
      : [],
    error: job.error ?? null,
    urls: {
      self: `${url}/api/v2/jobs/${job.id}`,
      events: `${url}/api/v2/jobs/${job.id}/events`,
      cancel: `${url}/api/v2/jobs/${job.id}/cancel`,
    },
  });

  const server: Server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url ?? '/', 'http://localhost');
    const [what, id = '', action] = pathname.replace('/api/v2/', '').split('/');
    const body = Buffer.concat(await request.toArray());
    const json = (status: number, value: unknown) =>
      response
        .writeHead(status, { 'content-type': 'application/json' })
        .end(request.method === 'HEAD' ? undefined : JSON.stringify(value));
    const refuse = (status: number, code: string, message: string) =>
      json(status, { error: { code, message } });

    if (what === 'health') return json(200, { status: 'ok' });

    if (what === 'assets' && request.method === 'POST') {
      const headers = { 'content-type': request.headers['content-type'] ?? '' };
      const file = (await new Response(new Uint8Array(body), { headers }).formData()).get('file');
      if (!(file instanceof File)) return refuse(422, 'validation_error', 'no file');
      const bytes = Buffer.from(await file.arrayBuffer());
      const asset = keep(bytes, file.type);
      return json(201, {
        id: asset,
        hash: null,
        size_bytes: bytes.length,
        content_type: file.type,
        created_new: true,
        created_at: NOW,
        url: `${url}/api/v2/assets/${asset}/content`,
        url_expires_at: LATER,
      });
    }
    if (what === 'assets' && action === 'content') {
      const file = files.get(id);
      if (!file) return refuse(404, 'not_found', 'no such asset');
      return response.writeHead(200, { 'content-type': file.type }).end(file.bytes);
    }
    if (what === 'assets') return refuse(404, 'not_found', 'no such asset');

    if (what === 'jobs' && request.method === 'POST' && !id) {
      const odd = comfy.submits.shift();
      if (odd === 'dropped') return request.socket.destroy();
      if (odd === 'full') return refuse(429, 'rate_limited', 'too many jobs');
      const key = String(request.headers['idempotency-key'] ?? '');
      if (comfy.jobs.some((job) => job.key === key)) {
        return refuse(422, 'idempotency_key_reuse', 'this key has been used');
      }
      const nodes = JSON.parse(body.toString('utf8')).workflow as GraphNodes;
      const all = Object.entries(nodes);
      const types = all.map(([, node]) => node.class_type);
      const inputs = Object.fromEntries(
        all.map(([, { _meta, inputs: given }]) => [_meta.title, given.value]),
      );
      const picture = all.find(([, node]) => node.class_type === 'LoadImage')?.[1].inputs.image;
      const asset = JSON.stringify(picture).match(/[0-9a-f-]{36}/)?.[0] ?? '';
      const job: FakeJob = {
        id: randomUUID(),
        key,
        kind: types.includes('RemoveBackground')
          ? 'cutout'
          : types.includes('SaveVideo')
            ? 'clip'
            : 'scene',
        inputs,
        image: files.get(asset)?.bytes ?? Buffer.alloc(0),
        resultNode: all.find(([, node]) => node._meta.title === 'result')?.[0] ?? '',
        status: 'running',
        queued: comfy.jobs.some(({ status }) => status === 'running'),
      };
      comfy.jobs.push(job);
      // Робота запустилася, а відповідь про це до застосунку не дійшла.
      if (odd === 'lost') return request.socket.destroy();
      await comfy.reply();
      return json(201, { ...describe(job), status: 'queued' });
    }

    const job = comfy.jobs.find((item) => item.id === id);
    if (!job) return refuse(404, 'not_found', 'no such job');
    if (action === 'cancel') {
      // Роботу з черги офіційний проксі не скасовує, а забуває.
      if (job.status === 'running') job.status = job.queued ? 'expired' : 'canceled';
      return json(200, describe(job));
    }
    await advance(job);
    return json(200, describe(job));
  });

  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return Object.assign(comfy, {
    url,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  });
}

/** Вигаданий товар: зелена пляшка з білою смужкою. Без тла або на рівному сірому. */
export async function productPhoto(
  { background = null as string | null, hue = 0 } = {},
  [width, height] = [600, 750],
) {
  const [w, h] = [Math.round(width * 0.4), Math.round(height * 0.8)];
  const product = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <rect x="${(width - w) / 2}" y="${height * 0.1}" width="${w}" height="${h}" rx="30" fill="hsl(${150 + hue} 45% 35%)"/>
      <rect x="${(width - w) / 2}" y="${height * 0.45}" width="${w}" height="${height * 0.08}" fill="#f4f1e8"/>
    </svg>`,
  );
  const image = sharp(product);
  if (!background) return image.png().toBuffer();
  return image.flatten({ background }).jpeg({ quality: 95 }).toBuffer();
}
