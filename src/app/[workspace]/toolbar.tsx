'use client';

import clsx from 'clsx';
import { ImagePlus, Search, X } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { type AdFilter, isFiltered } from '@/domain/ad';
import { SOURCES } from '@/domain/links';
import { type Dimension, TAXONOMY, valueOptions } from '@/domain/taxonomy';
import { LONG_RUN_DAYS } from '@/domain/time';
import { Button, Input, Select } from '@/ui/controls';
import { useIntake } from './intake';

const FILTERED: Dimension[] = ['angle', 'hook', 'proof', 'offer', 'delivery'];

export function Toolbar({
  filter,
  brands,
}: {
  filter: AdFilter;
  brands: { id: string; name: string }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const intake = useIntake();
  const text = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const set = (changes: Record<string, string | null>) => {
    const params = new URLSearchParams(search);
    for (const [name, value] of Object.entries(changes)) {
      if (value) params.set(name, value);
      else params.delete(name);
    }
    router.replace(`${pathname}?${params}`, { scroll: false });
  };

  // Адресу могли змінити й не з поля: кнопкою «Назад» або «Скинути».
  useEffect(() => {
    if (text.current && document.activeElement !== text.current) text.current.value = filter.text;
  }, [filter.text]);

  const toggle = (name: string, on: boolean, label: string) => (
    <button
      key={name}
      type="button"
      aria-pressed={on}
      onClick={() => set({ [name]: on ? null : '1' })}
      className={clsx(
        'h-7 rounded-md border px-2 text-sm whitespace-nowrap transition-colors',
        on
          ? 'border-accent bg-accent-soft font-medium'
          : 'border-line bg-surface hover:border-line-strong',
      )}
    >
      {label}
    </button>
  );

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="relative min-w-44 flex-1 sm:max-w-72">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted"
          />
          <Input
            ref={text}
            type="search"
            aria-label="Пошук за текстом, брендом або номером"
            placeholder="Текст, бренд або номер"
            defaultValue={filter.text}
            onChange={(event) => {
              const { value } = event.target;
              clearTimeout(timer.current);
              timer.current = setTimeout(() => set({ q: value.trim() }), 250);
            }}
            className="h-7! pl-7!"
          />
        </span>
        {toggle('starred', filter.starred, 'Обрані')}
        {toggle('long', filter.long, `${LONG_RUN_DAYS}+ днів`)}
        {toggle('unread', filter.unread, 'Не розібрані')}
        <span className="ml-auto flex items-center gap-1.5">
          <Select
            compact
            aria-label="Порядок"
            value={filter.sort}
            onChange={(event) => set({ sort: event.target.value === 'long' ? 'long' : null })}
          >
            <option value="new">Спершу нові</option>
            <option value="long">Спершу довгі</option>
          </Select>
          <Button tone="primary" compact onClick={intake.pick}>
            <ImagePlus aria-hidden />
            Додати
          </Button>
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <Select
          compact
          aria-label="Бренд"
          value={filter.brand ?? ''}
          active={filter.brand !== null}
          onChange={(event) => set({ brand: event.target.value })}
          className="max-w-44"
        >
          <option value="">Усі бренди</option>
          {brands.map((brand) => (
            <option key={brand.id} value={brand.id}>
              {brand.name}
            </option>
          ))}
          <option value="none">Без бренду</option>
        </Select>
        {FILTERED.map((dimension) => (
          <Select
            key={dimension}
            compact
            aria-label={TAXONOMY[dimension].label}
            title={TAXONOMY[dimension].question}
            value={filter.tags[dimension] ?? ''}
            active={Boolean(filter.tags[dimension])}
            onChange={(event) => set({ [dimension]: event.target.value })}
            className="max-w-44"
          >
            <option value="">{TAXONOMY[dimension].label}</option>
            {valueOptions(dimension).map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        ))}
        <Select
          compact
          aria-label="Де показують"
          value={filter.source ?? ''}
          active={filter.source !== null}
          onChange={(event) => set({ source: event.target.value })}
        >
          <option value="">Де показують</option>
          {Object.entries(SOURCES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        {isFiltered(filter) && (
          <Button tone="quiet" compact onClick={() => router.replace(pathname, { scroll: false })}>
            <X aria-hidden />
            Скинути
          </Button>
        )}
      </div>
    </div>
  );
}
