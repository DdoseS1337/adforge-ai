import * as z from 'zod';
import { UserError } from '@/server/errors';
import { refusal } from '@/server/guard';
import { MAX_IMAGE_BYTES, MediaError } from '@/server/media';
import { addProduct } from '@/server/studio';
import { findWorkspace } from '@/server/workspaces';

const fields = z.object({
  name: z.string().trim().min(1, 'Впиши назву товару.').max(80, 'Назва задовга: до 80 знаків.'),
  // Права й дозволеність товару підтверджує людина: застосунок цього знати не може.
  allowed: z.literal('yes', 'Підтвердь, що фото твоє, а товар можна рекламувати.'),
});

const refuse = (error: string, status = 400) => Response.json({ error }, { status });

/** Додає товар у студію. Проксі цю адресу минає, тож звідки запит, перевіряємо тут. */
export async function POST(
  request: Request,
  context: RouteContext<'/api/[workspace]/upload/product'>,
) {
  const reason = refusal(request);
  if (reason) return refuse(reason, 403);
  if (Number(request.headers.get('content-length') ?? 0) > MAX_IMAGE_BYTES * 1.1) {
    return refuse('Фото більше за 25 МБ. Збережи менше.', 413);
  }
  const workspace = await findWorkspace((await context.params).workspace);
  if (!workspace) return refuse('Такого простору немає', 404);
  try {
    const form = await request.formData();
    const photo = form.get('photo');
    if (!(photo instanceof File) || photo.size === 0) return refuse('Додай фото товару.');
    const { name } = fields.parse({ name: form.get('name'), allowed: form.get('allowed') });
    return Response.json({
      id: await addProduct(workspace.id, { name, photo: await photo.bytes() }),
    });
  } catch (error) {
    if (error instanceof MediaError || error instanceof UserError) return refuse(error.message);
    if (error instanceof z.ZodError) {
      return refuse(error.issues[0]?.message ?? 'Дані форми не розпізнано');
    }
    throw error;
  }
}
