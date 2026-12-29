import { serveFile } from '@/server/serve-file';
import { findWorkspace } from '@/server/workspaces';

/** Значок бренду. Адреса містить відбиток файла, тож кеш браузера не застаріває. */
export async function GET(request: Request, context: RouteContext<'/api/[workspace]/icon/[id]'>) {
  const { workspace: slug, id } = await context.params;
  const workspace = /^[0-9a-f]{64}$/.test(id) ? await findWorkspace(slug) : null;
  if (!workspace) return new Response('Файл не знайдено', { status: 404 });
  return serveFile(request, {
    workspaceId: workspace.id,
    sha256: id,
    variant: 'icon',
    mime: 'image/webp',
  });
}
