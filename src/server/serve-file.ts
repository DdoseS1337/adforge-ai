import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { ReadableStream as FileStream } from 'node:stream/web';
import { type FileVariant, filePath } from './media';

/** Віддає збережений файл. Відео йде частинами, інакше плеєр не зможе перемотувати. */
export async function serveFile(
  request: Request,
  file: {
    workspaceId: string;
    sha256: string;
    variant: FileVariant;
    mime: string;
    /** З якою назвою зберегти файл. Без неї браузер просто його покаже. */
    saveAs?: string;
  },
): Promise<Response> {
  const path = filePath(file.workspaceId, file.sha256, file.variant);
  const found = await stat(path).catch(() => null);
  if (!found) return new Response('Файл не знайдено', { status: 404 });

  const { size } = found;
  const headers = new Headers({
    'content-type': file.mime,
    'accept-ranges': 'bytes',
    'cache-control': 'private, max-age=31536000, immutable',
    'content-security-policy': "default-src 'none'; sandbox",
    'cross-origin-resource-policy': 'same-origin',
    'x-content-type-options': 'nosniff',
  });
  if (file.saveAs) headers.set('content-disposition', `attachment; filename="${file.saveAs}"`);

  const range = request.headers.get('range')?.match(/^bytes=(\d*)-(\d*)$/);
  let start = 0;
  let end = size - 1;
  if (range && (range[1] || range[2])) {
    start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start > end || start >= size) {
      return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
    }
    headers.set('content-range', `bytes ${start}-${end}/${size}`);
  }
  headers.set('content-length', String(end - start + 1));

  const body = FileStream.from(readChunks(path, { start, end })) as ReadableStream;
  return new Response(body, { status: headers.has('content-range') ? 206 : 200, headers });
}

/** Файл відкриває перше читання: якщо браузер обірвав запит раніше, закривати буде нічого. */
export async function* readChunks(path: string, range?: { start: number; end: number }) {
  yield* createReadStream(path, range);
}
