'use client';

import { useCallback, useRef } from 'react';
import { useAction } from './use-action';

/** crypto.randomUUID є лише на https і localhost, а застосунок відкривають і за іменем у мережі. */
const newBatch = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');

/**
 * Замовлення, яке коштує грошей. Доки сервер не відповів, що прийняв його, повторний натиск
 * надсилає той самий номер, а два однакові номери вдруге нічого не запустять.
 */
export function useOrder() {
  const { run, busy } = useAction();
  const batch = useRef<string | null>(null);
  const order = useCallback(
    <T>(
      action: (batch: string) => Promise<{ ok: true; value: T } | { ok: false; error: string }>,
      onDone?: (value: T) => void,
    ) => {
      batch.current ??= newBatch();
      const current = batch.current;
      run(
        () => action(current),
        (value) => {
          batch.current = null;
          onDone?.(value);
        },
      );
    },
    [run],
  );
  return { order, busy };
}
