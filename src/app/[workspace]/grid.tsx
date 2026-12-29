import clsx from 'clsx';
import { ImagePlus, Play } from 'lucide-react';
import Link from 'next/link';
import { type AdCard, captionOf, ownerName } from '@/domain/ad';
import { SOURCES } from '@/domain/links';
import { AdCode, Copies, RunBar } from '@/ui/ad-bits';
import { mediaUrl } from '@/ui/urls';

const ROW_HEIGHT = 232;

/**
 * Рядки однакової висоти, картинки цілі: у рекламі важливі краї кадру, тож не обрізаємо.
 * Ширина росте пропорційно до сторін, тому в рядку висота збігається сама.
 */
export function Grid({
  workspace,
  ads,
  selected,
  hrefFor,
}: {
  workspace: string;
  ads: AdCard[];
  selected: number | null;
  hrefFor: (no: number) => string;
}) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-6">
      {ads.map((ad) => {
        const ratio = ad.cover
          ? Math.min(2.2, Math.max(0.5, ad.cover.width / ad.cover.height))
          : 0.8;
        const current = ad.no === selected;
        return (
          <li
            key={ad.id}
            className="min-w-0"
            style={{
              flex: `${ratio} 1 ${ratio * ROW_HEIGHT}px`,
              maxWidth: `${ratio * ROW_HEIGHT * 1.45}px`,
            }}
          >
            <Link
              href={hrefFor(ad.no)}
              scroll={false}
              aria-current={current ? 'true' : undefined}
              className="group block rounded-[3px] outline-offset-4"
            >
              <span
                className={clsx(
                  'relative block overflow-hidden rounded-[3px] bg-surface transition-shadow',
                  current ? 'ring-2 ring-accent' : 'ring-1 ring-line group-hover:ring-ink',
                )}
                style={{ aspectRatio: ratio }}
              >
                <Picture workspace={workspace} ad={ad} />
                {ad.hasVideo && (
                  <span className="absolute top-2 left-2 grid size-6 place-items-center rounded-full bg-black/65 text-white">
                    <Play aria-label="Відео" className="size-3 fill-current" />
                  </span>
                )}
              </span>
              <span className="mt-2 flex min-w-0 items-baseline gap-2">
                <AdCode no={ad.no} starred={ad.starred} />
                <span className="min-w-0 truncate text-sm font-medium">
                  <span className={clsx(!ad.brand && 'text-muted')}>{ownerName(ad)}</span>
                </span>
                {ad.brand?.kind === 'own' && <span className="text-xs text-muted">наша</span>}
                <Copies ad={ad} />
              </span>
              <span className="mt-1 block">
                <RunBar days={ad.days} ended={ad.endedAt !== null} />
              </span>
              <span className="mt-1 line-clamp-2 text-xs text-muted">{captionOf(ad)}</span>
            </Link>
          </li>
        );
      })}
      {/* Порожній хвіст, щоб останній рядок не розтягувався на всю ширину. */}
      <li aria-hidden className="h-0 grow-[999]" />
    </ul>
  );
}

function Picture({ workspace, ad }: { workspace: string; ad: AdCard }) {
  if (ad.cover) {
    return (
      <img
        src={mediaUrl(workspace, ad.cover.id)}
        alt={ad.summary ?? `Реклама ${ad.brand?.name ?? ''}`}
        loading="lazy"
        className="size-full object-contain"
      />
    );
  }
  const text = ad.copyText || ad.title;
  return (
    <span className="flex size-full flex-col justify-between p-3">
      {text ? (
        <span className="line-clamp-6 text-sm">{text}</span>
      ) : (
        <ImagePlus aria-hidden className="size-6 text-muted/50" />
      )}
      <span className="text-xs text-muted">{SOURCES[ad.source]}</span>
    </span>
  );
}
