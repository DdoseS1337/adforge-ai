import { isPlatform, type Profile, socialProfile } from './socials';

export const SOURCES = {
  meta: 'Meta',
  google: 'Google',
  tiktok: 'TikTok',
  other: 'Інше',
} as const;

export type Source = keyof typeof SOURCES;

/**
 * Бібліотека реклами Meta: за сторінкою бренду точно, за сайтом та реклама, що веде на нього,
 * за назвою приблизно. Шукаємо цілу фразу: інакше Meta бере слова окремо й показує чужих.
 */
export function metaLibraryUrl(input: {
  pageId?: string | null;
  domain?: string | null;
  name: string;
  country: string;
}) {
  const url = new URL('https://www.facebook.com/ads/library/');
  url.searchParams.set('active_status', 'active');
  url.searchParams.set('ad_type', 'all');
  url.searchParams.set('country', input.country);
  url.searchParams.set('media_type', 'all');
  if (input.pageId) {
    url.searchParams.set('search_type', 'page');
    url.searchParams.set('view_all_page_id', input.pageId);
  } else {
    url.searchParams.set('q', `"${(input.domain ?? input.name).replaceAll('"', '')}"`);
    url.searchParams.set('search_type', 'keyword_exact_phrase');
  }
  return url.toString();
}

/** Куди веде реклама: коротко, як у рядку браузера. null, якщо це не адреса сайту. */
export function pageLabel(address: string): string | null {
  const url = URL.canParse(address) ? new URL(address) : null;
  if (!url || !/^https?:$/.test(url.protocol)) return null;
  const path = url.pathname === '/' ? '' : url.pathname;
  try {
    return url.host + decodeURI(path);
  } catch {
    return url.host + path;
  }
}

export function metaAdUrl(libraryId: string) {
  return `https://www.facebook.com/ads/library/?id=${libraryId}`;
}

export function googleLibraryUrl(input: { domain: string; country: string }) {
  const url = new URL('https://adstransparency.google.com/');
  url.searchParams.set('region', input.country);
  url.searchParams.set('domain', input.domain);
  return url.toString();
}

export type ParsedAdLink = {
  source: Source;
  link: string;
  externalId: string | null;
  pageId: string | null;
};

const ID = /^\d{5,20}$/;

function idParam(url: URL, name: string): string | null {
  const value = url.searchParams.get(name);
  return value && ID.test(value) ? value : null;
}

/** Розбирає вставлене посилання. Повертає null, якщо це не адреса сторінки. */
export function parseAdLink(text: string): ParsedAdLink | null {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

  const host = url.hostname.replace(/^www\./, '');
  const link = url.toString();
  const under = (domain: string) => host === domain || host.endsWith(`.${domain}`);

  if (under('facebook.com') && url.pathname.startsWith('/ads/library')) {
    return {
      source: 'meta',
      link,
      externalId: idParam(url, 'id'),
      pageId: idParam(url, 'view_all_page_id'),
    };
  }
  if (host === 'adstransparency.google.com') {
    const creative = url.pathname.match(/\/creative\/(CR\d+)/)?.[1] ?? null;
    return { source: 'google', link, externalId: creative, pageId: null };
  }
  if (under('tiktok.com')) return { source: 'tiktok', link, externalId: null, pageId: null };
  if (under('facebook.com') || under('instagram.com')) {
    return { source: 'meta', link, externalId: null, pageId: null };
  }
  return { source: 'other', link, externalId: null, pageId: null };
}

function address(text: string): URL | null {
  const raw = text.trim();
  if (!raw || /\s/.test(raw)) return null;
  try {
    return new URL(raw.includes('://') ? raw : `https://${raw}`);
  } catch {
    return null;
  }
}

/** «https://www.Shop.ua/path» → «shop.ua». null, якщо це не домен або домен соцмережі. */
export function normalizeDomain(text: string): string | null {
  const domain = address(text)
    ?.hostname.replace(/^www\./, '')
    .replace(/\.$/, '');
  if (!domain?.includes('.') || /^[\d.]+$/.test(domain) || domain.includes(':')) return null;
  return isPlatform(domain) ? null : domain;
}

/** Чи лежить файл на серверах, з яких Meta показує картинки реклами. */
export function isMetaMedia(text: string): boolean {
  const url = address(text);
  return url?.protocol === 'https:' && /\.(fbcdn\.net|cdninstagram\.com)$/.test(url.hostname);
}

/** Де шукати бренд: на його сайті або, якщо сайту немає, на сторінці в соцмережі. */
export type Site = { domain: string } | { profile: Profile };

/** Пояснення для людини, коли адреса не підійшла. */
export const SITE_EXPECTED =
  'Потрібен сайт або сторінка в Instagram, Facebook, TikTok, YouTube чи Telegram.';

export function parseSite(text: string): Site | null {
  const url = address(text);
  const profile = url && socialProfile(url);
  if (profile) return { profile };
  const domain = normalizeDomain(text);
  return domain ? { domain } : null;
}

/** Розбирає список сайтів і сторінок: по одному в рядку, через кому або пробіл. */
export function parseSites(text: string): { sites: Site[]; rejected: string[] } {
  const sites = new Map<string, Site>();
  const rejected: string[] = [];
  for (const line of text.split(/[\n,;]+/).map((part) => part.trim())) {
    if (!line) continue;
    const words = line.split(/\s+/).map((word) => ({ word, site: parseSite(word) }));
    for (const { site } of words) {
      if (site) sites.set('domain' in site ? site.domain : site.profile.url.toLowerCase(), site);
    }
    // Рядок без жодної адреси це звичайний текст, тож повертаємо його цілим.
    const bad = words.filter(({ site }) => !site).map(({ word }) => word);
    rejected.push(...(bad.length === words.length ? [line] : bad));
  }
  return { sites: [...sites.values()], rejected };
}
