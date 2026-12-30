import * as z from 'zod';
import { MAX_VIDEO_BYTES } from '@/server/media';
import { receive, refuse } from '@/server/receive';
import { addTake } from '@/server/scripts';

const fields = z.object({ script: z.uuid(), shot: z.coerce.number().int().min(0).max(5) });

const LIMIT = {
  bytes: MAX_VIDEO_BYTES,
  message: 'Відео більше за 150 МБ. Збережи коротший фрагмент.',
};

/** Приймає відео з телефона для кадру сценарію. */
export async function POST(
  request: Request,
  context: RouteContext<'/api/[workspace]/upload/take'>,
) {
  return receive(request, (await context.params).workspace, LIMIT, async ({ id }, form) => {
    const video = form.get('video');
    if (!(video instanceof File) || video.size === 0) return refuse('Додай відео.');
    if (video.size > MAX_VIDEO_BYTES) return refuse(LIMIT.message, 413);
    const { script, shot } = fields.parse({ script: form.get('script'), shot: form.get('shot') });
    return Response.json({ id: await addTake(id, script, shot, await video.bytes()) });
  });
}
