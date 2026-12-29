'use client';

import { ImagePlus, Plus, Scissors, Sparkles, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useId, useState } from 'react';
import {
  cutProductAction,
  deleteProductAction,
  describeProductAction,
  updateProductAction,
} from '@/app/actions';
import { isOpen } from '@/domain/studio';
import type { ProductCard } from '@/server/studio';
import { Confirm } from '@/ui/confirm';
import { Button, Form, Input } from '@/ui/controls';
import { EditableLine } from '@/ui/editable';
import { Modal } from '@/ui/modal';
import { productUrl } from '@/ui/urls';
import { useAction } from '@/ui/use-action';
import { addTileClass, Tile, TileName } from './tile';

const isCutting = ({ cutting }: ProductCard) => cutting !== null && isOpen(cutting.status);

/** Товари студії. Поруч із вибраним видно, як його назве модель. */
export function Products({
  workspace,
  products,
  selected,
  canCut,
  onSelect,
}: {
  workspace: string;
  products: ProductCard[];
  selected: ProductCard | null;
  /** Чи є чим вирізати тло. */
  canCut: boolean;
  onSelect: (id: string) => void;
}) {
  const { run, busy: describing } = useAction();
  const describe = (id: string) => run(() => describeProductAction(workspace, id));

  return (
    <section aria-labelledby="studio-products">
      <h2 id="studio-products" className="text-sm font-semibold">
        Товар
      </h2>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-3.5">
        {products.map((product) => (
          <Tile
            key={product.id}
            group="product"
            label={product.name}
            checked={product.id === selected?.id}
            onSelect={() => onSelect(product.id)}
          >
            <ProductPicture workspace={workspace} product={product} />
          </Tile>
        ))}
        <div className="w-22">
          <AddProduct
            workspace={workspace}
            onAdded={(id) => {
              onSelect(id);
              describe(id);
            }}
          />
          <TileName>Додати товар</TileName>
        </div>
      </div>
      {selected && (
        <Settings
          key={selected.id}
          workspace={workspace}
          product={selected}
          canCut={canCut}
          describing={describing}
          onDescribe={() => describe(selected.id)}
        />
      )}
    </section>
  );
}

function ProductPicture({ workspace, product }: { workspace: string; product: ProductCard }) {
  const { cutoutSha256, photoSha256 } = product;
  const note = isCutting(product) ? 'Вирізаю тло…' : cutoutSha256 ? null : 'Тло не вирізано';
  return (
    <span className="checker block aspect-square">
      <img
        src={productUrl(workspace, cutoutSha256 ?? photoSha256)}
        alt=""
        className={`size-full object-contain ${cutoutSha256 ? 'p-1.5' : 'opacity-40'}`}
      />
      {note && (
        <span className="absolute inset-x-0 bottom-0 bg-ink/80 px-1.5 py-1 text-center text-xs text-canvas">
          {note}
        </span>
      )}
    </span>
  );
}

function Settings({
  workspace,
  product,
  canCut,
  describing,
  onDescribe,
}: {
  workspace: string;
  product: ProductCard;
  canCut: boolean;
  describing: boolean;
  onDescribe: () => void;
}) {
  const { run, busy } = useAction();
  const { id, name, phrase, seeThrough, warning, cutoutSha256, cutting } = product;
  const phraseId = useId();
  const waiting = isCutting(product);

  return (
    <div className="mt-3 text-sm">
      {!cutoutSha256 && !waiting && (
        <p className="mb-2 max-w-2xl">
          {cutting?.error ??
            (canCut
              ? 'Тло цього товару ще не вирізано.'
              : 'Тло виріже ComfyUI, щойно його підключиш. Або додай фото, на якому товар уже без тла: PNG чи WebP.')}
        </p>
      )}
      {warning && <p className="mb-2 max-w-2xl text-danger">{warning}</p>}
      <details open={!phrase}>
        <summary className="max-w-max text-muted hover:text-ink">
          {phrase ? (
            <>
              Для моделі це <span className="text-ink">{phrase}</span>
            </>
          ) : (
            'Як назвати товар моделі?'
          )}
        </summary>
        <div className="mt-2.5 grid max-w-3xl gap-x-6 gap-y-3 rounded-md bg-raised px-3.5 py-3.5 @2xl:@max-5xl:grid-cols-2">
          <div className="grid content-start gap-1">
            <label htmlFor={phraseId} className="font-medium">
              Назва для моделі, англійською
            </label>
            <EditableLine
              id={phraseId}
              value={phrase}
              onSave={(value) => run(() => updateProductAction(workspace, id, { phrase: value }))}
              placeholder={describing ? 'Claude дивиться на фото…' : 'green travel tumbler'}
              maxLength={120}
              autoComplete="off"
              spellCheck={false}
              lang="en"
            />
            <p className="text-muted">Колір, матеріал і що це. Назву бренду не пиши.</p>
          </div>
          <div className="grid content-start gap-1">
            <label className="font-medium">
              <span className="mb-1 block">Назва товару</span>
              <EditableLine
                value={name}
                onSave={(value) => run(() => updateProductAction(workspace, id, { name: value }))}
                maxLength={80}
                autoComplete="off"
                className="font-normal"
              />
            </label>
            <p className="text-muted">З неї почнеться назва файла.</p>
          </div>
          <label className="flex items-start gap-2 @2xl:@max-5xl:col-span-2">
            <input
              type="checkbox"
              checked={seeThrough}
              onChange={(event) => {
                const { checked } = event.target;
                run(() => updateProductAction(workspace, id, { seeThrough: checked }));
              }}
              className="mt-0.75 accent-(--accent)"
            />
            <span>
              Прозорий або дзеркальний
              <span className="block text-muted">
                Такий товар модель малює сама, щоб крізь нього було видно сцену. Потім звір його з
                фото.
              </span>
            </span>
          </label>
          {cutoutSha256 && !waiting && cutting?.error && (
            <p className="text-danger @2xl:@max-5xl:col-span-2">
              Вирізати ще раз не вийшло, лишилося попереднє. {cutting.error}
            </p>
          )}
          <div className="-mx-2 flex flex-wrap gap-1 @2xl:@max-5xl:col-span-2">
            <Button tone="quiet" compact disabled={describing} onClick={onDescribe}>
              <Sparkles aria-hidden />
              {describing ? 'Claude дивиться…' : 'Запитати Claude'}
            </Button>
            {canCut && (
              <Button
                tone="quiet"
                compact
                disabled={busy || waiting}
                onClick={() => run(() => cutProductAction(workspace, id))}
              >
                <Scissors aria-hidden />
                Вирізати тло {cutoutSha256 || cutting ? 'ще раз' : ''}
              </Button>
            )}
            <Confirm
              title={`Видалити товар: ${name}?`}
              description="Разом із товаром зникнуть усі його картинки й ролики в студії, навіть прийняті."
              action="Видалити"
              onConfirm={() => run(() => deleteProductAction(workspace, id))}
            >
              <Button tone="quiet" compact disabled={busy}>
                <Trash2 aria-hidden />
                Видалити товар
              </Button>
            </Confirm>
          </div>
        </div>
      </details>
    </div>
  );
}

function AddProduct({ workspace, onAdded }: { workspace: string; onAdded: (id: string) => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const take = (files: FileList | null | undefined) => {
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
    if (!photo) return setError('Додай фото товару.');
    form.set('photo', photo);
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/${workspace}/upload/product`, {
        method: 'POST',
        body: form,
      });
      const answer = await response.json().catch(() => null);
      if (!response.ok || !answer?.id) {
        return setError(answer?.error ?? 'Товар не збережено. Спробуй ще раз.');
      }
      change(false);
      router.refresh();
      onAdded(answer.id);
    } catch {
      setError('Немає звʼязку із застосунком.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Новий товар"
      open={open}
      onOpenChange={change}
      onPaste={(event) => take(event.clipboardData.files)}
      trigger={
        <button type="button" className={`${addTileClass} aspect-square`}>
          <Plus aria-hidden />
          <span className="sr-only">Додати товар</span>
        </button>
      }
    >
      <Form onData={save} className="grid gap-4">
        <PhotoPicker photo={photo} onFiles={take} />
        <label className="grid gap-1">
          <span className="text-sm font-medium">Назва</span>
          <Input name="name" required maxLength={80} autoComplete="off" placeholder="Термокружка" />
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            name="allowed"
            value="yes"
            required
            className="mt-0.75 accent-(--accent)"
          />
          <span>
            Фото моє або мені дозволили його використати, а товар цивільний і його можна рекламувати
          </span>
        </label>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <Button type="submit" tone="primary" disabled={busy} className="justify-self-start">
          {busy ? 'Зберігаю…' : 'Додати товар'}
        </Button>
      </Form>
    </Modal>
  );
}

function PhotoPicker({
  photo,
  onFiles,
}: {
  photo: File | null;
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
            <span className="mt-1 block text-muted">
              Найкраще товар цілий, спереду, на рівному тлі, від 1000 пікселів. Якщо тло вже
              прозоре, вирізати не доведеться.
            </span>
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
