import clsx from 'clsx';
import { ChevronDown } from 'lucide-react';
import type { ComponentProps } from 'react';

type ButtonLook = { tone?: 'primary' | 'plain' | 'quiet' | 'danger'; compact?: boolean };

export function buttonClass({ tone = 'plain', compact = false }: ButtonLook = {}) {
  return clsx(
    'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors disabled:cursor-default disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
    compact ? 'h-7 px-2 text-sm' : 'h-8.5 px-3 text-sm',
    tone === 'primary' && 'bg-ink text-canvas hover:bg-ink/85',
    tone === 'plain' && 'border border-line bg-surface hover:border-line-strong hover:bg-raised',
    tone === 'quiet' && 'text-muted hover:bg-ink/6 hover:text-ink',
    tone === 'danger' && 'bg-danger text-surface hover:bg-danger/85',
  );
}

export function Button({
  tone,
  compact,
  className,
  type = 'button',
  ...props
}: ComponentProps<'button'> & ButtonLook) {
  return (
    <button type={type} className={clsx(buttonClass({ tone, compact }), className)} {...props} />
  );
}

/**
 * Форма, що лишає введене після відправки. Якщо дати React дію через action, він очистить поля
 * навіть тоді, коли сервер відповів помилкою.
 */
export function Form({
  onData,
  ...props
}: Omit<ComponentProps<'form'>, 'action' | 'onSubmit'> & { onData: (form: FormData) => void }) {
  return (
    <form
      {...props}
      onSubmit={(event) => {
        event.preventDefault();
        onData(new FormData(event.currentTarget));
      }}
    />
  );
}

const FIELD =
  'w-full rounded-md border border-line bg-surface text-sm text-ink transition-colors hover:border-line-strong focus:border-accent focus:outline-none';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={clsx(FIELD, 'h-8.5 px-2.5', className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      className={clsx(
        FIELD,
        'field-sizing-content min-h-16 px-2.5 py-2 supports-[field-sizing:content]:resize-none',
        className,
      )}
      {...props}
    />
  );
}

/** Звичайний список браузера: працює з клавіатури, на телефоні й у програмах екранного читання. */
export function Select({
  className,
  compact,
  active,
  ...props
}: ComponentProps<'select'> & { compact?: boolean; active?: boolean }) {
  return (
    <span className={clsx('relative inline-block', className)}>
      <select
        className={clsx(
          FIELD,
          'field-sizing-content appearance-none truncate pr-7',
          compact ? 'h-7 pl-2' : 'h-8.5 pl-2.5',
          active && 'border-accent bg-accent-soft font-medium',
        )}
        {...props}
      />
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-2 size-3.5 -translate-y-1/2 text-muted"
      />
    </span>
  );
}

/** Перемикач або прапорець у вигляді кнопки: одне натискання, а вибір видно без списку. */
export function Chip({ className, children, ...props }: ComponentProps<'input'>) {
  return (
    <label
      className={clsx(
        'flex h-7 min-w-7 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-line px-2 text-sm tabular-nums transition-colors hover:border-line-strong has-checked:border-accent has-checked:bg-accent-soft has-checked:font-medium has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent',
        className,
      )}
    >
      <input {...props} className="sr-only" />
      {children}
    </label>
  );
}
