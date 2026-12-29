'use client';

import { useRef } from 'react';
import { addBrandsAction } from '@/app/actions';
import { SITE_EXPECTED } from '@/domain/links';
import { Button, Form, Textarea } from '@/ui/controls';
import { useToast } from '@/ui/toast';
import { useAction } from '@/ui/use-action';

export function AddSites({ workspace, kind }: { workspace: string; kind: 'own' | 'competitor' }) {
  const field = useRef<HTMLTextAreaElement>(null);
  const toast = useToast();
  const { run, busy } = useAction();

  const submit = () => {
    const text = field.current?.value.trim();
    if (!text) return field.current?.focus();
    run(
      () => addBrandsAction(workspace, text, kind),
      ({ added, existed, rejected, warnings }) => {
        if (field.current) field.current.value = rejected.join('\n');
        const parts = [
          added.length > 0 && `Додано: ${added.join(', ')}.`,
          existed.length > 0 && `Вже є: ${existed.join(', ')}.`,
          ...warnings.map((warning) => `${warning}.`),
          rejected.length > 0 && `Не підходить: ${rejected.join(', ')}. ${SITE_EXPECTED}`,
        ].filter(Boolean);
        toast(parts.join(' '));
      },
    );
  };

  return (
    <Form
      onData={submit}
      className="mt-4 flex max-w-2xl flex-wrap items-start gap-2 sm:flex-nowrap"
    >
      <Textarea
        ref={field}
        rows={1}
        aria-label={kind === 'own' ? 'Адреса нашого сайту' : 'Адреси конкурентів'}
        placeholder={
          kind === 'own' ? 'shop.example' : 'Сайти або сторінки в соцмережах, кожну з нового рядка'
        }
        className="min-h-8.5! py-1.5!"
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey || kind === 'own')) {
            event.preventDefault();
            submit();
          }
        }}
      />
      <Button type="submit" tone="primary" disabled={busy}>
        {busy ? 'Читаю сайти…' : 'Додати'}
      </Button>
    </Form>
  );
}
