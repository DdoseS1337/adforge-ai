'use client';

import { useCallback, useTransition } from 'react';
import { useToast } from './toast';

type Outcome<T> = { ok: true; value: T } | { ok: false; error: string };

/** Виконує дію сервера: показує, що вона триває, і пояснює помилку. Стару помилку прибирає. */
export function useAction() {
  const toast = useToast();
  const [busy, start] = useTransition();
  const run = useCallback(
    <T>(action: () => Promise<Outcome<T>>, onDone?: (value: T) => void) => {
      toast(null);
      start(async () => {
        try {
          const result = await action();
          if (result.ok) onDone?.(result.value);
          else toast(result.error, 'error');
        } catch {
          toast('Немає звʼязку із застосунком.', 'error');
        }
      });
    },
    [toast],
  );
  return { run, busy };
}
