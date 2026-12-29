import { createHash } from 'node:crypto';
import clip from '../../graphs/clip.json';
import cutout from '../../graphs/cutout.json';
import scene from '../../graphs/scene.json';

/**
 * Графи ComfyUI з теки graphs/. Застосунок знає про граф лише назви вузлів: у вузол `image` іде
 * картинка, у `prompt`, `seed` та інші значення, а готовий файл віддає `result`. Усе між ними
 * можна міняти в редакторі ComfyUI і зберігати через Export (API), коду це не зачепить.
 */
type Node = { class_type: string; inputs: Record<string, unknown>; _meta: { title: string } };
export type GraphNodes = Record<string, Node>;

export const GRAPHS = { cutout, scene, clip } satisfies Record<string, GraphNodes>;
export type GraphName = keyof typeof GRAPHS;

/** `scene:4f2a91c0`: змінився граф, отже й версія інша. Самі файли береже git. */
export function graphVersion(name: GraphName): string {
  const digest = createHash('sha256').update(JSON.stringify(GRAPHS[name])).digest('hex');
  return `${name}:${digest.slice(0, 8)}`;
}

/** Номер вузла за назвою. Назва має бути одна: інакше значення пішло б не туди. */
export function nodeId(nodes: GraphNodes, title: string): string {
  const found = Object.entries(nodes).filter(([, node]) => node._meta.title === title);
  const [only] = found;
  if (!only || found.length > 1) {
    throw new Error(`У графі має бути рівно один вузол «${title}», а їх ${found.length}`);
  }
  return only[0];
}

/** Куди писати значення: у вузла з файлом це image, у решти входів value. */
export const inputField = (nodes: GraphNodes, id: string) =>
  nodes[id]?.class_type === 'LoadImage' ? 'image' : 'value';
