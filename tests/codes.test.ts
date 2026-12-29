import { expect, it } from 'vitest';
import { ideaSchema } from '@/domain/analysis';
import { ideaBrief } from '@/domain/brief';
import { adCode, ideaCode } from '@/domain/codes';
import { slugify } from '@/domain/slug';

it('коди мають сталу довжину', () => {
  expect([adCode(7), adCode(1234), ideaCode(7)]).toEqual(['К-007', 'К-1234', 'AF-0007']);
});

it('ТЗ показує лише заповнене й завжди нагадує код', () => {
  const idea = ideaSchema.parse({ title: 'Замір на балконі', hookText: 'Залили о 8:00' });
  expect(ideaBrief({ ...idea, no: 3, sources: [{ no: 5 }, { no: 12 }] }).split('\n')).toEqual([
    'AF-0003 Замір на балконі',
    'Головний текст: Залили о 8:00',
    'На що спирається: К-005, К-012',
    'Назва оголошення починається з AF-0003. Чужі картинки й тексти не копіюємо, лише прийом.',
  ]);
});

it.each([
  ['Лісова Кружка', 'lisova-kruzhka'],
  ['  Shop & Co.  ', 'shop-co'],
  ['Їжак і Щастя', 'izhak-i-shchastia'],
  ['🙂', 'prostir'],
])('адреса простору «%s» → %s', (name, slug) => expect(slugify(name)).toBe(slug));
