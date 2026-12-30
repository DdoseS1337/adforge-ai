import { readFile } from 'node:fs/promises';
import { eq } from 'drizzle-orm';
import { clipPrompt, SCENES, scenePrompt, tallPrompt } from '@/domain/scenes';
import { costOf } from '@/domain/studio';
import { inWorkspace } from '@/server/db';
import { graphVersion } from '@/server/graphs';
import { listIdeas } from '@/server/ideas';
import { storeUpload } from '@/server/media';
import { ideas, type Shot, shots } from '@/server/schema';
import { addProduct, listProducts, saveAd, updateProduct } from '@/server/studio';
import { storeClip } from '@/server/studio-run';
import { NoFfmpeg } from '@/server/video';
import { DEMO } from './demo';

export const studioFile = (name: string) => readFile(new URL(`./studio/${name}`, import.meta.url));

/** Година сервера, на якому малювалися ці картинки. */
const USD_PER_HOUR = 3.49;

type Made = Pick<Shot, 'kind' | 'format' | 'recipe' | 'prompt' | 'seed'> &
  Partial<Pick<Shot, 'parentId' | 'verdict' | 'reason'>> & { file: string; seconds: number };

/**
 * Додає в демо студію: два вигадані товари, намальовані картинки, ролик і рекламу з текстом.
 * Повертає false, якщо товари там уже є. Без FFmpeg лишає все, крім ролика.
 */
export async function addStudio(workspaceId: string): Promise<boolean> {
  if ((await listProducts(workspaceId)).length > 0) return false;
  const { mug, bottle } = DEMO.studio;
  const idea = (await listIdeas(workspaceId)).find(({ title }) => title === mug.idea) ?? null;

  /** Кладе готовий файл так, ніби його щойно забрали з ComfyUI. */
  const put = async (productId: string, ideaId: string | null, made: Made, minutesAgo: number) => {
    const { file: name, ...shot } = made;
    const drawn = await studioFile(name);
    const { sha256, mime, bytes, width, height } =
      shot.kind === 'clip'
        ? await storeClip(workspaceId, drawn, {
            format: shot.format ?? '4x5',
            origin: 'drawn',
            held: null,
          })
        : await storeUpload(workspaceId, drawn);
    return inWorkspace(workspaceId, async (tx) => {
      const [row] = await tx
        .insert(shots)
        .values({
          ...shot,
          workspaceId,
          productId,
          ideaId,
          key: `demo:${name}`,
          status: 'done',
          graph: graphVersion(shot.kind === 'clip' ? 'clip' : 'scene'),
          costMicroUsd: costOf(shot.seconds, USD_PER_HOUR),
          sha256,
          mime,
          bytes,
          width,
          height,
          createdAt: new Date(Date.now() - minutesAgo * 60_000),
        })
        .returning({ id: shots.id });
      if (!row) throw new Error(`Файл демо ${name} не зберігся`);
      return row.id;
    });
  };

  const glass = await addProduct(workspaceId, {
    name: bottle.name,
    photo: await studioFile('bottle.webp'),
  });
  await updateProduct(workspaceId, glass, { phrase: bottle.phrase, seeThrough: true });
  const kitchen = {
    kind: 'scene',
    recipe: { scene: SCENES.kitchen },
    prompt: scenePrompt(bottle.phrase, SCENES.kitchen, '4x5'),
    seconds: 5,
  } as const;
  await put(
    glass,
    null,
    { ...kitchen, format: '1x1', seed: 11, file: 'bottle-1x1.webp', ...bottle.rejected },
    52,
  );
  await put(glass, null, { ...kitchen, format: '4x5', seed: 12, file: 'bottle-4x5.webp' }, 51);

  const cup = await addProduct(workspaceId, {
    name: mug.name,
    photo: await studioFile('mug.webp'),
  });
  await updateProduct(workspaceId, cup, { phrase: mug.phrase });
  const forest = {
    kind: 'scene',
    recipe: { scene: SCENES.forest },
    prompt: scenePrompt(mug.phrase, SCENES.forest, '4x5'),
    seconds: 5,
  } as const;
  const ideaId = idea
    ? await inWorkspace(workspaceId, async (tx) => {
        const [row] = await tx.select({ id: ideas.id }).from(ideas).where(eq(ideas.no, idea.no));
        return row?.id ?? null;
      })
    : null;
  await put(cup, ideaId, { ...forest, format: '1x1', seed: 21, file: 'mug-1x1.webp' }, 33);
  const picture = await put(
    cup,
    ideaId,
    { ...forest, format: '4x5', seed: 22, file: 'mug-4x5.webp', verdict: 'accepted' },
    32,
  );
  await put(
    cup,
    ideaId,
    {
      kind: 'tall',
      format: '9x16',
      recipe: { scene: SCENES.forest },
      prompt: tallPrompt(SCENES.forest),
      seconds: 6,
      seed: 23,
      file: 'mug-9x16.webp',
      parentId: picture,
      verdict: 'accepted',
    },
    20,
  );
  await saveAd(workspaceId, { batch: 'demo', parentId: picture, text: mug.text });
  try {
    const clip = await put(
      cup,
      ideaId,
      {
        kind: 'clip',
        format: '4x5',
        recipe: { scene: SCENES.forest, camera: 'moving' },
        prompt: clipPrompt(mug.phrase, SCENES.forest, 'moving'),
        seconds: 45,
        seed: 24,
        file: 'mug-clip.mp4',
        parentId: picture,
        verdict: 'accepted',
      },
      12,
    );
    await saveAd(workspaceId, { batch: 'demo-clip', parentId: clip, text: mug.clipText });
  } catch (error) {
    if (!(error instanceof NoFfmpeg)) throw error;
    console.warn(error.message);
  }
  return true;
}
