'use client';

import clsx from 'clsx';
import { type ReactNode, useEffect, useState } from 'react';
import { saveAdAction } from '@/app/actions';
import { type AdText, type Format, LOOKS, type Look } from '@/domain/studio';
import { Button, Chip, Input, Textarea } from '@/ui/controls';
import { shotUrl } from '@/ui/urls';
import { useOrder } from '@/ui/use-order';
import { stageStyle } from '../stage';

/** Пауза, після якої перемальовуємо: на кожну літеру це було б зайвим. */
const PAUSE_MS = 350;

type Preview = { src: string | null; error: string | null; busy: boolean };

/** Картинка з текстом, яку сервер складає, поки людина пише. */
function usePreview(url: string, text: AdText): Preview {
  const [preview, setPreview] = useState<Preview>({ src: null, error: null, busy: true });
  useEffect(() => {
    const abort = new AbortController();
    setPreview((last) => ({ ...last, busy: true }));
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(text),
          signal: abort.signal,
        });
        if (!response.ok) {
          const answer = await response.json().catch(() => null);
          const error = answer?.error ?? 'Не вдалося показати. Спробуй ще раз.';
          setPreview((last) => ({ ...last, error, busy: false }));
          return;
        }
        const src = URL.createObjectURL(await response.blob());
        setPreview((last) => {
          if (last.src) URL.revokeObjectURL(last.src);
          return { src, error: null, busy: false };
        });
      } catch {
        if (abort.signal.aborted) return;
        setPreview((last) => ({ ...last, error: 'Немає звʼязку із застосунком.', busy: false }));
      }
    }, PAUSE_MS);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [url, text]);
  return preview;
}

/** Текст поверх прийнятого файла. Літери складає застосунок, тож у них не буває помилок моделі. */
export function TextForm({
  workspace,
  clean,
  start,
  onClose,
  onSaved,
}: {
  workspace: string;
  /** Файл без тексту. Ролик показуємо одним кадром. */
  clean: { id: string; format: Format; video: boolean };
  start: AdText;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const [text, setText] = useState(start);
  const { order, busy } = useOrder();
  const preview = usePreview(`/api/${workspace}/shot/${clean.id}/text`, text);
  const set = (changes: Partial<AdText>) => setText((last) => ({ ...last, ...changes }));
  // Порожній заголовок це ще не помилка: людина щойно відкрила форму.
  const error = text.headline.trim() ? preview.error : null;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        order((batch) => saveAdAction(workspace, { batch, parentId: clean.id, text }), onSaved);
      }}
    >
      <div className="bg-raised">
        <img
          src={preview.src ?? shotUrl(workspace, clean.id, clean.video ? 'small' : 'full')}
          alt={clean.video ? 'Перший кадр ролика з текстом' : 'Як виглядатиме реклама'}
          style={stageStyle(clean.format)}
          className={clsx(
            'mx-auto h-auto transition-opacity',
            preview.busy && text.headline.trim() && 'opacity-80',
          )}
        />
      </div>
      {clean.video && (
        <p className="px-5 pt-3 text-sm text-muted">
          Це перший кадр. Текст стоятиме до кінця ролика.
        </p>
      )}
      <div className="grid gap-3.5 px-5 pt-4">
        <fieldset>
          <legend className="mb-1 text-sm font-medium">Вигляд</legend>
          <div className="grid grid-cols-3 gap-1.5">
            {(Object.keys(LOOKS) as Look[]).map((look) => (
              <Chip
                key={look}
                type="radio"
                name="look"
                title={LOOKS[look].about}
                checked={text.look === look}
                onChange={() => set({ look })}
                className="h-8.5"
              >
                {LOOKS[look].label}
              </Chip>
            ))}
          </div>
        </fieldset>
        <Field label="Заголовок" note={`${text.headline.length} із 90`}>
          <Textarea
            required
            autoFocus
            maxLength={90}
            rows={2}
            value={text.headline}
            onChange={(event) => set({ headline: event.target.value.replace(/\n/g, ' ') })}
            placeholder="Кава, що не поспішає"
            className="min-h-0!"
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ціна" note="якщо треба">
            <Input
              maxLength={24}
              value={text.price}
              onChange={(event) => set({ price: event.target.value })}
              placeholder="790 ₴"
              autoComplete="off"
            />
          </Field>
          <Field label="Кнопка" note="якщо треба">
            <Input
              maxLength={24}
              value={text.button}
              onChange={(event) => set({ button: event.target.value })}
              placeholder="Обрати колір"
              autoComplete="off"
            />
          </Field>
        </div>
        <Field label="Бренд" note="якщо треба">
          <Input
            maxLength={40}
            value={text.brand}
            onChange={(event) => set({ brand: event.target.value })}
            autoComplete="off"
          />
        </Field>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <Button
            type="submit"
            tone="primary"
            disabled={busy || preview.busy || !preview.src || preview.error !== null}
          >
            {busy ? 'Зберігаю…' : 'Зберегти рекламу'}
          </Button>
          <Button onClick={onClose}>Скасувати</Button>
        </div>
      </div>
    </form>
  );
}

function Field({ label, note, children }: { label: string; note: string; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: поле передають усередину
    <label className="grid content-start gap-1">
      <span className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-xs text-muted">{note}</span>
      </span>
      {children}
    </label>
  );
}
