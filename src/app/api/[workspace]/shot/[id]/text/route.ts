import sharp from 'sharp';
import * as z from 'zod';
import { adTextSchema } from '@/domain/studio';
import { UserError } from '@/server/errors';
import { previewAd } from '@/server/studio';
import { findWorkspace } from '@/server/workspaces';

const refuse = (error: string, status = 422) => Response.json({ error }, { status });

/** Показує, як ляже текст, поки людина його пише. Нічого не зберігає. */
export async function POST(
  request: Request,
  context: RouteContext<'/api/[workspace]/shot/[id]/text'>,
) {
  const { workspace: slug, id } = await context.params;
  const workspace = z.uuid().safeParse(id).success ? await findWorkspace(slug) : null;
  if (!workspace) return refuse('Файл не знайдено', 404);
  const text = adTextSchema.safeParse(await request.json().catch(() => null));
  if (!text.success) return refuse(text.error.issues[0]?.message ?? 'Перевір текст.');
  try {
    const { image } = await previewAd(workspace.id, id, text.data);
    const picture = await sharp(image).webp({ quality: 88 }).toBuffer();
    return new Response(new Uint8Array(picture), {
      headers: { 'content-type': 'image/webp', 'cache-control': 'no-store' },
    });
  } catch (error) {
    if (error instanceof UserError) return refuse(error.message);
    throw error;
  }
}
