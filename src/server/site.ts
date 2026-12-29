import { type LookupOptions, lookup } from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { brotliDecompressSync, gunzipSync, inflateSync } from 'node:zlib';
import { type Homepage, parseHomepage } from '@/domain/homepage';
import { isMetaMedia } from '@/domain/links';
import { MAX_IMAGE_BYTES } from './media';

/**
 * Читає головну сторінку сайту бренду: один запит на прохання людини, як перегляд посилання
 * в месенджері. Адресу вводить людина, тож внутрішню мережу закрито: перевіряємо саме ту
 * адресу, до якої під'єднуємось, і на кожному переспрямуванні знову.
 */

const privateNetworks = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const) {
  privateNetworks.addSubnet(network, prefix, 'ipv4');
}
for (const [network, prefix] of [
  ['::', 128],
  ['::1', 128],
  ['64:ff9b::', 96],
  ['2001:db8::', 32],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
] as const) {
  privateNetworks.addSubnet(network, prefix, 'ipv6');
}

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  return family !== 0 && !privateNetworks.check(address, family === 6 ? 'ipv6' : 'ipv4');
}

const publicLookup: LookupFunction = (hostname, options: LookupOptions, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, '', 4);
    const allowed = addresses.filter(({ address }) => isPublicAddress(address));
    const first = allowed[0];
    if (!first) return callback(new Error('Адреса веде у внутрішню мережу'), '', 4);
    if (options.all) return callback(null, allowed);
    callback(null, first.address, first.family);
  });
};

type Page = { url: string; status: number; contentType: string; body: Buffer };

function get(
  url: URL,
  maxBytes: number,
  accept: string,
  signal: AbortSignal,
): Promise<Page & { location?: string }> {
  return new Promise((resolve, reject) => {
    const client = url.protocol === 'https:' ? https : http;
    const request = client.get(
      url,
      {
        lookup: publicLookup,
        signal,
        headers: {
          accept,
          'accept-encoding': 'gzip, br',
          'accept-language': 'uk,en;q=0.5',
          'user-agent': 'Mozilla/5.0 (compatible; LinkPreview/1.0)',
        },
      },
      (response) => {
        const chunks: Buffer[] = [];
        let size = 0;
        const finish = () =>
          resolve({
            url: url.toString(),
            status: response.statusCode ?? 0,
            contentType: response.headers['content-type'] ?? '',
            location: response.headers.location,
            body: decompress(Buffer.concat(chunks), response.headers['content-encoding']),
          });
        response.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > maxBytes) {
            response.destroy();
            reject(new Error('Сторінка завелика'));
            return;
          }
          chunks.push(chunk);
        });
        response.on('end', () => {
          try {
            finish();
          } catch (error) {
            reject(error);
          }
        });
        response.on('error', reject);
      },
    );
    request.on('error', reject);
  });
}

function decompress(body: Buffer, encoding: string | undefined): Buffer {
  const limit = { maxOutputLength: 12 * 1024 * 1024 };
  if (encoding === 'gzip') return gunzipSync(body, limit);
  if (encoding === 'br') return brotliDecompressSync(body, limit);
  if (encoding === 'deflate') return inflateSync(body, limit);
  return body;
}

async function fetchPublic(
  address: string,
  maxBytes: number,
  accept: string,
  allowed: (address: string) => boolean = () => true,
): Promise<Page> {
  const signal = AbortSignal.timeout(12_000);
  let url = new URL(address);
  for (let hop = 0; hop < 6; hop++) {
    const webPort = url.port === '' || url.port === '80' || url.port === '443';
    const named = !isIP(url.hostname.replace(/^\[|\]$/g, ''));
    if (!/^https?:$/.test(url.protocol) || !webPort || !named || !allowed(url.href)) {
      throw new Error('Така адреса не дозволена');
    }
    const page = await get(url, maxBytes, accept, signal);
    if (page.status < 300 || page.status >= 400 || !page.location) return page;
    url = new URL(page.location, url);
  }
  throw new Error('Забагато переспрямувань');
}

/**
 * Картинка оголошення. Беремо лише із серверів Meta: адресу дає модель, яка щойно читала чужі
 * тексти, і запит на довільний сайт міг би винести туди дані.
 */
export async function readAdImage(address: string): Promise<Buffer> {
  const file = await fetchPublic(address, MAX_IMAGE_BYTES, 'image/*', isMetaMedia);
  if (file.status !== 200) throw new Error(`Meta відповіла кодом ${file.status}`);
  return file.body;
}

/** Старі українські сайти досі трапляються у windows-1251. */
function decodeHtml(page: Page): string {
  const declared =
    page.contentType.match(/charset=["']?([\w-]+)/i)?.[1] ??
    page.body
      .subarray(0, 2048)
      .toString('latin1')
      .match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] ??
    'utf-8';
  try {
    return new TextDecoder(declared).decode(page.body);
  } catch {
    return page.body.toString('utf8');
  }
}

export type SiteReading =
  { ok: true; homepage: Homepage; icon: Buffer | null } | { ok: false; reason: string };

/** Сайти оголошують і значки, яких уже немає, тож пробуємо по черзі. */
async function readIcon(addresses: string[]): Promise<Buffer | null> {
  for (const address of addresses) {
    const file = await fetchPublic(address, 1024 * 1024, 'image/*').catch(() => null);
    if (file?.status === 200 && !/html/i.test(file.contentType)) return file.body;
  }
  return null;
}

export async function readSite(domain: string): Promise<SiteReading> {
  let reason = 'Сайт не відповів';
  for (const address of [`https://${domain}/`, `https://www.${domain}/`, `http://${domain}/`]) {
    try {
      const page = await fetchPublic(address, 6 * 1024 * 1024, 'text/html');
      if (page.status >= 400) {
        reason = `Сайт не пускає автоматичні запити (код ${page.status})`;
        break;
      }
      if (!/html/i.test(page.contentType)) {
        reason = 'За цією адресою не сторінка';
        break;
      }
      const homepage = parseHomepage(decodeHtml(page), page.url);
      return { ok: true, homepage, icon: await readIcon(homepage.iconUrls) };
    } catch {
      // Наступна спроба: без www, з www, без шифрування.
    }
  }
  return { ok: false, reason };
}
