import * as z from 'zod';
import { parseAdLink } from '@/domain/links';
import { addFiles, createAd, type UploadedFile } from '@/server/ads';
import { UserError } from '@/server/errors';
import { refusal } from '@/server/guard';
import { MAX_VIDEO_BYTES, MediaError, storeUpload } from '@/server/media';
import { findWorkspace } from '@/server/workspaces';

const MAX_FILES = 24;

const fields = z.object({
  /** Номер реклами, до якої додаємо файли. Без нього створюємо нову. */
  ad: z.coerce.number().int().positive().optional(),
  brand: z.uuid().optional(),
  link: z.string().max(2000).optional(),
  /** Моменти кадрів відео в мілісекундах, у тому ж порядку, що й frames. */
  times: z
    .string()
    .transform((value) => JSON.parse(value))
    .pipe(z.array(z.number().int().nonnegative()).max(MAX_FILES))
    .optional(),
});

const refuse = (error: string, status = 400) => Response.json({ error }, { status });

export async function POST(request: Request, context: RouteContext<'/api/[workspace]/upload'>) {
  const reason = refusal(request);
  if (reason) return refuse(reason, 403);
  if (Number(request.headers.get('content-length') ?? 0) > MAX_VIDEO_BYTES * 1.2) {
    return refuse('Завеликий файл. Відео має бути до 150 МБ.', 413);
  }
  const workspace = await findWorkspace((await context.params).workspace);
  if (!workspace) return refuse('Такого простору немає', 404);

  try {
    const form = await request.formData();
    const text = Object.fromEntries(
      ['ad', 'brand', 'link', 'times'].flatMap((name) => {
        const value = form.get(name);
        return typeof value === 'string' && value ? [[name, value]] : [];
      }),
    );
    const input = fields.parse(text);
    const pick = (name: string) => form.getAll(name).filter((item) => item instanceof File);
    const originals = pick('files');
    const frames = pick('frames');
    if (originals.length + frames.length > MAX_FILES) return refuse('Забагато файлів за раз');

    const files: UploadedFile[] = [];
    for (const file of originals) {
      files.push(await storeUpload(workspace.id, await file.bytes()));
    }
    for (const [index, file] of frames.entries()) {
      const stored = await storeUpload(workspace.id, await file.bytes());
      if (stored.kind === 'image') {
        files.push({ ...stored, frame: { timeMs: input.times?.[index] ?? 0 } });
      }
    }

    const link = input.link ? parseAdLink(input.link) : null;
    if (!files.length && !link) return refuse('Немає ні файла, ні посилання');

    if (input.ad) {
      await addFiles(workspace.id, input.ad, files);
      return Response.json({ no: input.ad, existed: true, similarNo: null });
    }
    return Response.json(
      await createAd(workspace.id, {
        files,
        brandId: input.brand ?? null,
        source: link?.source,
        link: link?.link,
        externalId: link?.externalId,
      }),
    );
  } catch (error) {
    if (error instanceof MediaError || error instanceof UserError) return refuse(error.message);
    if (error instanceof z.ZodError || error instanceof SyntaxError) {
      return refuse('Дані форми не розпізнано');
    }
    throw error;
  }
}
