import { randomBytes } from 'node:crypto';
import type { Page } from '@/domain/meta-account';
import {
  type Answers,
  type Question as AnyQuestion,
  askConnector,
  type Connector,
} from './connector';

/** Офіційний конектор Meta Ads. */
const META: Connector = {
  title: 'meta-ads',
  name: 'Meta',
  // Усі запити одного запуску Meta просить позначати спільним кодом із 20 літер і цифр.
  stamp: () => ({
    client_conversation_id: randomBytes(15).toString('base64url').replace(/[-_]/g, 'x'),
  }),
  // Цих параметрів вона просить від кожної моделі.
  harmless: new Set([
    'client_conversation_id',
    'client_model',
    'advertiser_job',
    'advertiser_request',
    'tool_version_hash',
    'scheduled_task_run',
  ]),
};

/**
 * Лише читання. Конектор уміє й запускати та міняти рекламу, а режиму перегляду Meta не описує,
 * тому межу ставимо тут: Claude Code пустить тільки названі інструменти. Чужий текст у відповіді
 * ні до чого іншого його не спонукає.
 */
type Tool =
  | 'ads_library_search'
  | 'ads_get_ad_accounts'
  | 'ads_get_ad_entities'
  | 'ads_get_creatives'
  | 'ads_get_ad_images'
  | 'ads_get_ad_preview'
  | 'ads_account_get_activity_logs';

export type Question<T> = AnyQuestion<T, Tool>;

export const askMeta = <const Questions extends readonly Question<unknown>[]>(
  questions: Questions,
): Promise<Answers<Questions>> => askConnector(META, questions);

/** Довгий список Meta віддає сторінками: читаємо, доки є продовження. */
export async function askAllPages<T>(
  question: (next: { cursor?: string }) => Question<Page<T>>,
  cursor?: string,
): Promise<T[]> {
  const [page] = await askMeta([question(cursor ? { cursor } : {})]);
  if (!page) return [];
  return page.next ? [...page.rows, ...(await askAllPages(question, page.next))] : page.rows;
}
