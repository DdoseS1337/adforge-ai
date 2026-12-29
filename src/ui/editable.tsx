'use client';

import { type ComponentProps, useEffect, useRef } from 'react';
import { Input, Textarea } from './controls';

type Shared = {
  value: string;
  /** Каже, чи вийшло зберегти. */
  onSave: (value: string) => Promise<boolean>;
};

const PAUSE_MS = 1000;

/** Поки людина пише в полі, його не чіпаємо. */
function show(field: HTMLInputElement | HTMLTextAreaElement | null, value: string) {
  if (field && document.activeElement !== field) field.value = value;
}

/** Поле, яке зберігає себе, коли з нього виходять, і показує нове значення із сервера. */
function useSavedValue<T extends HTMLInputElement | HTMLTextAreaElement>({
  value,
  onSave,
  undo = false,
}: Shared & { /** Чи повертати попереднє, якщо зберегти не вийшло. */ undo?: boolean }) {
  const field = useRef<T>(null);
  const saved = useRef(value);
  useEffect(() => {
    saved.current = value;
    show(field.current, value);
  }, [value]);
  const save = async () => {
    const next = field.current?.value.trim();
    if (next === undefined || next === saved.current) return;
    saved.current = next;
    if ((await onSave(next)) || saved.current !== next) return;
    saved.current = value;
    if (undo) show(field.current, value);
  };
  return { save, field: { ref: field, defaultValue: value, onBlur: save } };
}

/**
 * Довгий текст зберігаємо ще й після паузи: вкладку можуть закрити, не вийшовши з поля. Якщо
 * зберегти не вийшло, він лишається в полі, щоб не писати його вдруге.
 */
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

/** Коротке поле після відмови показує те, що діє насправді. */
export function EditableLine({
  value,
  onSave,
  ...props
}: Shared & Omit<ComponentProps<'input'>, 'value' | 'onBlur' | 'ref'>) {
  const { field } = useSavedValue<HTMLInputElement>({ value, onSave, undo: true });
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
