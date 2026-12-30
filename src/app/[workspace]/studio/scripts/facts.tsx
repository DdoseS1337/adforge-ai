'use client';

import { Plus, X } from 'lucide-react';
import { useId, useState } from 'react';
import { deleteProductPhotoAction, updateProductAction } from '@/app/actions';
import { RULES, type RulesKey } from '@/domain/rules';
import { MAX_PHOTOS } from '@/domain/script';
import { plural } from '@/domain/time';
import type { ProductBrief } from '@/server/scripts';
import type { ProductCard } from '@/server/studio';
import { Confirm } from '@/ui/confirm';
import { Input, Select } from '@/ui/controls';
import { EditableLine, EditableText } from '@/ui/editable';
import { productUrl } from '@/ui/urls';
import { useAction } from '@/ui/use-action';
import { AddPhoto } from '../add-photo';
import { addTileClass, TileName } from '../tile';

/** Усе, з чого Claude пише сценарії. Чого тут немає, того він не вигадує, а питає. */
export function Facts({
  workspace,
  product,
  photos,
  questions,
}: {
  workspace: string;
  product: ProductCard;
  photos: ProductBrief['photos'];
  questions: string[];
}) {
  const { run } = useAction();
  const { id, price, link, about, rules } = product;
  const ready = Boolean(price && about);
  // Лише початковий стан: інакше форма згорнулася б посеред набору, щойно опис збережеться.
  const [open] = useState(!ready);
  const rulesId = useId();
  const update = (changes: Parameters<typeof updateProductAction>[2]) =>
    run(() => updateProductAction(workspace, id, changes));

  return (
    <details open={open} className="mt-3 text-sm">
      <summary className="max-w-max text-muted hover:text-ink">
        Що Claude знає про товар:{' '}
        <span className="text-ink">
          {[
            price || 'ціни немає',
            about ? 'опис є' : 'опису немає',
            `${photos.length + 1} фото`,
            questions.length > 0 &&
              `${questions.length} ${plural(questions.length, 'питання', 'питання', 'питань')} до тебе`,
          ]
            .filter(Boolean)
            .join(', ')}
        </span>
      </summary>
      <div className="mt-2.5 grid gap-x-8 gap-y-4 rounded-md bg-raised px-3.5 py-3.5 @4xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid content-start gap-4">
          <label className="grid gap-1">
            <span className="font-medium">Опис товару</span>
            <EditableText
              value={about}
              onSave={(value) => update({ about: value })}
              maxLength={6000}
              placeholder="Що входить у набір, розміри, матеріал, що товар уміє. Найпростіше скопіювати зі сторінки в магазині."
              className="max-h-88 min-h-32!"
            />
            <span className="text-muted">
              Слова для реклами Claude бере лише звідси, а застосунок перевіряє кожне число.
            </span>
          </label>
          {questions.length > 0 && (
            <div>
              <p className="font-medium">Чого Claude тут не знайшов</p>
              <ul className="mt-1 list-disc pl-5 text-muted">
                {questions.map((question) => (
                  <li key={question}>{question}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <div className="grid content-start gap-4">
          <div className="grid gap-x-4 gap-y-4 @2xl:grid-cols-[10rem_minmax(0,1fr)] @4xl:grid-cols-1">
            <label className="grid gap-1">
              <span className="font-medium">Ціна</span>
              <EditableLine
                value={price}
                onSave={(value) => update({ price: value })}
                maxLength={40}
                placeholder="1 290 грн"
                autoComplete="off"
              />
            </label>
            <label className="grid content-start gap-1">
              <span className="font-medium">Сторінка в магазині</span>
              <EditableLine
                value={link}
                onSave={(value) => update({ link: value })}
                maxLength={500}
                placeholder="https://"
                inputMode="url"
                autoComplete="off"
              />
            </label>
          </div>
          <div className="grid gap-1">
            <label htmlFor={rulesId} className="font-medium">
              Категорія
            </label>
            <Select
              id={rulesId}
              value={rules}
              onChange={(event) => update({ rules: event.target.value as RulesKey })}
            >
              {Object.entries(RULES).map(([key, { label }]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </Select>
            <p className="text-muted">{RULES[rules].about}</p>
          </div>
          <div>
            <p className="font-medium">Ще фото: що всередині, деталі, інший бік</p>
            <ul className="mt-2 flex flex-wrap gap-x-2.5 gap-y-3">
              {photos.map((photo) => (
                <Photo key={photo.id} workspace={workspace} photo={photo} />
              ))}
              {photos.length < MAX_PHOTOS && (
                <li className="w-16">
                  <AddPhoto
                    title="Ще одне фото"
                    action="Додати фото"
                    url={`/api/${workspace}/upload/product-photo`}
                    hint="Одна річ на рівному або прозорому тлі, від 300 пікселів. У ролику вона рухатиметься окремо."
                    trigger={
                      <button type="button" className={`${addTileClass} aspect-square`}>
                        <Plus aria-hidden />
                        <span className="sr-only">Додати ще фото</span>
                      </button>
                    }
                  >
                    <input type="hidden" name="product" value={id} />
                    <label className="grid gap-1">
                      <span className="text-sm font-medium">Що на фото</span>
                      <Input
                        name="label"
                        required
                        minLength={2}
                        maxLength={40}
                        autoComplete="off"
                        placeholder="Кришка"
                      />
                    </label>
                  </AddPhoto>
                  <TileName>Додати</TileName>
                </li>
              )}
            </ul>
          </div>
        </div>
      </div>
    </details>
  );
}

function Photo({
  workspace,
  photo: { id, label, sha256 },
}: {
  workspace: string;
  photo: ProductBrief['photos'][number];
}) {
  const { run, busy } = useAction();
  return (
    <li className="group relative w-16">
      <span className="checker block aspect-square overflow-hidden rounded-md ring-1 ring-line">
        <img
          src={productUrl(workspace, sha256)}
          alt=""
          loading="lazy"
          className="size-full object-contain p-1"
        />
      </span>
      <TileName>{label}</TileName>
      <Confirm
        title={`Прибрати фото «${label}»?`}
        description="Нові сценарії вже не зможуть його показати."
        action="Прибрати"
        onConfirm={() => run(() => deleteProductPhotoAction(workspace, id))}
      >
        <button
          type="button"
          disabled={busy}
          title="Прибрати фото"
          className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-ink text-canvas opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
        >
          <X aria-hidden className="size-3" />
          <span className="sr-only">Прибрати фото «{label}»</span>
        </button>
      </Confirm>
    </li>
  );
}
