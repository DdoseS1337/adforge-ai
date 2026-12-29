import clsx from 'clsx';
import { LoaderCircle, Play } from 'lucide-react';
import Link from 'next/link';
import {
  CAMERAS,
  FORMATS,
  isOpen,
  REJECT_REASONS,
  SHOT_STATUSES,
  type ShotKind,
} from '@/domain/studio';
import type { ShotCard } from '@/server/studio';
import { shotUrl } from '@/ui/urls';

const NAMES: Record<ShotKind, string> = {
  cutout: 'Товар без тла',
  scene: 'Картинка',
  tall: 'Картинка',
  clip: 'Ролик',
  ad: 'Реклама',
};

/** «Картинка 4:5», «Ролик 9:16». */
export const shotName = ({ kind, format }: Pick<ShotCard, 'kind' | 'format'>) =>
  `${NAMES[kind]} ${FORMATS[format].label}`;

/** Чим файл відрізняється від сусідніх: написом, рухом камери або сценою. */
export function shotAbout({ kind, recipe: { text, camera, scene } }: ShotCard): string {
  if (kind === 'ad' && text) return text.headline;
  if (kind === 'clip' && camera) return CAMERAS[camera].label;
  return scene?.title ?? '';
}

/** Рамки однакові, щоб підписи стояли в ряд. Сам файл не обрізаємо. */
export function ShotGrid({
  workspace,
  shots,
  selected,
  hrefFor,
}: {
  workspace: string;
  shots: ShotCard[];
  selected: string | null;
  hrefFor: (id: string) => string;
}) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(9.5rem,46%),1fr))] gap-x-4 gap-y-6">
      {shots.map((shot) => {
        const current = shot.id === selected;
        const caption = (
          <>
            <span className="mt-2 block truncate font-medium">{shot.product.name}</span>
            <span className="block truncate text-sm text-muted">
              {FORMATS[shot.format].label}, {shotAbout(shot)}
            </span>
            {shot.reason && (
              <span className="block truncate text-sm text-muted">
                {REJECT_REASONS[shot.reason]}
              </span>
            )}
          </>
        );
        return (
          <li key={shot.id} className="min-w-0">
            {isOpen(shot.status) ? (
              <>
                <span className="relative grid aspect-4/5 place-items-center rounded-[3px] bg-surface ring-1 ring-line">
                  <span className="grid justify-items-center gap-2 text-sm text-muted">
                    <LoaderCircle
                      aria-hidden
                      className={clsx(
                        'size-5',
                        shot.status === 'waiting' ? 'opacity-40' : 'animate-spin',
                      )}
                    />
                    {SHOT_STATUSES[shot.status]}
                  </span>
                </span>
                {caption}
              </>
            ) : (
              <Link
                href={hrefFor(shot.id)}
                scroll={false}
                aria-current={current ? 'true' : undefined}
                className="group block rounded-[3px] outline-offset-4"
              >
                <span
                  className={clsx(
                    'relative block aspect-4/5 overflow-hidden rounded-[3px] bg-surface transition-shadow',
                    current ? 'ring-2 ring-accent' : 'ring-1 ring-line group-hover:ring-ink',
                  )}
                >
                  <ShotCover workspace={workspace} shot={shot} />
                </span>
                {caption}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Ролик починається з картинки, з якої його зроблено, тож вона і є його обкладинкою. */
export function ShotCover({
  workspace,
  shot: { id, kind, parentId },
}: {
  workspace: string;
  shot: Pick<ShotCard, 'id' | 'kind' | 'parentId'>;
}) {
  return (
    <>
      <img
        src={shotUrl(workspace, (kind === 'clip' && parentId) || id)}
        alt=""
        loading="lazy"
        className="size-full object-contain"
      />
      {kind === 'clip' && (
        <span className="absolute top-2 left-2 grid size-6 place-items-center rounded-full bg-black/65 text-white">
          <Play aria-label="Ролик" className="size-3 fill-current" />
        </span>
      )}
    </>
  );
}
