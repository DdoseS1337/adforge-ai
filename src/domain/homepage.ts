import { type HTMLElement, parse } from 'node-html-parser';
import { latin } from './slug';
import { type Socials, socialProfile } from './socials';

export type Homepage = {
  name: string | null;
  description: string | null;
  /** Від найкращого до запасного. */
  iconUrls: string[];
  socials: Socials;
};

function attribute(root: HTMLElement, selector: string, name: string): string | null {
  return root.querySelector(selector)?.getAttribute(name)?.trim() || null;
}

function absolute(href: string, base: string): URL | null {
  try {
    const url = new URL(href, base);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
  } catch {
    return null;
  }
}

/** Те саме слово в доменах пишуть по-різному: «Гілка» це і hilka, і gilka. */
const sound = (text: string) =>
  latin(text).replaceAll('-', '').replace(/[yj]/g, 'i').replaceAll('h', 'g');

/** Усі фрази від одного до чотирьох слів поспіль. */
function phrases(words: string[]): string[] {
  return words.flatMap((_, from) =>
    [1, 2, 3, 4]
      .filter((length) => from + length <= words.length)
      .map((length) => words.slice(from, from + length).join(' ')),
  );
}

/**
 * Свою назву бренд зазвичай пише так само, як домен. Тож у рядку «Інтернет-магазин термосів
 * Північ» на pivnich.example назвою є «Північ», а решта це слова для пошуку.
 */
function nameLikeDomain(texts: string[], url: string): string | null {
  const host = new URL(url).hostname.replace(/^www\./, '');
  const label = host
    .split('.')
    .slice(0, -1)
    .reduce((longest, part) => (part.length > longest.length ? part : longest), '');
  // «Pivnich.example» одним словом це сам домен, тож лишаємо з нього тільки назву.
  const nameOnly = (word: string) =>
    word.split('.').find((part) => sound(part) === sound(label)) ?? word;
  const all = texts.flatMap((text) => phrases(text.slice(0, 500).split(/\s+/).map(nameOnly)));
  const names = [sound(host), sound(label)]
    .flatMap((wanted) => all.filter((phrase) => sound(phrase) === wanted))
    .map((phrase) => phrase.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''));
  // Українське слово з малої літери це товар, а не бренд: «свіжа кава» на kava.example.
  return (
    names.find((name) => /\p{Lu}/u.test(name)) ?? names.find((name) => /[a-z]/.test(name)) ?? null
  );
}

/** Назву бренду зазвичай ставлять останньою або першою частиною заголовка. */
function nameFromTitle(title: string): string | null {
  const parts = title
    .split(/\s+[|•·—–-]\s+|\s*[|•]\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length < 2) return title.length <= 40 ? title : null;
  return parts.reduce((shortest, part) => (part.length < shortest.length ? part : shortest));
}

export function parseHomepage(html: string, baseUrl: string): Homepage {
  const root = parse(html, { comment: false });
  const meta = (key: string) =>
    attribute(root, `meta[property="${key}"]`, 'content') ??
    attribute(root, `meta[name="${key}"]`, 'content');

  const title = root.querySelector('title')?.text.replace(/\s+/g, ' ').trim() || null;
  const siteName = meta('og:site_name');
  const description = meta('description') ?? meta('og:description');
  const name =
    nameLikeDomain(
      [siteName, title, meta('og:title'), description].filter((text) => text !== null),
      baseUrl,
    ) ?? (siteName ? (nameFromTitle(siteName) ?? siteName) : title && nameFromTitle(title));

  const icons = root
    .querySelectorAll('link[rel]')
    .filter((link) => /(^|\s)(icon|apple-touch-icon)(\s|$)/i.test(link.getAttribute('rel') ?? ''))
    .map((link) => ({
      href: link.getAttribute('href') ?? '',
      size:
        Number.parseInt(link.getAttribute('sizes') ?? '', 10) ||
        (/apple/i.test(link.getAttribute('rel') ?? '') ? 180 : 16),
    }))
    .filter(
      (icon) => icon.href && !icon.href.startsWith('data:') && !/\.svg(\?|$)/i.test(icon.href),
    )
    .sort((a, b) => b.size - a.size);
  const iconUrls = [...icons.slice(0, 2).map((icon) => icon.href), '/favicon.ico']
    .map((href) => absolute(href, baseUrl)?.toString())
    .filter((url) => url !== undefined);

  const socials: Socials = {};
  for (const anchor of root.querySelectorAll('a[href]')) {
    const url = absolute(anchor.getAttribute('href') ?? '', baseUrl);
    const profile = url && socialProfile(url);
    if (profile) socials[profile.network] ??= profile.url;
  }

  return {
    name: name?.slice(0, 80) ?? null,
    description: description?.slice(0, 300) ?? null,
    iconUrls: [...new Set(iconUrls)],
    socials,
  };
}
