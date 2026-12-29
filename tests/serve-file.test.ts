import { randomBytes } from 'node:crypto';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { deleteFiles, storeUpload } from '@/server/media';
import { serveFile } from '@/server/serve-file';
import { newWorkspace } from './helpers';

/** Картинка з шуму майже не стискається, тож файл більший за один шматок читання. */
async function storedPicture() {
  const { id: workspaceId } = await newWorkspace();
  const bytes = await sharp(randomBytes(300 * 300 * 3), {
    raw: { width: 300, height: 300, channels: 3 },
  })
    .png()
    .toBuffer();
  const { sha256, mime } = await storeUpload(workspaceId, bytes);
  const ask = (range?: string) =>
    serveFile(new Request('http://localhost/', { headers: range ? { range } : {} }), {
      workspaceId,
      sha256,
      variant: 'original',
      mime,
    });
  return { bytes, ask, remove: () => deleteFiles(workspaceId, sha256) };
}

const bodyOf = async (response: Response) => Buffer.from(await response.arrayBuffer());

describe('видача файлів', () => {
  it('віддає файл цілком', async () => {
    const { bytes, ask } = await storedPicture();
    const response = await ask();
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/png');
    expect(response.headers.get('content-length')).toBe(String(bytes.length));
    expect((await bodyOf(response)).equals(bytes)).toBe(true);
  });

  it('віддає й частину: без цього плеєр не перемотує відео', async () => {
    const { bytes, ask } = await storedPicture();
    const size = bytes.length;
    for (const [range, start, end] of [
      ['bytes=100-199', 100, 199],
      [`bytes=${size - 70_000}-`, size - 70_000, size - 1],
      ['bytes=-50', size - 50, size - 1],
      [`bytes=10-${size * 2}`, 10, size - 1],
    ] as const) {
      const response = await ask(range);
      expect(response.status).toBe(206);
      expect(response.headers.get('content-range')).toBe(`bytes ${start}-${end}/${size}`);
      expect((await bodyOf(response)).equals(bytes.subarray(start, end + 1))).toBe(true);
    }
    expect((await ask(`bytes=${size}-`)).status).toBe(416);
  });

  it('не відкриває файл, доки його ніхто не читає', async () => {
    const { ask, remove } = await storedPicture();
    const unread = await ask();
    await remove();
    await expect(unread.arrayBuffer()).rejects.toThrow();
    expect((await ask()).status).toBe(404);
  });
});
