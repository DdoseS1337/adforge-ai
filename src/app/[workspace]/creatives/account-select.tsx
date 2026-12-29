'use client';

import { usePathname, useRouter } from 'next/navigation';
import { Select } from '@/ui/controls';

/** Кабінети не додаємо докупи: у них різні валюти й цілі. */
export function AccountSelect({
  accounts,
  current,
}: {
  accounts: { id: string; name: string }[];
  current: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <Select
      aria-label="Кабінет"
      value={current}
      onChange={(event) => router.replace(`${pathname}?account=${event.target.value}`)}
      className="-mt-0.75 max-w-60"
    >
      {accounts.map(({ id, name }) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </Select>
  );
}
