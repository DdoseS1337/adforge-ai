'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';

/** Надсилає файл разом із полями форми й перечитує сторінку. Каже, що саме збережено. */
export function useUpload(url: string) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = useCallback(
    async (form: FormData): Promise<string | null> => {
      setBusy(true);
      setError(null);
      try {
        const response = await fetch(url, { method: 'POST', body: form });
        const answer = await response.json().catch(() => null);
        if (response.ok && answer?.id) {
          router.refresh();
          return answer.id;
        }
        setError(answer?.error ?? 'Файл не збережено. Спробуй ще раз.');
      } catch {
        setError('Немає звʼязку із застосунком.');
      } finally {
        setBusy(false);
      }
      return null;
    },
    [url, router],
  );
  return { send, busy, error, setError };
}
