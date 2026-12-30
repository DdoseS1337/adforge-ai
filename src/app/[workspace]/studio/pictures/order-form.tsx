'use client';

import { X } from 'lucide-react';
import Link from 'next/link';
import { type ReactNode, useState } from 'react';
import { orderScenesAction } from '@/app/actions';
import { ideaCode } from '@/domain/codes';
import { FIRST_FORMATS, type FirstFormat, FORMATS, type Prices, quote } from '@/domain/studio';
import type { ProductCard } from '@/server/studio';
import { Button, buttonClass, Chip } from '@/ui/controls';
import { picturesUrl } from '@/ui/urls';
import { useOrder } from '@/ui/use-order';
import { Products } from '../products';
import { type SceneChoice, Scenes } from './scenes';

const COUNTS = [1, 2, 4];

/** Замовлення: який товар, у якій сцені, у яких форматах і скільки варіантів. */
export function OrderForm({
  workspace,
  products,
  startProduct,
  scenes,
  idea,
  prices,
}: {
  workspace: string;
  products: ProductCard[];
  /** Товар, з яким сюди прийшли. */
  startProduct: string | null;
  scenes: [SceneChoice, ...SceneChoice[]];
  idea: { no: number; title: string; scene: string } | null;
  /** null: малювати ще нема чим. */
  prices: Prices | null;
}) {
  const [productId, setProductId] = useState(startProduct);
  const [sceneKey, setSceneKey] = useState(scenes[0].key);
  const [formats, setFormats] = useState<FirstFormat[]>(['4x5']);
  const [count, setCount] = useState(2);
  const { order, busy } = useOrder();

  const product = products.find(({ id }) => id === productId) ?? products.at(-1) ?? null;
  const scene = scenes.find(({ key }) => key === sceneKey) ?? scenes[0];
  const files = formats.length * count;
  const price = prices && quote(prices, 'scene', files);
  const obstacle = !product
    ? 'Почни з товару.'
    : !product.cutoutSha256
      ? 'Спершу треба вирізати тло товару.'
      : !product.phrase
        ? 'Впиши, як назвати товар моделі.'
        : files === 0
          ? 'Обери хоча б один формат.'
          : !price
            ? 'Малювати ще нема чим: підключи ComfyUI.'
            : null;

  return (
    <div className="@container mt-5 rounded-lg border border-line bg-surface">
      {idea && (
        <div className="flex items-start gap-2 border-b border-line px-4 py-2.5 text-sm">
          <p className="min-w-0 flex-1">
            <span className="code mr-1.5">{ideaCode(idea.no)}</span>
            <span className="font-medium">{idea.title}</span>
            {idea.scene && <span className="block text-muted">{idea.scene}</span>}
          </p>
          <Link
            href={picturesUrl(workspace, { product: product?.id })}
            replace
            scroll={false}
            title="Малювати без ідеї"
            className={buttonClass({ tone: 'quiet', compact: true })}
          >
            <X aria-hidden />
            <span className="sr-only">Малювати без ідеї</span>
          </Link>
        </div>
      )}
      <div className="grid gap-x-8 gap-y-5 px-4 py-4 @5xl:grid-cols-[minmax(0,1fr)_37rem]">
        <Products
          workspace={workspace}
          products={products}
          selected={product}
          canCut={prices !== null}
          onSelect={setProductId}
        />
        <Scenes
          workspace={workspace}
          scenes={scenes}
          selected={scene}
          wish={idea?.scene ?? ''}
          onSelect={setSceneKey}
        />
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line px-4 py-3 text-sm">
        <Choice legend="Формат">
          {FIRST_FORMATS.map((format) => {
            const { label, width, height } = FORMATS[format];
            return (
              <Chip
                key={format}
                type="checkbox"
                checked={formats.includes(format)}
                onChange={(event) =>
                  setFormats(
                    FIRST_FORMATS.filter((item) =>
                      item === format ? event.target.checked : formats.includes(item),
                    ),
                  )
                }
              >
                <span
                  aria-hidden
                  className="h-3.5 rounded-[1px] border border-current"
                  style={{ aspectRatio: width / height }}
                />
                {label}
              </Chip>
            );
          })}
        </Choice>
        <Choice legend="Варіантів">
          {COUNTS.map((value) => (
            <Chip
              key={value}
              type="radio"
              name="count"
              checked={count === value}
              onChange={() => setCount(value)}
            >
              {value}
            </Chip>
          ))}
        </Choice>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
          <span className="text-muted">{obstacle ?? price?.text}</span>
          <Button
            tone="primary"
            disabled={busy || obstacle !== null || !price?.fits}
            onClick={() =>
              order((batch) =>
                orderScenesAction(workspace, {
                  batch,
                  productId: product?.id ?? '',
                  scene: scene.key,
                  formats,
                  count,
                  ideaNo: idea?.no ?? null,
                }),
              )
            }
          >
            Намалювати{files > 0 && ` ${files}`}
          </Button>
        </div>
      </div>
    </div>
  );
}

function Choice({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="flex items-center gap-1.5">
      <legend className="float-left mr-1 text-muted">{legend}</legend>
      {children}
    </fieldset>
  );
}
