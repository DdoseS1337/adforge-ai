import * as z from 'zod';
import { launchPack } from '@/server/launch';
import { findWorkspace } from '@/server/workspaces';

const choiceSchema = z.union([z.enum(['all', 'none']), z.coerce.number().int().positive()]);

/** Прийняте в студії одним архівом. `?idea=2` лишає одну ідею, `?idea=none` файли без ідеї. */
export async function GET(request: Request, context: RouteContext<'/api/[workspace]/pack'>) {
  const workspace = await findWorkspace((await context.params).workspace);
  const { data: choice } = choiceSchema.safeParse(
    new URL(request.url).searchParams.get('idea') ?? 'all',
  );
  const pack = workspace && choice && (await launchPack(workspace, choice));
  if (!pack) return new Response('Прийнятих файлів тут немає', { status: 404 });
  return new Response(pack.body, {
    headers: {
      'content-type': 'application/zip',
      'content-disposition': `attachment; filename="${pack.name}"`,
      'cache-control': 'private, no-store',
      'cross-origin-resource-policy': 'same-origin',
      'x-content-type-options': 'nosniff',
    },
  });
}
