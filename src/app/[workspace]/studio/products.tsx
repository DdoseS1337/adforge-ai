'use client';

import { Plus, Scissors, Sparkles, Trash2 } from 'lucide-react';
import { Fragment, type ReactNode, useId } from 'react';
import {
  cutProductAction,
  deleteProductAction,
  describeProductAction,
  updateProductAction,
} from '@/app/actions';
import { isOpen } from '@/domain/studio';
import type { ProductCard } from '@/server/studio';
import { Confirm } from '@/ui/confirm';
import { Button, Input } from '@/ui/controls';
import { EditableLine } from '@/ui/editable';
import { productUrl } from '@/ui/urls';
import { useAction } from '@/ui/use-action';
import { AddPhoto } from './add-photo';
import { addTileClass, Tile, TileName } from './tile';

const isCutting = ({ cutting }: ProductCard) => cutting !== null && isOpen(cutting.status);

/** Товари студії. Поруч із вибраним видно, як його назве модель. */
export function Products({
  workspace,
  products,
  selected,
  canCut,
  onSelect,
  children,
}: {
  workspace: string;
  products: ProductCard[];
  selected: ProductCard | null;
  /** Чи є чим вирізати тло. */
  canCut: boolean;
  onSelect: (id: string) => void;
  /** Що ще показати про вибраний товар. */
  children?: ReactNode;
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
        // Інший товар починає з чистих полів: у них лежить лише початкове значення.
        <Fragment key={selected.id}>
          {children}
          <Settings
            workspace={workspace}
            product={selected}
            canCut={canCut}
            describing={describing}
            onDescribe={() => describe(selected.id)}
          />
        </Fragment>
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
  return (
    <AddPhoto
      title="Новий товар"
      action="Додати товар"
      url={`/api/${workspace}/upload/product`}
      hint="Найкраще товар цілий, спереду, на рівному тлі, від 1000 пікселів. Якщо тло вже прозоре, вирізати не доведеться."
      onAdded={onAdded}
      trigger={
        <button type="button" className={`${addTileClass} aspect-square`}>
          <Plus aria-hidden />
          <span className="sr-only">Додати товар</span>
        </button>
      }
    >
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
    </AddPhoto>
  );
}
