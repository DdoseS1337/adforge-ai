'use client';

import clsx from 'clsx';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect } from 'react';
import { buttonClass } from './controls';

export type PanelLinks = { close: string; previous: string | null; next: string | null };

/** Подробиці поруч зі списком, а на вузькому екрані поверх нього. Esc закриває, стрілки гортають. */
export function Panel({
  label,
  heading,
  links,
  children,
}: {
  label: string;
  heading: ReactNode;
  links: PanelLinks;
  children: ReactNode;
}) {
  const router = useRouter();
  const { close, previous, next } = links;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest('input, textarea, select, [role=dialog]')
      ) {
        return;
      }
      if (event.key === 'Escape') router.replace(close, { scroll: false });
      if (event.key === 'ArrowLeft' && previous) router.replace(previous, { scroll: false });
      if (event.key === 'ArrowRight' && next) router.replace(next, { scroll: false });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [router, close, previous, next]);

  return (
    <aside
      aria-label={label}
      className="fixed inset-0 z-30 overflow-y-auto bg-surface lg:sticky lg:top-0 lg:inset-auto lg:h-dvh lg:w-105 lg:shrink-0 lg:border-l lg:border-line"
    >
      <header className="sticky top-0 z-10 flex items-center gap-1 border-b border-line bg-surface py-2 pr-2 pl-5">
        <span className="mr-auto flex min-w-0 items-baseline gap-2.5">{heading}</span>
        <StepLink href={previous} label="Назад (←)">
          <ChevronLeft aria-hidden />
        </StepLink>
        <StepLink href={next} label="Далі (→)">
          <ChevronRight aria-hidden />
        </StepLink>
        <Link
          href={close}
          replace
          scroll={false}
          title="Закрити (Esc)"
          className={buttonClass({ tone: 'quiet', compact: true })}
        >
          <X aria-hidden />
          <span className="sr-only">Закрити</span>
        </Link>
      </header>
      {children}
      <div className="h-8" />
    </aside>
  );
}

function StepLink({
  href,
  label,
  children,
}: {
  href: string | null;
  label: string;
  children: ReactNode;
}) {
  const look = buttonClass({ tone: 'quiet', compact: true });
  if (!href) {
    return (
      <span aria-hidden className={clsx(look, 'opacity-30')}>
        {children}
      </span>
    );
  }
  return (
    <Link href={href} replace scroll={false} title={label} className={look}>
      {children}
      <span className="sr-only">{label}</span>
    </Link>
  );
}

export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </>
  );
}

export function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6 px-5">
      <h3 className="mb-1.5 text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}
