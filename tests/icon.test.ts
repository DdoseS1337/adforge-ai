import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { expect, it } from 'vitest';
import { filePath, storeIcon } from '@/server/media';
import { newWorkspace } from './helpers';

/** Файл .ico: заголовок, список картинок по 16 байтів і самі картинки одна за одною. */
function ico(images: { side: number; data: Buffer }[]): Buffer {
  const list = Buffer.alloc(6 + 16 * images.length);
  list.writeUInt16LE(1, 2);
  list.writeUInt16LE(images.length, 4);
  let offset = list.length;
  for (const [index, { side, data }] of images.entries()) {
    const entry = 6 + 16 * index;
    list.writeUInt8(side, entry);
    list.writeUInt8(side, entry + 1);
    list.writeUInt32LE(data.length, entry + 8);
    list.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  }
  return Buffer.concat([list, ...images.map(({ data }) => data)]);
}

/** Картинка у .ico без стиснення: удвічі вища, бо під кольорами лежить ще маска прозорості. */
function bitmap(side: number, [red, green, blue]: [number, number, number]): Buffer {
  const header = Buffer.alloc(40);
  header.writeUInt32LE(40, 0);
  header.writeInt32LE(side, 4);
  header.writeInt32LE(side * 2, 8);
  header.writeUInt16LE(1, 12);
  header.writeUInt16LE(32, 14);
  const pixels = Buffer.alloc(side * side * 4, Buffer.from([blue, green, red, 255]));
  return Buffer.concat([header, pixels, Buffer.alloc((side * side) / 8)]);
}

const png = (side: number, background: string) =>
  sharp({ create: { width: side, height: side, channels: 4, background } })
    .png()
    .toBuffer();

async function middleOf(workspaceId: string, icon: Buffer): Promise<number[] | null> {
  const sha256 = await storeIcon(workspaceId, icon);
  if (!sha256) return null;
  const stored = await readFile(filePath(workspaceId, sha256, 'icon'));
  const { data, info } = await sharp(stored).raw().toBuffer({ resolveWithObject: true });
  const middle = (48 * info.width + 48) * info.channels;
  return [...data.subarray(middle, middle + 3)];
}

const near = (color: number[]) => color.map((value) => expect.closeTo(value, -1));

it('бере з .ico найбільшу картинку', async () => {
  const { id } = await newWorkspace();
  const small = { side: 16, data: bitmap(16, [0, 0, 255]) };
  const large = { side: 48, data: await png(48, '#ff0000') };
  expect(await middleOf(id, ico([small, large]))).toEqual(near([255, 0, 0]));
  expect(await middleOf(id, ico([small]))).toEqual(near([0, 0, 255]));
});

it('звичайний значок зберігає, а зіпсований чи підозрілий пропускає', async () => {
  const { id } = await newWorkspace();
  expect(await middleOf(id, await png(32, '#00ff00'))).toEqual(near([0, 255, 0]));
  expect(await storeIcon(id, Buffer.from('000001000100', 'hex'))).toBeNull();

  // Сотня записів показує на ту саму картинку: файл малий, а памʼяті просить у сто разів більше.
  const data = bitmap(16, [0, 0, 255]);
  const trap = ico(Array.from({ length: 100 }, () => ({ side: 16, data })));
  const start = 6 + 16 * 100;
  for (let entry = 6; entry < start; entry += 16) trap.writeUInt32LE(start, entry + 12);
  expect(await storeIcon(id, trap.subarray(0, start + data.length))).toBeNull();
});
