import { env } from './env';

const LOCAL_HOSTS = ['127.0.0.1', 'localhost', '[::1]'];

function hostname(host: string): string {
  return host.replace(/:\d+$/, '').toLowerCase();
}

/**
 * Застосунок поки без входу й відкритий лише для цього компʼютера. Чужа сторінка в браузері
 * може спробувати звернутися до нього, тому перевіряємо, на яке ім'я прийшов запит і звідки.
 * Повертає причину відмови або null.
 */
export function refusal(request: Request): string | null {
  const host = request.headers.get('host') ?? '';
  if (![...LOCAL_HOSTS, ...env.allowedHosts].includes(hostname(host))) {
    return 'Цей хост не дозволений. Додай його в ALLOWED_HOSTS, якщо він твій.';
  }
  if (request.method === 'GET' || request.method === 'HEAD') return null;

  const origin = request.headers.get('origin');
  if (origin && URL.parse(origin)?.host !== host) return 'Запит з іншого сайту відхилено.';
  if (request.headers.get('sec-fetch-site') === 'cross-site') {
    return 'Запит з іншого сайту відхилено.';
  }
  return null;
}
