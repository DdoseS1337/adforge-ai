import * as z from 'zod';
import { MAX_IMAGE_BYTES } from '@/server/media';
import { receive, refuse } from '@/server/receive';
import { addProduct } from '@/server/studio';

const fields = z.object({
  name: z.string().trim().min(1, 'Впиши назву товару.').max(80, 'Назва задовга: до 80 знаків.'),
  // Права й дозволеність товару підтверджує людина: застосунок цього знати не може.
  allowed: z.literal('yes', 'Підтвердь, що фото твоє, а товар можна рекламувати.'),
});

const LIMIT = { bytes: MAX_IMAGE_BYTES, message: 'Фото більше за 25 МБ. Збережи менше.' };

/** Додає товар у студію. */
export async function POST(
  request: Request,
  context: RouteContext<'/api/[workspace]/upload/product'>,
) {
  return receive(request, (await context.params).workspace, LIMIT, async ({ id }, form) => {
    const photo = form.get('photo');
    if (!(photo instanceof File) || photo.size === 0) return refuse('Додай фото товару.');
    const { name } = fields.parse({ name: form.get('name'), allowed: form.get('allowed') });
    return Response.json({ id: await addProduct(id, { name, photo: await photo.bytes() }) });
  });
}
