import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { filePath, storeUpload } from '@/server/media';
import { fakeVideo } from './fake-comfy';

describe('сховище файлів', () => {
  it('однаковий файл від кількох робіт водночас лежить один раз, цілий і без недописаних копій', async () => {
    const workspaceId = randomUUID();
    for (let no = 1; no <= 20; no++) {
      const video = fakeVideo(`${no}`.repeat(50_000));
      const together = Array.from({ length: 8 }, () => storeUpload(workspaceId, video));
      const [file] = await Promise.all(together);
      const place = filePath(workspaceId, file?.sha256 ?? '', 'original');
      expect((await readFile(place)).equals(video)).toBe(true);
      expect(await readdir(path.dirname(place))).toHaveLength(no);
    }
  });
});
