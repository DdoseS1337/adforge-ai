import { serveFile } from '@/server/serve-file';
import { findProductFile } from '@/server/studio';
import { findWorkspace } from '@/server/workspaces';

/** Фото товару або вирізаний товар. Адреса містить відбиток файла, тож кеш не застаріває. */
export async function GET(
  request: Request,
  context: RouteContext<'/api/[workspace]/product/[sha256]'>,
) {
  const { workspace: slug, sha256 } = await context.params;
  const workspace = /^[0-9a-f]{64}$/.test(sha256) ? await findWorkspace(slug) : null;
  const file = workspace && (await findProductFile(workspace.id, sha256));
  if (!file) return new Response('Файл не знайдено', { status: 404 });
  const small = new URL(request.url).searchParams.has('small');
  return serveFile(request, {
    workspaceId: workspace.id,
    sha256,
    variant: small ? 'thumbnail' : 'original',
    mime: small ? 'image/webp' : file.mime,
  });
}
