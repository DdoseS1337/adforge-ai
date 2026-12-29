'use client';

import { createContext, type ReactNode, useCallback, useContext, useRef, useState } from 'react';

type Toast = { id: number; text: string; tone: 'info' | 'error' };
/** null прибирає повідомлення. */
type Show = (text: string | null, tone?: Toast['tone']) => void;

const ToastContext = createContext<Show>(() => {});

/** Коротке повідомлення внизу екрана: що щойно сталося або чому не вийшло. */
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const show = useCallback<Show>((text, tone = 'info') => {
    clearTimeout(timer.current);
    if (text === null) return setToast(null);
    setToast({ id: Date.now(), text, tone });
    // Довше повідомлення тримаємо довше: приблизно 14 символів за секунду.
    const time = Math.max(tone === 'error' ? 9000 : 4500, text.length * 70);
    timer.current = setTimeout(() => setToast(null), time);
  }, []);

  return (
    <ToastContext value={show}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4"
      >
        {toast && (
          <p
            key={toast.id}
            className="pointer-events-auto flex max-w-lg items-baseline gap-2 rounded-lg bg-ink px-4 py-2.5 text-canvas shadow-pop"
          >
            {toast.tone === 'error' && (
              <strong className="shrink-0 font-semibold">Не вийшло.</strong>
            )}
            {toast.text}
          </p>
        )}
      </div>
    </ToastContext>
  );
}
