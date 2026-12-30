import * as z from 'zod';
import { MAX_IMAGE_BYTES } from '@/server/media';
import { receive, refuse } from '@/server/receive';
import { addProductPhoto } from '@/server/scripts';

const fields = z.object({
  product: z.uuid(),
  label: z.string().trim().min(2, 'Підпиши, що на фото.').max(40, 'Підпис: до 40 знаків.'),
});

const LIMIT = { bytes: MAX_IMAGE_BYTES, message: 'Фото більше за 25 МБ. Збережи менше.' };

/** Додає до товару ще одне фото з підписом: вміст, деталь, інший бік. */
export async function POST(
  request: Request,
  context: RouteContext<'/api/[workspace]/upload/product-photo'>,
) {
  return receive(request, (await context.params).workspace, LIMIT, async ({ id }, form) => {
    const photo = form.get('photo');
    if (!(photo instanceof File) || photo.size === 0) return refuse('Додай фото.');
    const { product, label } = fields.parse({
      product: form.get('product'),
      label: form.get('label'),
    });
    const added = await addProductPhoto(id, product, { label, photo: await photo.bytes() });
    return Response.json({ id: added });
  });
}
