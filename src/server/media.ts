import { createHash, randomUUID } from 'node:crypto';
import { access, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import decodeIco from 'decode-ico';
import sharp from 'sharp';
import { env } from './env';
import { PREVIEW_SIDE } from './schema';

export const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 150 * 1024 * 1024;

const IMAGE_TYPES: Record<string, string> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  heif: 'image/avif',
};

export type StoredFile = {
  kind: 'image' | 'video';
  sha256: string;
  mime: string;
  bytes: number;
  width: number | null;
  height: number | null;
  preview: number[] | null;
};

/** Зрозуміла людині причина, чому файл не збережено. */
export class MediaError extends Error {}

/** Файли лежать за простором і відбитком вмісту: та сама картинка двічі місця не займає. */
function location(workspaceId: string, sha256: string, variant = '') {
  return path.join(/* turbopackIgnore: true */ env.mediaDir, workspaceId, `${sha256}${variant}`);
}

const THUMBNAIL = '.thumb.webp';
const ICON = '.icon.webp';
const VOICE = '.voice.wav';

async function exists(file: string) {
  return access(file).then(
    () => true,
    () => false,
  );
}

async function write(file: string, bytes: Uint8Array) {
  if (await exists(file)) return;
  await mkdir(path.dirname(file), { recursive: true });
  // Спершу поруч, потім перейменування: обірваний запис не лишить половину файла.
  const partial = `${file}.${randomUUID()}.part`;
  await writeFile(partial, bytes);
  await rename(partial, file);
}

const writing = new Map<string, Promise<void>>();

/**
 * Однаковий файл кілька робіт можуть класти водночас, а замінити його в цю мить Windows не дає.
 * Тож пише лише перша, решта чекає на неї.
 */
function store(file: string, bytes: Uint8Array): Promise<void> {
  const begun = writing.get(file);
  if (begun) return begun;
  const written = write(file, bytes).finally(() => writing.delete(file));
  writing.set(file, written);
  return written;
}

const digest = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

/** Тип відео за вмістом. null, якщо це не відео. */
export function videoType(bytes: Uint8Array): string | null {
  const text = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (text(4, 8) === 'ftyp') return text(8, 12) === 'qt  ' ? 'video/quicktime' : 'video/mp4';
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return 'video/webm';
  }
  return null;
}

function decode(bytes: Uint8Array) {
  return sharp(bytes, { limitInputPixels: 80_000_000 }).autoOrient();
}

const thumbnailOf = (image: Uint8Array) =>
  decode(image)
    .resize(640, 960, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();

async function storeImage(workspaceId: string, bytes: Uint8Array): Promise<StoredFile> {
  if (bytes.byteLength > MAX_IMAGE_BYTES) {
    throw new MediaError('Картинка більша за 25 МБ. Збережи меншу.');
  }

  let info: Awaited<ReturnType<ReturnType<typeof decode>['metadata']>>;
  let preview: Buffer;
  let thumbnail: Buffer;
  try {
    info = await decode(bytes).metadata();
    [preview, thumbnail] = await Promise.all([
      decode(bytes)
        .greyscale()
        .resize(PREVIEW_SIDE, PREVIEW_SIDE, { fit: 'fill' })
        .raw()
        .toBuffer(),
      thumbnailOf(bytes),
    ]);
  } catch {
    throw new MediaError('Не вдалося прочитати картинку: файл пошкоджений або завеликий.');
  }
  const mime = IMAGE_TYPES[info.format];
  if (!mime) throw new MediaError('Підходять JPEG, PNG, WebP, GIF та AVIF.');

  const sha256 = digest(bytes);
  await store(location(workspaceId, sha256), bytes);
  await store(location(workspaceId, sha256, THUMBNAIL), thumbnail);
  return {
    kind: 'image',
    sha256,
    mime,
    bytes: bytes.byteLength,
    width: info.autoOrient.width,
    height: info.autoOrient.height,
    preview: [...preview],
  };
}

/** Тип визначаємо за вмістом, а не за назвою чи заявленим типом файла. */
export async function storeUpload(workspaceId: string, bytes: Uint8Array): Promise<StoredFile> {
  if (bytes.byteLength === 0) throw new MediaError('Файл порожній.');
  const mime = videoType(bytes);
  // AVIF теж починається з ftyp, але це картинка.
  const brand = String.fromCharCode(...bytes.subarray(8, 12));
  if (!mime || brand === 'avif' || brand === 'avis') return storeImage(workspaceId, bytes);

  if (bytes.byteLength > MAX_VIDEO_BYTES) {
    throw new MediaError('Відео більше за 150 МБ. Збережи коротший фрагмент.');
  }
  const sha256 = digest(bytes);
  await store(location(workspaceId, sha256), bytes);
  return {
    kind: 'video',
    sha256,
    mime,
    bytes: bytes.byteLength,
    width: null,
    height: null,
    preview: null,
  };
}

/** Обкладинка ролика: кадр, за яким його впізнають серед інших файлів. */
export async function storeCover(workspaceId: string, sha256: string, frame: Uint8Array) {
  await store(location(workspaceId, sha256, THUMBNAIL), await thumbnailOf(frame));
}

/** Значки сайтів часто лежать у .ico, якого sharp не знає: беремо з нього найбільшу картинку. */
function decodeIcon(bytes: Uint8Array) {
  const file = Buffer.from(bytes);
  if (file.readUInt32BE(0) !== 0x00000100) return decode(bytes);
  // Картинки не важать більше за сам файл. Якщо важать, це пастка, щоб забити памʼять.
  const weights = Array.from({ length: file.readUInt16LE(4) }, (_, index) =>
    file.readUInt32LE(14 + 16 * index),
  );
  if (weights.reduce((sum, weight) => sum + weight, 0) > file.length) {
    throw new Error('Зіпсований значок');
  }
  const [largest] = decodeIco(bytes).sort((a, b) => b.width - a.width || b.bpp - a.bpp);
  if (!largest) throw new Error('Порожній значок');
  if (largest.type === 'png') return decode(largest.data);
  const { data, width, height } = largest;
  return sharp(data, { raw: { width, height, channels: 4 } });
}

/** Значок сайту. null, якщо формат не підходить: тоді показуємо першу літеру назви. */
export async function storeIcon(workspaceId: string, bytes: Uint8Array): Promise<string | null> {
  try {
    const icon = await decodeIcon(bytes)
      .resize(96, 96, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } })
      .webp({ quality: 90 })
      .toBuffer();
    const sha256 = digest(icon);
    await store(location(workspaceId, sha256, ICON), icon);
    return sha256;
  } catch {
    return null;
  }
}

/** Репліка диктора. `key` це відбиток слів і голосу, а не самого запису. */
export const storeVoice = (workspaceId: string, key: string, wav: Uint8Array) =>
  store(location(workspaceId, key, VOICE), wav);

const SUFFIXES = { original: '', thumbnail: THUMBNAIL, icon: ICON, voice: VOICE };
export type FileVariant = keyof typeof SUFFIXES;

export const filePath = (workspaceId: string, sha256: string, variant: FileVariant): string =>
  location(workspaceId, sha256, SUFFIXES[variant]);

export async function deleteFiles(workspaceId: string, sha256: string) {
  await Promise.all(
    ['', THUMBNAIL].map((variant) => rm(location(workspaceId, sha256, variant), { force: true })),
  );
}

/** Картинка для розбору: довша сторона до 1568 px, більше модель однаково зменшить. */
export async function imageForModel(workspaceId: string, sha256: string, side = 1568) {
  const data = await decode(await readFile(filePath(workspaceId, sha256, 'original')))
    .resize(side, side, { fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 85 })
    .toBuffer();
  return { data: data.toString('base64'), mimeType: 'image/jpeg' };
}
