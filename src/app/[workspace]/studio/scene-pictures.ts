import type { StaticImageData } from 'next/image';
import type { SceneKey } from '@/domain/scenes';
import camp from './pictures/camp.webp';
import forest from './pictures/forest.webp';
import kitchen from './pictures/kitchen.webp';
import lake from './pictures/lake.webp';
import street from './pictures/street.webp';

/** Приклади до готових сцен: картинки з проби на вигаданих товарах. */
export const SCENE_PICTURES: Record<SceneKey, StaticImageData> = {
  forest,
  lake,
  camp,
  kitchen,
  street,
};
