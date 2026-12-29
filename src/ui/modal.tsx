'use client';

import { X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import type { ClipboardEventHandler, ReactNode } from 'react';
import { buttonClass } from './controls';

/** Вікно поверх сторінки для короткої форми. Esc і натиск поруч закривають його. */
export function Modal({
  title,
  open,
  onOpenChange,
  onPaste,
  trigger,
  children,
}: {
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPaste?: ClipboardEventHandler;
  trigger: ReactNode;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <Dialog.Content
          aria-describedby={undefined}
          onPaste={onPaste}
          className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[min(29rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl bg-surface p-5 shadow-pop outline-none"
        >
          <div className="mb-4 flex items-start justify-between gap-3">
            <Dialog.Title className="text-lg font-semibold">{title}</Dialog.Title>
            <Dialog.Close
              title="Закрити (Esc)"
              className={`${buttonClass({ tone: 'quiet', compact: true })} -mt-0.5 -mr-1.5`}
            >
              <X aria-hidden />
              <span className="sr-only">Закрити</span>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
