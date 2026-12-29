'use client';

import { startTransition, useActionState } from 'react';
import { createWorkspaceAction } from '@/app/actions';
import { Button, Form, Input, Select } from '@/ui/controls';

const COUNTRIES = {
  UA: 'Україна',
  PL: 'Польща',
  DE: 'Німеччина',
  GB: 'Велика Британія',
  US: 'США',
};

export function WorkspaceForm() {
  const [error, submit, busy] = useActionState(createWorkspaceAction, null);
  return (
    <Form onData={(form) => startTransition(() => submit(form))} className="mt-7 grid gap-4">
      <label className="grid gap-1.5">
        <span className="font-medium">Назва бізнесу</span>
        <Input name="name" required minLength={2} maxLength={60} autoComplete="off" autoFocus />
      </label>
      <label className="grid gap-1.5">
        <span className="font-medium">Твій сайт</span>
        <Input name="site" placeholder="shop.example" autoComplete="off" />
        <span className="text-sm text-muted">
          Можна пропустити. З головної сторінки візьмемо значок і соцмережі.
        </span>
      </label>
      <label className="grid gap-1.5">
        <span className="font-medium">Де показують рекламу</span>
        <Select name="country" defaultValue="UA" className="block">
          {Object.entries(COUNTRIES).map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </Select>
      </label>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      <Button type="submit" tone="primary" disabled={busy} className="mt-1 justify-self-start">
        {busy ? 'Створюю…' : 'Створити простір'}
      </Button>
    </Form>
  );
}
