import * as z from 'zod';
import { fileName } from '@/domain/studio';
import { serveFile } from '@/server/serve-file';
import { findShot } from '@/server/studio';
import { findWorkspace } from '@/server/workspaces';

/** Файл студії. Із `?download` браузер збереже його з назвою для рекламного кабінету. */
export async function GET(request: Request, context: RouteContext<'/api/[workspace]/shot/[id]'>) {
  const { workspace: slug, id } = await context.params;
  const workspace = z.uuid().safeParse(id).success ? await findWorkspace(slug) : null;
  const shot = workspace && (await findShot(workspace.id, id));
  if (!workspace || !shot?.sha256 || !shot.mime) {
    return new Response('Файл не знайдено', { status: 404 });
  }

  const { sha256, mime } = shot;
  const { searchParams } = new URL(request.url);
  const small = searchParams.has('small') && mime.startsWith('image/');
  return serveFile(request, {
    workspaceId: workspace.id,
    sha256,
    variant: small ? 'thumbnail' : 'original',
    mime: small ? 'image/webp' : mime,
    ...(searchParams.has('download') && { saveAs: fileName({ ...shot, mime }) }),
  });
}
