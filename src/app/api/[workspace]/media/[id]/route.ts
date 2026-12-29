import * as z from 'zod';
import { findMedia } from '@/server/ads';
import { serveFile } from '@/server/serve-file';
import { findWorkspace } from '@/server/workspaces';

export async function GET(request: Request, context: RouteContext<'/api/[workspace]/media/[id]'>) {
  const { workspace: slug, id } = await context.params;
  const workspace = await findWorkspace(slug);
  const found = workspace && z.uuid().safeParse(id).success && (await findMedia(workspace.id, id));
  if (!found) return new Response('Файл не знайдено', { status: 404 });

  const small = new URL(request.url).searchParams.has('small') && found.kind !== 'video';
  return serveFile(request, {
    workspaceId: found.workspaceId,
    sha256: found.sha256,
    variant: small ? 'thumbnail' : 'original',
    mime: small ? 'image/webp' : found.mime,
  });
}
