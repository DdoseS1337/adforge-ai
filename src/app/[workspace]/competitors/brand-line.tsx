'use client';

import { ArrowUpRight, Settings2 } from 'lucide-react';
import Link from 'next/link';
import { Dialog } from 'radix-ui';
import { useState } from 'react';
import { deleteBrandAction, markReviewedAction, updateBrandAction } from '@/app/actions';
import { SOCIAL_LABELS, type SocialNetwork, type Socials } from '@/domain/socials';
import { daysBetween, daysLabel, plural } from '@/domain/time';
import { BrandIcon } from '@/ui/brand-icon';
import { Confirm } from '@/ui/confirm';
import { Button, buttonClass, Form, Input } from '@/ui/controls';
import { useToast } from '@/ui/toast';
import { boardUrl } from '@/ui/urls';
import { useAction } from '@/ui/use-action';

type Brand = {
  id: string;
  name: string;
  domain: string | null;
  kind: 'own' | 'competitor';
  socials: Socials;
  iconSha256: string | null;
  metaPageId: string | null;
  reviewedAt: string | null;
  ads: number;
  running: number;
};

/** Рекламу міняють щотижня: довше без перевірки, і новинки проходять повз. */
const REVIEW_EVERY_DAYS = 7;

function reviewedLabel(reviewedAt: string | null, now: string): { text: string; due: boolean } {
  if (!reviewedAt) return { text: 'Ще не перевіряли', due: true };
  const days = daysBetween(reviewedAt, now);
  return {
    text: days === 0 ? 'Перевірено сьогодні' : `Перевірено ${daysLabel(days)} тому`,
    due: days >= REVIEW_EVERY_DAYS,
  };
}

export function BrandLine({
  workspace,
  brand,
  libraries,
  now,
}: {
  workspace: string;
  brand: Brand;
  libraries: { meta: string; google: string | null };
  now: string;
}) {
  const { run } = useAction();
  const [settings, setSettings] = useState(false);
  const reviewed = reviewedLabel(brand.reviewedAt, now);
  const library = (label: string, href: string) => (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      onClick={() => run(() => markReviewedAction(workspace, brand.id))}
      className={buttonClass({ compact: true })}
    >
      {label}
      <ArrowUpRight aria-hidden />
    </a>
  );

  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-3 px-4 py-3">
      <span className="flex min-w-56 flex-1 items-center gap-3">
        <BrandIcon workspace={workspace} name={brand.name} sha256={brand.iconSha256} />
        <span className="min-w-0">
          <span className="block truncate font-medium">{brand.name}</span>
          <span className="flex flex-wrap gap-x-2.5 text-xs text-muted">
            {brand.domain && (
              <a
                href={`https://${brand.domain}`}
                target="_blank"
                rel="noreferrer"
                className="hover:text-ink hover:underline"
              >
                {brand.domain}
              </a>
            )}
            {Object.entries(brand.socials).map(([network, url]) => (
              <a
                key={network}
                href={url}
                target="_blank"
                rel="noreferrer"
                className="hover:text-ink hover:underline"
              >
                {SOCIAL_LABELS[network as SocialNetwork]}
              </a>
            ))}
          </span>
        </span>
      </span>

      <span className="w-40 text-sm">
        {brand.ads > 0 ? (
          <Link href={boardUrl(workspace, { brand: brand.id })} className="hover:underline">
            {brand.ads} {plural(brand.ads, 'реклама', 'реклами', 'реклам')}
            <span className="block text-xs text-muted">крутиться {brand.running}</span>
          </Link>
        ) : (
          <span className="block text-muted">Реклами ще немає</span>
        )}
        {!brand.metaPageId && (
          <button
            type="button"
            onClick={() => setSettings(true)}
            className="text-xs font-medium text-accent hover:underline"
          >
            Вказати сторінку Meta
          </button>
        )}
      </span>

      <span className="grid w-60 gap-1">
        <span className="flex gap-1.5">
          {library('Meta', libraries.meta)}
          {libraries.google && library('Google', libraries.google)}
        </span>
        <span className={reviewed.due ? 'text-xs font-medium' : 'text-xs text-muted'}>
          {reviewed.text}
        </span>
      </span>

      <BrandSettings
        workspace={workspace}
        brand={brand}
        libraryUrl={libraries.meta}
        open={settings}
        setOpen={setSettings}
      />
    </li>
  );
}

function BrandSettings({
  workspace,
  brand,
  libraryUrl,
  open,
  setOpen,
}: {
  workspace: string;
  brand: Brand;
  libraryUrl: string;
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  const toast = useToast();
  const { run, busy } = useAction();

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button tone="quiet" compact>
          <Settings2 aria-hidden />
          <span className="sr-only">Налаштувати {brand.name}</span>
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 z-50 w-[min(30rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-xl bg-surface p-5 shadow-pop"
        >
          <Dialog.Title className="text-lg font-semibold">{brand.name}</Dialog.Title>
          <Form
            className="mt-4 grid gap-4"
            onData={(form) =>
              run(
                () =>
                  updateBrandAction(workspace, brand.id, {
                    name: String(form.get('name')),
                    site: String(form.get('site')),
                    metaLibrary: String(form.get('metaLibrary')),
                  }),
                (warning) => {
                  setOpen(false);
                  if (warning) toast(`Збережено. ${warning}.`);
                },
              )
            }
          >
            <label className="grid gap-1.5">
              <span className="text-sm font-medium">Назва</span>
              <Input name="name" defaultValue={brand.name} required maxLength={80} />
            </label>
            <label className="grid gap-1.5">
              <span className="text-sm font-medium">Сайт</span>
              <Input name="site" defaultValue={brand.domain ?? ''} placeholder="shop.example" />
              {!brand.domain && (
                <span className="text-sm text-muted">
                  За сайтом Google показує рекламу бренду, а ми беремо значок і соцмережі.
                </span>
              )}
            </label>
            <label className="grid gap-1.5">
              <span className="text-sm font-medium">Сторінка бренду в бібліотеці Meta</span>
              <Input
                name="metaLibrary"
                defaultValue={brand.metaPageId ? libraryUrl : ''}
                placeholder="https://www.facebook.com/ads/library/?…view_all_page_id=…"
              />
              <span className="text-sm text-muted">
                {brand.metaPageId ? (
                  'За цією сторінкою «Знайти нове» збирає рекламу бренду.'
                ) : (
                  <>
                    Відкрий{' '}
                    <a
                      href={libraryUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-accent hover:underline"
                    >
                      бібліотеку реклами
                    </a>
                    , почни вводити назву бренду, вибери його сторінку в підказках і скопіюй адресу
                    сюди. Тоді «Знайти нове» збиратиме його рекламу.
                  </>
                )}
              </span>
            </label>
            <div className="flex items-center gap-2">
              <Confirm
                title={`Прибрати «${brand.name}»?`}
                description="Збережена реклама залишиться на дошці без бренду."
                action="Прибрати"
                onConfirm={() => run(() => deleteBrandAction(workspace, brand.id))}
              >
                <Button tone="quiet" className="mr-auto -ml-3">
                  Прибрати бренд
                </Button>
              </Confirm>
              <Dialog.Close asChild>
                <Button>Скасувати</Button>
              </Dialog.Close>
              <Button type="submit" tone="primary" disabled={busy}>
                Зберегти
              </Button>
            </div>
          </Form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
