import type { Camera, Format, Scene } from './studio';

/**
 * Готові сцени й описи для моделі. Слова саме ті, на яких пройшла проба: з ними 20 картинок
 * із 20 вийшли придатними, тож міняти їх варто лише разом із новою пробою.
 */
export const SCENES = {
  forest: {
    title: 'Ранковий ліс',
    place:
      'an early morning in a mountain spruce forest, thin mist between the trees, green ferns, out-of-focus pines far behind',
    surface: 'a flat mossy tree stump',
    light: 'soft natural daylight',
    above: 'the tall trunks and branches of the misty spruce forest, rising higher',
    below: 'the rest of the mossy tree stump, its roots and the forest floor with moss and ferns',
    motion:
      'Thin mist slowly drifts between the trees, fern leaves sway gently in a light breeze, soft light flickers through the branches.',
  },
  lake: {
    title: 'Озеро на світанку',
    place: 'a quiet lakeside just after sunrise, calm water, distant hills in light haze',
    surface: 'the weathered wooden planks of a small pier',
    light: 'soft natural daylight',
    above: 'a calm pale sunrise sky with light haze',
    below: 'the weathered wooden planks of the pier, running towards the camera',
    motion:
      'Small ripples move across the water, light sparkles on the surface, haze drifts slowly over the distant hills.',
  },
  camp: {
    title: 'Вечір у таборі',
    place: 'a campsite in soft evening light, a blurred beige canvas tent and low hills behind',
    surface: 'a flat grey stone',
    light: 'soft natural daylight',
    above: 'a clear soft evening sky',
    below: 'the front side of the large grey stone and short grass before it',
    motion:
      'Grass moves in a light wind, the canvas tent wall sways softly behind, a few small leaves drift past.',
  },
  kitchen: {
    title: 'Світла кухня',
    place:
      'a bright calm kitchen, an out-of-focus window with a linen curtain and a green plant behind',
    surface: 'a light oak countertop',
    light: 'soft natural daylight',
    above: 'the bright out-of-focus window and the linen curtain',
    below: 'the light oak countertop, coming closer to the camera',
    motion:
      'The linen curtain moves softly in the breeze from the window, leaves of the plant sway, light shifts gently.',
  },
  street: {
    title: 'Місто після дощу',
    place:
      'a quiet old city street early in the morning after rain, blurred stone buildings behind',
    surface: 'a wide light-grey concrete step, slightly damp',
    light: 'soft natural daylight',
    above: 'the blurred stone buildings and a pale morning sky',
    below: 'the front side of the light-grey concrete step and wet cobblestones before it',
    motion:
      'A few raindrops fall into a small puddle nearby, reflections shimmer, light mist drifts in the background.',
  },
} satisfies Record<string, Scene>;

export type SceneKey = keyof typeof SCENES;

export const isSceneKey = (key: string): key is SceneKey => Object.hasOwn(SCENES, key);

/**
 * Поставити товар у сцену. Товар модель бачить, але його пікселів не чіпає. У 9:16 місця згори й
 * знизу багато, тож кажемо, що там: інакше модель заповнює його чим доведеться.
 */
export const scenePrompt = (product: string, scene: Scene, format: Format) =>
  [
    ...(scene.view === 'above'
      ? [
          `Replace the plain grey studio background with a real surface photographed straight from above: ${scene.surface}. Around it: ${scene.place}.`,
          `Keep the ${product} exactly as it is: the same position, angle, size, shape, colours and printing.`,
          `It lies flat on ${scene.surface}, which fills the whole frame, with a natural soft contact shadow close around its edges.`,
          `Realistic commercial flat lay photograph, the camera points straight down, ${scene.light}, no horizon, no sky.`,
        ]
      : [
          `Replace the plain grey studio background with a real place: ${scene.place}.`,
          `Keep the ${product} exactly as it is: the same position, size, shape, colours and printing.`,
          `Its base rests directly on ${scene.surface}: the surface begins exactly at the base of the product and fills the frame below it, with a natural soft contact shadow where they touch.`,
          `Realistic commercial product photograph, ${scene.light}, shallow depth of field, calm empty space in the upper part of the frame.`,
        ]),
    'No people, no added text, no other products.',
    ...(format === '9x16'
      ? [
          `In the upper part of the frame: ${scene.above}. In the lower part of the frame: ${scene.below}.`,
        ]
      : []),
  ].join(' ');

/** Домалювати верх і низ готової картинки. */
export const tallPrompt = (scene: Scene) =>
  [
    'Extend this photograph upwards and downwards: replace the plain grey bands at the top and at the bottom with the natural continuation of the same photograph.',
    `Above: ${scene.above}. Below: ${scene.below}.`,
    ...(scene.view === 'above' ? ['The whole photograph is taken straight from above.'] : []),
    'Keep the middle part of the photograph exactly as it is and continue its light, colours, perspective and blur without a visible seam or frame.',
    'Realistic photograph. No people, no added text, no second product.',
  ].join(' ');

/** Оживити картинку. */
export const clipPrompt = (product: string, scene: Scene, camera: Camera) =>
  [
    scene.view === 'above'
      ? `The ${product} lies flat on ${scene.surface}, seen straight from above. Around it: ${scene.place}.`
      : `The ${product} stands on ${scene.surface}. Around it: ${scene.place}.`,
    ...(camera === 'still'
      ? [
          scene.motion,
          'Static locked-off camera on a tripod, no camera movement, no zoom. The product stays perfectly still in the centre.',
        ]
      : [
          'The camera slowly pushes in towards the product with a slight arc to the right.',
          scene.motion,
          'Cinematic, realistic, one continuous shot.',
        ]),
  ].join(' ');
