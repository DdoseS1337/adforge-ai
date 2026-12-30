import * as z from 'zod';
import { UserError } from './errors';
import { refusal } from './guard';
import { MediaError } from './media';
import type { Workspace } from './schema';
import { findWorkspace } from './workspaces';

export const refuse = (error: string, status = 400) => Response.json({ error }, { status });

/**
 * Приймає форму з файлом. Проксі адреси завантажень минає, тож звідки запит, перевіряємо тут, а
 * про завеликий файл кажемо, ще не прочитавши його.
 */
export async function receive(
  request: Request,
  slug: string,
  limit: { bytes: number; message: string },
  work: (workspace: Workspace, form: FormData) => Promise<Response>,
): Promise<Response> {
  const reason = refusal(request);
  if (reason) return refuse(reason, 403);
  if (Number(request.headers.get('content-length') ?? 0) > limit.bytes * 1.1) {
    return refuse(limit.message, 413);
  }
  const workspace = await findWorkspace(slug);
  if (!workspace) return refuse('Такого простору немає', 404);
  try {
    return await work(workspace, await request.formData());
  } catch (error) {
    if (error instanceof MediaError || error instanceof UserError) return refuse(error.message);
    if (error instanceof z.ZodError) {
      return refuse(error.issues[0]?.message ?? 'Дані форми не розпізнано');
    }
    throw error;
  }
}
