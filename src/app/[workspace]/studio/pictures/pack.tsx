'use client';

import { Archive, Download } from 'lucide-react';
import { useState } from 'react';
import { plural } from '@/domain/time';
import { Button, buttonClass } from '@/ui/controls';
import { Modal } from '@/ui/modal';

export type Pack = { href: string; code: string | null; title: string; files: number };

/** Прийняте одним архівом. Коли є файли кількох ідей, людина обирає, що саме запускає. */
export function PackButton({ packs }: { packs: Pack[] }) {
  const [open, setOpen] = useState(false);
  const label = (
    <>
      <Archive aria-hidden />
      Завантажити архівом
    </>
  );
  const [only] = packs;
  if (only && packs.length === 1) {
    return (
      <a href={only.href} download className={buttonClass()}>
        {label}
      </a>
    );
  }
  return (
    <Modal
      title="Що завантажити?"
      open={open}
      onOpenChange={setOpen}
      trigger={<Button>{label}</Button>}
    >
      <ul className="-mx-2">
        {packs.map(({ href, code, title, files }) => (
          <li key={href}>
            <a
              href={href}
              download
              className="flex items-center gap-3 rounded-md px-2 py-2 hover:bg-raised"
            >
              {code && <span className="code shrink-0 text-muted">{code}</span>}
              <span className="min-w-0 flex-1 truncate">{title}</span>
              <span className="shrink-0 text-sm text-muted">
                {files} {plural(files, 'файл', 'файли', 'файлів')}
              </span>
              <Download aria-hidden className="size-4 shrink-0 text-muted" />
            </a>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
