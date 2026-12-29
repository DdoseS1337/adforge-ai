import * as z from 'zod';
import { DIMENSIONS, type Dimension, describeDimension, valueKeys } from './taxonomy';

const isoDate = z.iso.date();

function tagSchema(dimension: Dimension) {
  return z
    .object({
      value: z.enum(valueKeys(dimension)).nullable().describe(describeDimension(dimension)),
      evidence: z
        .string()
        .trim()
        .max(200)
        .describe('Що саме на креативі це доводить: цитата тексту або опис кадру'),
    })
    .refine((tag) => tag.value === null || tag.evidence.length > 0, {
      message: 'Для кожного значення потрібен доказ. Якщо доказу немає, постав value: null',
      path: ['evidence'],
    });
}

const tagsShape = Object.fromEntries(
  DIMENSIONS.map((dimension) => [dimension, tagSchema(dimension)]),
) as Record<Dimension, ReturnType<typeof tagSchema>>;

export const analysisSchema = z.object({
  summary: z
    .string()
    .trim()
    .min(5)
    .max(200)
    .describe('Що показано й про що мова, до 12 слів, без назви бренду'),
  advertiser: z
    .string()
    .trim()
    .max(120)
    .nullish()
    .describe('Назва рекламодавця, якщо її видно на знімку'),
  headline: z.string().trim().max(300).nullish().describe('Головний текст на самому креативі'),
  body: z.string().trim().max(3000).nullish().describe('Текст оголошення поза креативом'),
  offer: z
    .string()
    .trim()
    .max(200)
    .nullish()
    .describe('Дослівна пропозиція: ціна, знижка, подарунок'),
  products: z
    .array(z.string().trim().min(1).max(80))
    .max(6)
    .default([])
    .describe('Які товари показано'),
  language: z.enum(['uk', 'ru', 'en', 'other']).nullish(),
  startedAt: isoDate
    .nullish()
    .describe('Дата початку показу, якщо її видно на знімку бібліотеки реклами'),
  libraryId: z
    .string()
    .regex(/^\d{6,20}$/)
    .nullish()
    .describe('Ідентифікатор бібліотеки реклами, якщо його видно'),
  tags: z.object(tagsShape),
  whyItMayWork: z
    .string()
    .trim()
    .min(5)
    .max(500)
    .describe('Чому це може працювати. Припущення, а не доведений факт'),
  take: z
    .string()
    .trim()
    .min(5)
    .max(400)
    .describe('Який прийом можна взяти для свого бренду, не копіюючи картинку чи текст'),
  risk: z
    .string()
    .trim()
    .max(300)
    .nullish()
    .describe('Ризик: правила платформ, перебільшена обіцянка, чужі права'),
});

export type Analysis = z.infer<typeof analysisSchema>;

export const ideaSchema = z.object({
  title: z.string().trim().min(3).max(120).describe('Коротка назва ідеї'),
  product: z.string().trim().max(160).default('').describe('Для якого нашого товару'),
  hookText: z
    .string()
    .trim()
    .max(300)
    .default('')
    .describe('Готовий головний текст. Невідомий факт заміни пропуском: «___ років гарантії»'),
  scene: z.string().trim().max(1500).default('').describe('Що в кадрі, крок за кроком, до 60 слів'),
  offer: z.string().trim().max(200).default(''),
  cta: z.string().trim().max(120).default('').describe('Напис на кнопці, 1-4 слова'),
  why: z
    .string()
    .trim()
    .max(800)
    .default('')
    .describe(
      'На що спирається ідея й що перевіряємо. Якщо в тексті є пропуски, наприкінці: «Уточнити: …»',
    ),
});

export type IdeaInput = z.infer<typeof ideaSchema>;

export const IDEA_STATUSES = {
  new: 'Нова',
  making: 'Робимо',
  launched: 'Запущено',
  rejected: 'Відхилено',
} as const;

export type IdeaStatus = keyof typeof IDEA_STATUSES;
