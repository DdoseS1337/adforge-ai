import type { IdeaInput } from './analysis';
import { adCode, ideaCode } from './codes';

/** ТЗ одним текстом, щоб вставити в чат або задачу. Порожні поля не показуємо. */
export function ideaBrief(idea: IdeaInput & { no: number; sources: { no: number }[] }): string {
  const lines: [string, string][] = [
    ['Товар', idea.product],
    ['Головний текст', idea.hookText],
    ['Що в кадрі', idea.scene],
    ['Пропозиція', idea.offer],
    ['Заклик', idea.cta],
    ['Чому це варто спробувати', idea.why],
    ['На що спирається', idea.sources.map((source) => adCode(source.no)).join(', ')],
  ];
  return [
    `${ideaCode(idea.no)} ${idea.title}`,
    ...lines.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`),
    `Назва оголошення починається з ${ideaCode(idea.no)}. Чужі картинки й тексти не копіюємо, лише прийом.`,
  ].join('\n');
}
