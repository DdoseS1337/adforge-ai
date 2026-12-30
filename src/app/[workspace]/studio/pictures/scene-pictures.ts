import type { StaticImageData } from 'next/image';
import type { SceneKey } from '@/domain/scenes';
import camp from './scenes/camp.webp';
import forest from './scenes/forest.webp';
import kitchen from './scenes/kitchen.webp';
import lake from './scenes/lake.webp';
import street from './scenes/street.webp';

/** Приклади до готових сцен: картинки з проби на вигаданих товарах. */
export const SCENE_PICTURES: Record<SceneKey, StaticImageData> = {
  forest,
  lake,
  camp,
  kitchen,
  street,
};
