import * as z from 'zod';
import { drawScriptStill } from '@/server/scripts';
import { findWorkspace } from '@/server/workspaces';

const fields = z.object({ id: z.uuid(), shot: z.coerce.number().int().min(0).max(5) });

/** Удвічі ширше за найбільшу картинку кадру на сторінці. */
const WIDTH = 400;

/**
 * Кадр сценарію картинкою. Малюється на ходу, а відбиток вмісту в адресі дозволяє браузеру
 * тримати її скільки завгодно.
 */
export async function GET(
  request: Request,
  context: RouteContext<'/api/[workspace]/script/[id]/still'>,
) {
  const { workspace: slug, id } = await context.params;
  const query = new URL(request.url).searchParams;
  const asked = fields.safeParse({ id, shot: query.get('shot') });
  const workspace = asked.success ? await findWorkspace(slug) : null;
  if (!workspace || !asked.success) return new Response('Кадру не знайдено', { status: 404 });
  const picture = await drawScriptStill(workspace.id, id, asked.data.shot, WIDTH).catch(
    (error: unknown) => {
      console.error(error);
      return null;
    },
  );
  if (!picture) return new Response('Кадру не знайдено', { status: 404 });
  return new Response(new Uint8Array(picture), {
    headers: {
      'content-type': 'image/webp',
      'cache-control': query.has('v')
        ? 'private, max-age=31536000, immutable'
        : 'private, no-cache',
      'cross-origin-resource-policy': 'same-origin',
      'x-content-type-options': 'nosniff',
    },
  });
}
