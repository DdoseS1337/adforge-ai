export const mediaUrl = (workspace: string, id: string, size: 'small' | 'full' = 'small') =>
  `/api/${workspace}/media/${id}${size === 'small' ? '?small' : ''}`;

export const iconUrl = (workspace: string, sha256: string) => `/api/${workspace}/icon/${sha256}`;

/** Файл студії: зменшений, повний або для збереження на диск. */
export const shotUrl = (
  workspace: string,
  id: string,
  size: 'small' | 'full' | 'download' = 'small',
) => `/api/${workspace}/shot/${id}${size === 'full' ? '' : `?${size}`}`;

/** Прийняті файли одним архівом: однієї ідеї, без ідеї або всі. */
export const packUrl = (workspace: string, idea: number | 'none' | 'all') =>
  `/api/${workspace}/pack?idea=${idea}`;

/** Фото товару або його вирізаний вигляд за відбитком файла. */
export const productUrl = (workspace: string, sha256: string, size: 'small' | 'full' = 'small') =>
  `/api/${workspace}/product/${sha256}${size === 'small' ? '?small' : ''}`;

type Params = Record<string, string | number | null>;

/** Порожні значення прибирають параметр. */
function withParams(path: string, params: Params) {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value !== null && value !== '') query.set(name, String(value));
  }
  const text = query.toString();
  return `${path}${text ? `?${text}` : ''}`;
}

/** Адреса дошки з фільтром. */
export const boardUrl = (workspace: string, params: Params = {}) =>
  withParams(`/${workspace}`, params);

/** Адреса студії: за якою ідеєю малюємо і який файл відкрито. */
export const studioUrl = (
  workspace: string,
  params: { idea?: number | null; shot?: string | null } = {},
) => withParams(`/${workspace}/studio`, params);
