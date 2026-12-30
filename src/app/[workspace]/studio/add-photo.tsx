'use client';

import { ImagePlus } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { Button, Form } from '@/ui/controls';
import { Modal } from '@/ui/modal';
import { useUpload } from '@/ui/use-upload';

/** Вікно, у якому до студії додають фото: товару або його деталі. */
export function AddPhoto({
  title,
  action,
  url,
  hint,
  trigger,
  onAdded,
  children,
}: {
  title: string;
  action: string;
  /** Куди надсилати форму. */
  url: string;
  /** Яке фото підійде. */
  hint: string;
  trigger: ReactNode;
  onAdded?: (id: string) => void;
  /** Решта полів форми. */
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const { send, busy, error, setError } = useUpload(url);

  const take = (files: FileList | null) => {
    const file = [...(files ?? [])].find(({ type }) => type.startsWith('image/'));
    if (!file) return;
    setPhoto(file);
    setError(null);
  };
  const change = (next: boolean) => {
    setOpen(next);
    if (!next) {
      setPhoto(null);
      setError(null);
    }
  };
  const save = async (form: FormData) => {
    if (!photo) return setError('Додай фото.');
    form.set('photo', photo);
    const id = await send(form);
    if (!id) return;
    change(false);
    onAdded?.(id);
  };

  return (
    <Modal
      title={title}
      open={open}
      onOpenChange={change}
      onPaste={(event) => take(event.clipboardData.files)}
      trigger={trigger}
    >
      <Form onData={save} className="grid gap-4">
        <PhotoPicker photo={photo} hint={hint} onFiles={take} />
        {children}
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <Button type="submit" tone="primary" disabled={busy} className="justify-self-start">
          {busy ? 'Зберігаю…' : action}
        </Button>
      </Form>
    </Modal>
  );
}

function PhotoPicker({
  photo,
  hint,
  onFiles,
}: {
  photo: File | null;
  hint: string;
  onFiles: (files: FileList | null) => void;
}) {
  const [over, setOver] = useState(false);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: перетягнути можна, але є й звичайний вибір файла
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        onFiles(event.dataTransfer.files);
      }}
    >
      <label
        className={`grid min-h-40 cursor-pointer place-items-center rounded-lg border border-dashed px-4 py-5 text-center text-sm transition-colors has-focus-visible:outline-2 has-focus-visible:outline-accent ${
          over ? 'border-accent bg-accent-soft' : 'border-line-strong hover:border-ink'
        }`}
      >
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(event) => {
            onFiles(event.target.files);
            event.target.value = '';
          }}
        />
        {photo ? (
          <PhotoPreview photo={photo} />
        ) : (
          <span>
            <ImagePlus aria-hidden className="mx-auto mb-2 size-6 text-muted" />
            <span className="block font-medium">Обери фото, перетягни його сюди або Ctrl+V</span>
            <span className="mt-1 block text-muted">{hint}</span>
          </span>
        )}
      </label>
    </div>
  );
}

function PhotoPreview({ photo }: { photo: File }): ReactNode {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const address = URL.createObjectURL(photo);
    setUrl(address);
    return () => URL.revokeObjectURL(address);
  }, [photo]);
  if (!url) return null;
  return (
    <span className="grid justify-items-center gap-2">
      <img src={url} alt="Обране фото" className="checker max-h-52 rounded-[3px]" />
      <span className="text-muted">Натисни, щоб обрати інше</span>
    </span>
  );
}
