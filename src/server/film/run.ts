import { and, eq, isNull, ne, or } from 'drizzle-orm';
import { inWorkspace } from '../db';
import { UserError } from '../errors';
import { dropUnused } from '../files';
import { storeCover, storeUpload } from '../media';
import type { Origin } from '../provenance';
import { signVideo } from '../provenance';
import { move } from '../queue';
import { type Shot, shots } from '../schema';
import { FILM_SIZE, type FilmSource, makeFilm } from './make';
import { sourceOf } from './source';

/**
 * Збирає ролики за сценаріями. Це важка робота для процесора, тож ролик збирається один на весь
 * застосунок, а черга тим часом іде далі. Після перезапуску ролик збирається спочатку.
 */

// Під час розробки модулі перезавантажуються: перелік роликів усе одно лишається один.
const shared = globalThis as typeof globalThis & { adforgeFilms?: Map<string, AbortController> };
shared.adforgeFilms ??= new Map();
const films = shared.adforgeFilms;

/** Береться за перший ролик, усі кадри якого вже намальовані. Повертається одразу. */
export function startFilm(workspaceId: string, open: Shot[]) {
  if (films.size > 0) return;
  const drawing = new Set(
    open.filter(({ kind }) => kind !== 'film').map(({ scriptId }) => scriptId),
  );
  const film = open.find(({ kind, scriptId }) => kind === 'film' && !drawing.has(scriptId));
  if (!film) return;
  const stop = new AbortController();
  films.set(film.id, stop);
  assemble(workspaceId, film, stop.signal)
    .catch((error) => console.error('Ролик не зібрався:', error))
    .finally(() => films.delete(film.id));
}

export const stopFilm = (id: string) => films.get(id)?.abort();

async function assemble(workspaceId: string, { id, scriptId, recipe }: Shot, signal: AbortSignal) {
  if (!(await move(workspaceId, id, ['waiting', 'running'], { status: 'running' }))) return;
  try {
    const script = recipe.film?.script;
    if (!scriptId || !script) throw new Error('У ролика немає сценарію');
    const started = performance.now();
    const source = await sourceOf(workspaceId, scriptId, script);
    const { video, cover, sketches } = await makeFilm(source, signal);
    const file = await storeUpload(workspaceId, signVideo(video, originOf(source)));
    await storeCover(workspaceId, file.sha256, cover);
    const { sha256, mime, bytes } = file;
    const kept = await move(workspaceId, id, ['running'], {
      status: 'done',
      error: null,
      ...{ sha256, mime, bytes, ...FILM_SIZE },
      seconds: (performance.now() - started) / 1000,
      recipe: {
        film: { script, files: source.files.map((shot) => shot?.sha256 ?? null), sketches },
      },
    });
    // Доки файл записувався, ролик могли зупинити.
    await dropUnused(workspaceId, kept ? await dropOlder(workspaceId, scriptId, id) : [sha256]);
  } catch (error) {
    if (signal.aborted) return;
    const known = error instanceof UserError;
    if (!known) console.error(error);
    await move(workspaceId, id, ['running'], {
      status: 'failed',
      error: known ? error.message : 'Ролик не зібрався. Спробуй ще раз.',
    });
  }
}

/** Новий ролик стає на місце попередніх. Прийняті лишаються: їх могли вже запустити. */
async function dropOlder(workspaceId: string, scriptId: string, id: string) {
  const dropped = await inWorkspace(workspaceId, (tx) =>
    tx
      .delete(shots)
      .where(
        and(
          eq(shots.scriptId, scriptId),
          eq(shots.kind, 'film'),
          eq(shots.status, 'done'),
          ne(shots.id, id),
          or(isNull(shots.verdict), eq(shots.verdict, 'rejected')),
        ),
      )
      .returning({ sha256: shots.sha256 }),
  );
  return dropped.map(({ sha256 }) => sha256);
}

/** Телефон і фото справжні, а до кадрів від ComfyUI доклалася модель: у файлі має бути видно. */
const originOf = ({ files }: FilmSource): Origin =>
  files.some((file) => file && file.kind !== 'take') ? 'mixed' : 'composed';
