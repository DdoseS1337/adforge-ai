'use client';

import { useRouter } from 'next/navigation';
import type { ProductBrief } from '@/server/scripts';
import type { ProductCard } from '@/server/studio';
import { studioUrl } from '@/ui/urls';
import { Products } from '../products';
import { Facts } from './facts';

/** Для якого товару пишемо й що Claude про нього знає. */
export function ProductBar({
  workspace,
  products,
  selected,
  photos,
  questions,
  canCut,
}: {
  workspace: string;
  products: ProductCard[];
  selected: ProductCard | null;
  photos: ProductBrief['photos'];
  /** Чого Claude не знайшов в описі. */
  questions: string[];
  canCut: boolean;
}) {
  const router = useRouter();
  return (
    <div className="@container mt-5 rounded-lg border border-line bg-surface px-4 py-4">
      <Products
        workspace={workspace}
        products={products}
        selected={selected}
        canCut={canCut}
        onSelect={(product) => router.replace(studioUrl(workspace, { product }), { scroll: false })}
      >
        {selected && (
          <Facts workspace={workspace} product={selected} photos={photos} questions={questions} />
        )}
      </Products>
    </div>
  );
}
