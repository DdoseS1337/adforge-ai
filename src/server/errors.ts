/** Помилка, текст якої можна показати людині. */
export class UserError extends Error {}

/** Код помилки бази. undefined, якщо причина не в ній. */
export function databaseCode(error: unknown): string | undefined {
  const cause = error instanceof Error ? error.cause : undefined;
  return cause && typeof cause === 'object' && 'code' in cause ? String(cause.code) : undefined;
}
