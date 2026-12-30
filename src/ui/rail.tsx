'use client';

import clsx from 'clsx';
import {
  Camera,
  ChartNoAxesColumnIncreasing,
  Check,
  ChevronsUpDown,
  LayoutGrid,
  Lightbulb,
  Plug,
  Plus,
  ScanEye,
  Store,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { DropdownMenu } from 'radix-ui';
import type { Counts } from '@/server/overview';
import { useJob } from './pulse';

type Option = { slug: string; name: string; isDemo: boolean };

export function Rail({
  workspace,
  workspaces,
  counts,
}: {
  workspace: Option;
  workspaces: Option[];
  counts: Counts;
}) {
  const pathname = usePathname();
  const base = `/${workspace.slug}`;
  const items = [
    { href: base, label: 'Дошка', icon: LayoutGrid, count: counts.ads },
    { href: `${base}/competitors`, label: 'Конкуренти', icon: Store, count: counts.competitors },
    { href: `${base}/insights`, label: 'Висновки', icon: ScanEye },
    { href: `${base}/ideas`, label: 'Ідеї', icon: Lightbulb, count: counts.ideas },
    { href: `${base}/studio`, label: 'Студія', icon: Camera, count: counts.undecided },
    { href: `${base}/creatives`, label: 'Креативи', icon: ChartNoAxesColumnIncreasing },
    { href: `${base}/claude`, label: 'Підключити Claude', icon: Plug },
  ];

  return (
    <header className="z-20 flex items-center gap-2 border-b border-line bg-canvas px-3 py-2 md:sticky md:top-0 md:h-dvh md:w-52 md:shrink-0 md:flex-col md:items-stretch md:gap-0 md:border-r md:border-b-0 md:px-3 md:py-4">
      <WorkspaceMenu current={workspace} workspaces={workspaces} />
      <nav aria-label="Розділи" className="flex min-w-0 gap-0.5 md:mt-5 md:flex-col">
        {items.map(({ href, label, icon: Icon, count }) => {
          // Розділ лишається поточним і на своїх вкладках. Дошка лежить у корені, тож лише сама.
          const current = pathname === href || (href !== base && pathname.startsWith(`${href}/`));
          return (
            <Link
              key={href}
              href={href}
              aria-current={current ? 'page' : undefined}
              className={clsx(
                'relative flex h-8.5 items-center gap-2.5 rounded-md px-2 text-sm font-medium whitespace-nowrap transition-colors md:px-2.5',
                current ? 'bg-surface text-ink' : 'text-muted hover:bg-ink/5 hover:text-ink',
              )}
            >
              <Icon aria-hidden className="size-4 shrink-0" />
              {/* На вузькому екрані підпис має лише поточний розділ, інакше меню не влазить. */}
              <span className={clsx(!current && 'max-md:sr-only')}>{label}</span>
              {Boolean(count) && (
                <span className={clsx('code ml-auto text-muted', !current && 'max-md:hidden')}>
                  {count}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      <JobNote drawing={counts.drawing} />
    </header>
  );
}

function WorkspaceMenu({ current, workspaces }: { current: Option; workspaces: Option[] }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="flex min-w-0 shrink-0 items-center gap-2.5 rounded-md p-1.5 text-left hover:bg-ink/5">
        <Mark />
        <span className="hidden min-w-0 flex-1 md:block">
          <span className="block text-sm leading-tight font-semibold">AdForge</span>
          <span className="block truncate text-xs text-muted">{current.name}</span>
        </span>
        <ChevronsUpDown aria-hidden className="hidden size-3.5 shrink-0 text-muted md:block" />
        <span className="sr-only">Змінити простір</span>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={6}
          className="z-50 min-w-56 rounded-lg border border-line bg-surface p-1 shadow-pop"
        >
          {workspaces.map((option) => (
            <DropdownMenu.Item key={option.slug} asChild>
              <Link href={`/${option.slug}`} className={MENU_ITEM}>
                <span className="min-w-0 flex-1 truncate">{option.name}</span>
                {option.isDemo && <span className="text-xs text-muted">демо</span>}
                {option.slug === current.slug && <Check aria-label="відкрито" className="size-4" />}
              </Link>
            </DropdownMenu.Item>
          ))}
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.Item asChild>
            <Link href="/new" className={MENU_ITEM}>
              <Plus aria-hidden className="size-4 text-muted" />
              Новий простір
            </Link>
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

const MENU_ITEM =
  'flex h-8.5 items-center gap-2 rounded-md px-2.5 text-sm outline-none data-highlighted:bg-raised';

/** Кадр контрольного відбитка з обведеним маркером кутом. */
export function Mark() {
  return (
    <svg viewBox="0 0 28 28" aria-hidden="true" className="size-7 shrink-0">
      <rect x="1" y="1" width="26" height="26" rx="6" className="fill-ink" />
      <rect x="6" y="6" width="7" height="16" rx="1.5" className="fill-canvas opacity-45" />
      <rect x="15" y="6" width="7" height="7" rx="1.5" className="fill-mark" />
      <rect x="15" y="15" width="7" height="7" rx="1.5" className="fill-canvas opacity-45" />
    </svg>
  );
}

function JobNote({ drawing }: { drawing: number }) {
  const job = useJob();
  const studio = drawing > 0 && `Студія малює: ще ${drawing}`;
  const note =
    job?.status === 'running'
      ? {
          analyze: `Claude розбирає: ${job.done} із ${job.total}`,
          ideas: 'Claude складає ідеї',
          collect: 'Питаю Meta про нове',
          sync: 'Читаю кабінет Meta',
          scripts: 'Claude пише сценарії',
        }[job.task]
      : studio;
  if (!note) return null;
  return <p className="ml-auto text-xs text-muted md:mt-auto md:ml-0 md:px-2.5">{note}</p>;
}
