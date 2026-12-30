'use client';

import { ScanSearch, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { type ReactNode, useEffect, useRef } from 'react';
import { FORMATS } from '@/domain/studio';
import type { ShotCard } from '@/server/studio';
import { Button } from '@/ui/controls';
import { productUrl, shotUrl } from '@/ui/urls';

/** Ширину рахуємо наперед, щоб текст під картинкою не стрибав, коли вона завантажиться. */
export const stageStyle = (format: ShotCard['format']) => {
  const { width, height } = FORMATS[format];
  return { width: `min(100%, 52vh * ${width / height})`, aspectRatio: width / height };
};

export function PictureStage({ workspace, shot }: { workspace: string; shot: ShotCard }) {
  return (
    <Compared workspace={workspace} shot={shot}>
      <Dialog.Trigger
        className="block w-full cursor-zoom-in bg-raised"
        title="Відкрити на весь екран"
      >
        <img
          src={shotUrl(workspace, shot.id, 'full')}
          alt={`${shot.product.name}, ${shot.recipe.scene?.title ?? ''}`}
          style={stageStyle(shot.format)}
          className="mx-auto h-auto"
        />
      </Dialog.Trigger>
    </Compared>
  );
}

export function Compare({ workspace, shot }: { workspace: string; shot: ShotCard }) {
  return (
    <Compared workspace={workspace} shot={shot}>
      <Dialog.Trigger asChild>
        <Button tone="quiet">
          <ScanSearch aria-hidden />
          Звірити з фото
        </Button>
      </Dialog.Trigger>
    </Compared>
  );
}

/** Результат поруч із фото товару, обидва великі: саме так видно, чи товар не змінився. */
function Compared({
  workspace,
  shot,
  children,
}: {
  workspace: string;
  shot: ShotCard;
  children: ReactNode;
}) {
  return (
    <Dialog.Root>
      {children}
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/90" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-50 overflow-auto p-4 text-white outline-none md:p-6"
        >
          <Dialog.Title className="sr-only">{shot.product.name}: фото й результат</Dialog.Title>
          <Dialog.Close className="mx-auto flex min-h-full cursor-zoom-out flex-wrap items-center justify-center gap-4 md:flex-nowrap md:gap-6">
            <Shown
              label="Фото товару"
              src={productUrl(workspace, shot.product.photoSha256, 'full')}
            />
            <Shown label="Результат" src={shotUrl(workspace, shot.id, 'full')} />
          </Dialog.Close>
          <Dialog.Close className="fixed top-4 right-4 grid size-9 place-items-center rounded-full bg-black/60">
            <X aria-hidden className="size-5" />
            <span className="sr-only">Закрити</span>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Shown({ label, src }: { label: string; src: string }) {
  return (
    <span className="block min-w-0">
      <span className="mb-1.5 block text-left text-sm opacity-80">{label}</span>
      <img src={src} alt={label} className="max-h-[41dvh] md:max-h-[86dvh]" />
    </span>
  );
}

/** Скільки секунд ролика справді показали, навіть якщо його гортали. */
function playedSeconds({ played }: HTMLVideoElement): number {
  let total = 0;
  for (let index = 0; index < played.length; index++) {
    total += played.end(index) - played.start(index);
  }
  return total;
}

/** Коротку сцену крутимо по колу без звуку, а цілий ролик людина вмикає сама і чує. */
export function ClipStage({
  workspace,
  shot,
  whole = false,
  onWatched,
}: {
  workspace: string;
  shot: Pick<ShotCard, 'id' | 'format'>;
  whole?: boolean;
  onWatched: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (whole) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Браузер може не дозволити: тоді людина натисне сама.
    video.current?.play().catch(() => {});
  }, [whole]);
  return (
    <div className="bg-raised">
      <video
        ref={video}
        controls
        muted={!whole}
        loop={!whole}
        playsInline
        preload="auto"
        poster={shotUrl(workspace, shot.id)}
        src={shotUrl(workspace, shot.id, 'full')}
        onTimeUpdate={({ currentTarget }) => {
          if (playedSeconds(currentTarget) > currentTarget.duration - 0.5) onWatched();
        }}
        style={stageStyle(shot.format)}
        className="mx-auto h-auto"
      />
    </div>
  );
}
