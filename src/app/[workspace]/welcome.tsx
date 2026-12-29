'use client';

import { ImagePlus } from 'lucide-react';
import Link from 'next/link';
import { Button, buttonClass } from '@/ui/controls';
import { useIntake } from './intake';

/** Порожня дошка пояснює весь шлях: звідки взяти рекламу і як вона сюди потрапляє. */
export function Welcome({
  workspace,
  hasCompetitors,
}: {
  workspace: string;
  hasCompetitors: boolean;
}) {
  const intake = useIntake();
  return (
    <section className="grid min-h-[60vh] place-items-center rounded-2xl border-2 border-dashed border-line-strong px-6 py-14">
      <div className="max-w-lg">
        <h2 className="text-xl font-semibold tracking-tight">Збери сюди рекламу конкурентів</h2>
        <ol className="mt-5 grid gap-4">
          <Step title="Відкрий бібліотеку реклами конкурента">
            {hasCompetitors
              ? 'Посилання вже готові біля кожного конкурента.'
              : 'Додай сайти конкурентів, і посилання на бібліотеки зʼявляться самі.'}
          </Step>
          <Step title="Зроби знімок картки з рекламою">
            У Windows це Win+Shift+S. Захопи й дату початку показу: з неї видно, скільки днів
            реклама тримається.
          </Step>
          <Step title="Натисни тут Ctrl+V">
            Можна вставити й посилання або перетягнути файли, зокрема відео.
          </Step>
        </ol>
        <div className="mt-7 flex flex-wrap gap-2">
          <Link href={`/${workspace}/competitors`} className={buttonClass({ tone: 'primary' })}>
            {hasCompetitors ? 'Відкрити конкурентів' : 'Додати конкурентів'}
          </Link>
          <Button onClick={intake.pick}>
            <ImagePlus aria-hidden />
            Вибрати файли
          </Button>
        </div>
      </div>
    </section>
  );
}

function Step({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <li>
      <p className="font-medium">{title}</p>
      <p className="text-muted">{children}</p>
    </li>
  );
}
