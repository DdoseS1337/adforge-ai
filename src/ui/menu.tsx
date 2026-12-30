'use client';

import { ChevronDown, type LucideIcon } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { buttonClass } from './controls';

type Item = { key: string; label: string; about?: string; onSelect: () => void };

/** Кнопка, яка питає, що саме зробити. */
export function Menu({
  label,
  icon: Icon,
  disabled,
  items,
}: {
  label: string;
  icon?: LucideIcon;
  disabled: boolean;
  items: Item[];
}) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger disabled={disabled} className={buttonClass()}>
        {Icon && <Icon aria-hidden />}
        {label}
        <ChevronDown aria-hidden className="size-3.5! text-muted" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={6}
          collisionPadding={8}
          className="z-50 max-w-76 min-w-56 rounded-lg border border-line bg-surface p-1 shadow-pop"
        >
          {items.map(({ key, label: name, about, onSelect }) => (
            <DropdownMenu.Item
              key={key}
              onSelect={onSelect}
              className="cursor-default rounded-md px-2.5 py-1.5 text-sm outline-none data-highlighted:bg-raised"
            >
              {name}
              {about && <span className="block text-muted">{about}</span>}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
