/**
 * Останній абзац відповіді Claude простим текстом. Таблиці, списки й заголовки пропускаємо: те саме
 * людина вже бачить на сторінці.
 */
export function closingWords(answer: string, limit = 280): string {
  const paragraphs = answer
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter((part) => part && !/^([|#>]|[-*•]\s|\d+[.)]\s)/.test(part));
  const last = (paragraphs.at(-1) ?? '').replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ');
  return last.length > limit ? `${last.slice(0, limit).replace(/\s\S*$/, '')}…` : last;
}
