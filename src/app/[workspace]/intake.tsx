'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { addLinkAction } from '@/app/actions';
import { adCode } from '@/domain/codes';
import { parseAdLink } from '@/domain/links';
import { plural } from '@/domain/time';
import type { CreatedAd } from '@/server/ads';
import { useToast } from '@/ui/toast';
import { captureFrames, type Frame } from '@/ui/video-frames';

type Intake = {
  /** Відкриває вибір файлів. */
  pick: () => void;
  /** Додає файли до вже збереженої реклами. */
  attach: (no: number, files: File[]) => Promise<void>;
  progress: { done: number; total: number } | null;
};

const IntakeContext = createContext<Intake | null>(null);

export function useIntake(): Intake {
  const intake = useContext(IntakeContext);
  if (!intake) throw new Error('useIntake працює лише на дошці');
  return intake;
}

const isMedia = (file: File) => /^(image|video)\//.test(file.type);

async function upload(
  workspace: string,
  file: File,
  target: { ad?: number; brand?: string | null },
): Promise<CreatedAd> {
  const form = new FormData();
  form.append('files', file);
  if (target.ad) form.append('ad', String(target.ad));
  if (target.brand) form.append('brand', target.brand);
  if (file.type.startsWith('video/')) {
    // Без кадрів відео все одно збережемо: їх можна додати знімками.
    const frames: Frame[] = await captureFrames(file).catch(() => []);
    for (const { image } of frames) form.append('frames', image, 'frame.jpg');
    form.append('times', JSON.stringify(frames.map((frame) => frame.timeMs)));
  }
  const response = await fetch(`/api/${workspace}/upload`, { method: 'POST', body: form });
  const answer = await response.json().catch(() => null);
  if (!response.ok || !answer) throw new Error(answer?.error ?? 'Файл не збережено.');
  return answer;
}

/**
 * Приймає рекламу на всій дошці: Ctrl+V зі знімком або посиланням, перетягнуті файли, вибір
 * файлів. Один файл стає однією рекламою.
 */
export function IntakeProvider({
  workspace,
  brandId,
  emptyAd,
  children,
}: {
  workspace: string;
  /** Якщо дошку відфільтровано за брендом, нова реклама одразу належить йому. */
  brandId: string | null;
  /** Відкрита реклама без жодної картинки: наступний знімок належить їй. */
  emptyAd: number | null;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const toast = useToast();
  const picker = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<Intake['progress']>(null);
  const [dragging, setDragging] = useState(false);

  const open = useCallback(
    (no: number) => {
      const params = new URLSearchParams(search);
      params.set('ad', String(no));
      router.push(`${pathname}?${params}`, { scroll: false });
    },
    [router, pathname, search],
  );

  const report = useCallback(
    ({ no, existed, similarNo }: CreatedAd) => {
      if (existed) toast(`Така реклама вже є: ${adCode(no)}. Оновили дату, коли її бачили.`);
      else if (similarNo)
        toast(`Додано ${adCode(no)}. Схожа картинка вже є: ${adCode(similarNo)}.`);
      else toast(`Додано ${adCode(no)}`);
    },
    [toast],
  );

  const add = useCallback(
    async (files: File[]) => {
      const media = files.filter(isMedia);
      if (!media.length) {
        if (files.length) toast('Підходять лише картинки й відео.', 'error');
        return;
      }
      const results: CreatedAd[] = [];
      for (const [index, file] of media.entries()) {
        setProgress({ done: index, total: media.length });
        try {
          results.push(await upload(workspace, file, { brand: brandId }));
        } catch (error) {
          toast(error instanceof Error ? error.message : 'Файл не збережено.', 'error');
        }
      }
      setProgress(null);
      const [only] = results;
      if (only && results.length === 1) {
        report(only);
        open(only.no);
      } else if (results.length > 1) {
        const fresh = results.filter((result) => !result.existed).length;
        toast(`Додано ${fresh} ${plural(fresh, 'рекламу', 'реклами', 'реклам')}`);
      }
      if (results.length) router.refresh();
    },
    [workspace, brandId, toast, report, open, router],
  );

  const attach = useCallback(
    async (no: number, files: File[]) => {
      const media = files.filter(isMedia);
      for (const [index, file] of media.entries()) {
        setProgress({ done: index, total: media.length });
        try {
          await upload(workspace, file, { ad: no });
        } catch (error) {
          toast(error instanceof Error ? error.message : 'Файл не збережено.', 'error');
        }
      }
      setProgress(null);
      if (media.length) router.refresh();
    },
    [workspace, toast, router],
  );

  const receive = useCallback(
    (files: File[]) => (emptyAd === null ? add(files) : attach(emptyAd, files)),
    [emptyAd, add, attach],
  );

  const addLink = useCallback(
    async (text: string) => {
      const result = await addLinkAction(workspace, text, brandId);
      if (!result.ok) return toast(result.error, 'error');
      report(result.value);
      open(result.value.no);
    },
    [workspace, brandId, toast, report, open],
  );

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const files = [...(event.clipboardData?.files ?? [])];
      if (files.length) {
        event.preventDefault();
        receive(files);
        return;
      }
      // Текст у полі вводу лишаємо полю.
      const target = event.target;
      if (target instanceof HTMLElement && target.closest('input, textarea, select')) return;
      const text = event.clipboardData?.getData('text/plain').trim() ?? '';
      if (!text) return;
      event.preventDefault();
      if (parseAdLink(text)) addLink(text);
      else toast('Встав знімок реклами або посилання на неї.', 'error');
    };

    const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false;
    const onDragOver = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setDragging(true);
    };
    const onDragLeave = (event: DragEvent) => {
      if (event.relatedTarget === null) setDragging(false);
    };
    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setDragging(false);
      receive([...(event.dataTransfer?.files ?? [])]);
    };

    window.addEventListener('paste', onPaste);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [receive, addLink, toast]);

  return (
    <IntakeContext value={{ pick: () => picker.current?.click(), attach, progress }}>
      {children}
      <input
        ref={picker}
        type="file"
        accept="image/*,video/*"
        multiple
        hidden
        onChange={(event) => {
          add([...(event.target.files ?? [])]);
          event.target.value = '';
        }}
      />
      {dragging && (
        <div className="pointer-events-none fixed inset-3 z-40 grid place-items-center rounded-2xl border-2 border-dashed border-accent bg-accent-soft/85 text-lg font-semibold">
          Відпусти, щоб додати {emptyAd === null ? 'на дошку' : `до ${adCode(emptyAd)}`}
        </div>
      )}
      {progress && (
        <div
          role="status"
          className="fixed right-6 bottom-6 z-50 rounded-lg bg-ink px-4 py-2.5 text-sm text-canvas shadow-pop"
        >
          Зберігаю {progress.done + 1} із {progress.total}…
        </div>
      )}
    </IntakeContext>
  );
}
