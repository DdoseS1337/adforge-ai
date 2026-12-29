export const SOCIAL_LABELS = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  telegram: 'Telegram',
} as const;

export type SocialNetwork = keyof typeof SOCIAL_LABELS;
export type Socials = Partial<Record<SocialNetwork, string>>;

const NETWORK_HOSTS: Record<string, SocialNetwork> = {
  'facebook.com': 'facebook',
  'fb.com': 'facebook',
  'instagram.com': 'instagram',
  'tiktok.com': 'tiktok',
  'youtube.com': 'youtube',
  't.me': 'telegram',
  'telegram.me': 'telegram',
};

/** Кнопки «поділитися», окремі дописи та службові адреси не є сторінками бренду. */
const NOT_A_PROFILE =
  /^\/(ads|sharer|share|dialog|plugins|tr|groups|events|watch|live|shorts|embed|results|playlist|feed|reel|reels|stories|story|permalink|photo|explore|accounts|login|policies|help|privacy|legal|business|intent|hashtag|joinchat|iv)(\.php)?(\/|$)/i;

/** Перед іменем буває розділ, а після нього номер: /c/pivnich, /people/Pivnich/100. */
const PAGE = /^\/(?:(?:people|pages|pg|p|c|user|channel|s)\/)?([^/]+)(?:\/\d+\b)?/i;

/** Сторінка бренду в соцмережі. Саму її не читаємо, тож назвати бренд можемо лише імʼям з адреси. */
export type Profile = { network: SocialNetwork; url: string; handle: string };

export function socialProfile(url: URL): Profile | null {
  const host = url.hostname.toLowerCase().replace(/^(www|m|uk-ua|uk|web)\./, '');
  const network = NETWORK_HOSTS[host];
  const [path, name] = url.pathname.match(PAGE) ?? [];
  if (!network || !path || !name || NOT_A_PROFILE.test(url.pathname)) return null;
  if (network === 'tiktok' && !name.startsWith('@')) return null;
  if (network === 'instagram' && path.startsWith('/p/')) return null;
  if (name.toLowerCase() === 'profile.php') {
    const id = url.searchParams.get('id');
    if (!id) return null;
    return { network, url: `https://www.facebook.com/profile.php?id=${id}`, handle: id };
  }
  const site = network === 'telegram' ? 't.me' : `www.${network}.com`;
  const handle = readable(name).replace(/^@/, '').slice(0, 80);
  return {
    network,
    url: `https://${site}${path}`,
    // Facebook пише назву сторінки через дефіси й інколи з номером: «Tepla-Chashka-100063726278217».
    handle: network === 'facebook' ? handle.replace(/-\d{6,}$/, '').replaceAll('-', ' ') : handle,
  };
}

function readable(name: string): string {
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

const PLATFORMS = [
  ...Object.keys(NETWORK_HOSTS),
  'youtu.be',
  'x.com',
  'twitter.com',
  'threads.com',
  'threads.net',
  'linkedin.com',
];

/** Домен соцмережі не буває сайтом бренду. */
export function isPlatform(domain: string): boolean {
  return PLATFORMS.some((platform) => domain === platform || domain.endsWith(`.${platform}`));
}
