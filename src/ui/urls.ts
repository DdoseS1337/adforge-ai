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

/** Адреса студії: для якого товару сценарії і який із них відкрито. */
export const studioUrl = (
  workspace: string,
  params: { product?: string | null; script?: string | null } = {},
) => withParams(`/${workspace}/studio`, params);

/** Сторінка студії довга, тож адреса веде одразу до заголовка сценарію. */
export const scriptUrl = (
  workspace: string,
  { id, productId }: { id: string; productId: string },
) => `${studioUrl(workspace, { product: productId, script: id })}#script-${id}`;

export const ideaUrl = (workspace: string, no: number) => `/${workspace}/ideas?idea=${no}`;

/** Результати рекламного кабінету й файл, який у ньому відкрито. */
export const creativesUrl = (
  workspace: string,
  params: { account?: string | null; creative?: number | null } = {},
) => withParams(`/${workspace}/creatives`, params);

/** Окремі картинки студії: для якого товару й за якою ідеєю малюємо, який файл відкрито. */
export const picturesUrl = (
  workspace: string,
  params: { product?: string | null; idea?: number | null; shot?: string | null } = {},
) => withParams(`/${workspace}/studio/pictures`, params);

/** Кадр сценарію картинкою. Відбиток вмісту змінюється разом із нею, тож браузер її береже. */
export const stillUrl = (workspace: string, script: string, shot: number, version: string) =>
  withParams(`/api/${workspace}/script/${script}/still`, { shot, v: version });
