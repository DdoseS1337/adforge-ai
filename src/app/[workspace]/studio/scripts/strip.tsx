import {
  isStill,
  MAIN_PHOTO,
  type ScriptShot,
  secondsLabel,
  secondsOf,
  type Way,
} from '@/domain/script';
import { isOpen } from '@/domain/studio';
import { plural } from '@/domain/time';
import { stageLabel } from '@/domain/trial';
import type { ScriptCard } from '@/server/scripts';
import { stillUrl } from '@/ui/urls';

/** Кадри, які має зробити телефон або ComfyUI, а їх ще немає. */
export const lackingIn = ({ words, frames }: ScriptCard, way: Way): number[] =>
  words.shots.flatMap(({ make }, index) =>
    make.way === way && !frames[index]?.file ? [index] : [],
  );

/** Кадри, які саме зараз малюються. */
export const drawingIn = ({ frames }: ScriptCard): number[] =>
  frames.flatMap(({ drawing }, index) => (drawing ? [index] : []));

/** Кадри, які ComfyUI вже намалював, але ще не оживив. */
export const stillIn = ({ words, frames }: ScriptCard): number[] =>
  words.shots.flatMap(({ make }, index) => {
    const { file, drawing } = frames[index] ?? {};
    return make.way === 'comfy' && file && isStill(file) && !drawing ? [index] : [];
  });

/** Що треба, щоб ролик зібрався. */
function needsOf(script: ScriptCard): string {
  const phone = lackingIn(script, 'phone').length;
  const comfy = new Set([...lackingIn(script, 'comfy'), ...stillIn(script), ...drawingIn(script)])
    .size;
  const needs = [
    phone > 0 && `${phone} ${plural(phone, 'кадр', 'кадри', 'кадрів')} треба зняти телефоном`,
    comfy > 0 && `${comfy} ${plural(comfy, 'кадр', 'кадри', 'кадрів')} малює ComfyUI`,
  ].filter(Boolean);
  return needs.length > 0 ? needs.join(', ') : 'збереться одразу й безкоштовно';
}

/** «19 с, збереться одразу й безкоштовно». Коли ролик уже є, лишається тільки час. */
export function Meta({ script }: { script: ScriptCard }) {
  const seconds = secondsLabel(secondsOf(script.words));
  return (
    <p className="text-sm text-muted tabular-nums">
      {script.film?.status === 'done' ? seconds : `${seconds}, ${needsOf(script)}`}
    </p>
  );
}

/** Що зараз із роликом: коротко, для списку. Коли він уже в кабінеті, важливіше, як він там. */
export function filmState({ film, trial }: ScriptCard): string {
  const tested = stageLabel(trial);
  if (tested) return tested;
  if (!film) return 'Ролика ще немає';
  if (isOpen(film.status)) return 'Збирається';
  if (film.status !== 'done') return 'Не зібрався';
  if (film.stale) return 'Сценарій змінився, ролик треба зібрати ще раз';
  if (film.sketches.length > 0) return 'Є чернетка';
  return film.verdict === 'accepted' ? 'Готово до запуску' : 'Ролик чекає на твоє рішення';
}

/** Усі кадри в ряд: як ролик виглядатиме від початку до кінця. */
export function Strip({
  workspace,
  script,
  explain = false,
}: {
  workspace: string;
  script: ScriptCard;
  /** Під ескізом написати, що буде в кадрі: з самої картинки цього не видно. */
  explain?: boolean;
}) {
  return (
    <ol
      className="grid gap-1.5"
      style={{ gridTemplateColumns: `repeat(${script.frames.length}, minmax(0, 8.5rem))` }}
    >
      {script.words.shots.map((shot, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: порядок кадрів у сценарії сталий
        <li key={index}>
          <Still workspace={workspace} script={script} index={index} shot={shot} />
          {explain && shot.make.way !== 'code' && !script.frames[index]?.file && (
            <p className="mt-1.5 line-clamp-7 text-xs wrap-break-word text-muted">{shot.see}</p>
          )}
        </li>
      ))}
    </ol>
  );
}

/** Один кадр 9:16: такий, яким він буде в ролику, а не знятий і не намальований стоїть ескізом. */
export function Still({
  workspace,
  script,
  index,
  shot,
}: {
  workspace: string;
  script: ScriptCard;
  index: number;
  shot: ScriptShot;
}) {
  const still = script.frames[index]?.still;
  return (
    <span className="block aspect-9/16 overflow-hidden rounded-[3px] bg-raised ring-1 ring-line">
      {still ? (
        <img
          src={stillUrl(workspace, script.id, index, still)}
          alt={`Кадр ${index + 1}: ${shot.see}`}
          title={shot.see}
          loading="lazy"
          className="size-full object-cover"
        />
      ) : (
        <span className="block p-1.5 text-xs text-muted">{missingPhoto(shot)}</span>
      )}
    </span>
  );
}

const missingPhoto = ({ make }: ScriptShot) =>
  `Бракує фото: ${'photos' in make && make.photos.length > 0 ? make.photos.join(', ') : MAIN_PHOTO}`;
