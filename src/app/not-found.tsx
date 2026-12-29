import type { Metadata } from 'next';
import Link from 'next/link';
import { buttonClass } from '@/ui/controls';
import { Mark } from '@/ui/rail';

export const metadata: Metadata = { title: 'Не знайдено' };

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-12">
      <Mark />
      <h1 className="mt-5 text-xl font-semibold tracking-tight">Такої сторінки немає</h1>
      <p className="mt-1.5 text-muted">
        Можливо, простір видалили або в адресі помилка. На головній відкриється перший простір.
      </p>
      <Link href="/" className={`${buttonClass({ tone: 'primary' })} mt-6 self-start`}>
        На головну
      </Link>
    </main>
  );
}
