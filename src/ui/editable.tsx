'use client';

import { type ComponentProps, useEffect, useRef } from 'react';
import { Input, Textarea } from './controls';

type Shared = { value: string; onSave: (value: string) => void };

const PAUSE_MS = 1000;

/**
 * Поле, яке зберігає себе, коли з нього виходять. Нове значення із сервера підставляємо,
 * лише поки людина в цьому полі не пише.
 */
function useSavedValue<T extends HTMLInputElement | HTMLTextAreaElement>({
  value,
  onSave,
}: Shared) {
  const field = useRef<T>(null);
  const saved = useRef(value);
  useEffect(() => {
    saved.current = value;
    if (field.current && document.activeElement !== field.current) field.current.value = value;
  }, [value]);
  const save = () => {
    const next = field.current?.value.trim();
    if (next === undefined || next === saved.current) return;
    saved.current = next;
    onSave(next);
  };
  return { save, field: { ref: field, defaultValue: value, onBlur: save } };
}

/** Довгий текст зберігаємо ще й після паузи: вкладку можуть закрити, не вийшовши з поля. */
export function EditableText({
  value,
  onSave,
  ...props
}: Shared & Omit<ComponentProps<'textarea'>, 'value' | 'onBlur' | 'onInput' | 'ref'>) {
  const { save, field } = useSavedValue<HTMLTextAreaElement>({ value, onSave });
  const pause = useRef<number>(undefined);
  return (
    <Textarea
      {...props}
      {...field}
      onInput={() => {
        window.clearTimeout(pause.current);
        pause.current = window.setTimeout(save, PAUSE_MS);
      }}
    />
  );
}

export function EditableLine({
  value,
  onSave,
  ...props
}: Shared & Omit<ComponentProps<'input'>, 'value' | 'onBlur' | 'ref'>) {
  const { field } = useSavedValue<HTMLInputElement>({ value, onSave });
  return (
    <Input
      {...props}
      {...field}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
    />
  );
}
