'use client';

import { ArrowUpRight, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import type { AdDetail } from '@/domain/ad';
import { adCode } from '@/domain/codes';
import { buttonClass } from '@/ui/controls';
import { mediaUrl } from '@/ui/urls';

/** Головна картинка або відео. Натиск на картинку відкриває її на весь екран. */
export function Viewer({ workspace, ad }: { workspace: string; ad: AdDetail }) {
  const video = ad.media.find((file) => file.kind === 'video');
  const picture = ad.media.find((file) => file.kind !== 'video');

  if (video) {
    return (
      <div className="bg-raised">
        {/* biome-ignore lint/a11y/useMediaCaption: чужа реклама приходить без субтитрів */}
        <video
          key={video.id}
          controls
          playsInline
          preload="metadata"
          poster={picture && mediaUrl(workspace, picture.id, 'full')}
          src={mediaUrl(workspace, video.id, 'full')}
          className="mx-auto max-h-[56vh]"
        />
      </div>
    );
  }
  if (!picture) {
    if (!ad.link) return null;
    return (
      <div className="bg-raised px-5 py-6">
        <p className="font-medium">Картинки ще немає</p>
        <p className="mt-0.5 mb-3 text-sm text-muted">
          Відкрий рекламу, зроби знімок і натисни тут Ctrl+V.
        </p>
        <a href={ad.link} target="_blank" rel="noreferrer" className={buttonClass()}>
          Відкрити рекламу
          <ArrowUpRight aria-hidden />
        </a>
      </div>
    );
  }

  const description = ad.summary ?? `Реклама ${ad.brand?.name ?? adCode(ad.no)}`;
  return (
    <Dialog.Root>
      <Dialog.Trigger
        className="block w-full cursor-zoom-in bg-raised"
        title="Відкрити на весь екран"
      >
        <img
          src={mediaUrl(workspace, picture.id, 'full')}
          alt={description}
          className="mx-auto max-h-[48vh]"
        />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/80" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-50 overflow-auto p-6 outline-none"
        >
          <Dialog.Title className="sr-only">{description}</Dialog.Title>
          <Dialog.Close className="mx-auto block min-h-full cursor-zoom-out">
            <img
              src={mediaUrl(workspace, picture.id, 'full')}
              alt={description}
              className="mx-auto"
            />
          </Dialog.Close>
          <Dialog.Close className="fixed top-4 right-4 grid size-9 place-items-center rounded-full bg-black/60 text-white">
            <X aria-hidden className="size-5" />
            <span className="sr-only">Закрити</span>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
