import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { SCRIPT_REASONS } from '@/domain/script';
import { readBudget } from '@/server/budget';
import { engineOf } from '@/server/comfy';
import { type ProductBrief, readBrief } from '@/server/scripts';
import { listProducts } from '@/server/studio';
import { speakerOf } from '@/server/voice';
import { buttonClass } from '@/ui/controls';
import { studioUrl } from '@/ui/urls';
import { currentWorkspace } from '../workspace';
import { StudioHeader } from './header';
import { Chosen } from './scripts/chosen';
import { ProductBar } from './scripts/product-bar';
import { filmState, Strip } from './scripts/strip';
import { Restore, Variant } from './scripts/variant';
import { WriteScripts } from './scripts/write-scripts';

export const metadata: Metadata = { title: 'Студія' };

const EMPTY: ProductBrief = { photos: [], scripts: [] };

/** Сценарії роликів: Claude пише кілька, людина обирає один і тут-таки збирає за ним ролик. */
export default async function StudioPage({
  params,
  searchParams,
}: PageProps<'/[workspace]/studio'>) {
  const workspace = await currentWorkspace((await params).workspace);
  const query = await searchParams;
  const [products, budget] = await Promise.all([
    listProducts(workspace.id),
    readBudget(workspace.id),
  ]);
  const engine = engineOf();
  const prices = engine && budget;
  const product = products.find(({ id }) => id === query.product) ?? products.at(-1) ?? null;
  const { photos, scripts } = product ? await readBrief(workspace.id, product.id) : EMPTY;

  const chosen = scripts.filter(({ verdict }) => verdict === 'chosen');
  const undecided = scripts.filter(({ verdict }) => !verdict);
  const rejected = scripts.filter(({ verdict }) => verdict === 'rejected');
  const opened = chosen.find(({ id }) => id === query.script) ?? chosen[0] ?? null;
  const others = chosen.filter((script) => script !== opened);
  /** Сторінка довга, тож адреса веде одразу до заголовка обраного сценарію. */
  const address = (script: string) =>
    `${studioUrl(workspace.slug, { product: product?.id, script })}#script-${script}`;

  return (
    <main className="@container min-w-0 flex-1 px-4 py-5 md:px-6">
      <StudioHeader
        workspace={workspace}
        tab="scripts"
        product={product?.id ?? null}
        engine={engine}
        budget={budget}
      >
        Claude пише кілька сценаріїв ролика для товару. Обираєш один, і застосунок збирає за ним
        відео.
      </StudioHeader>

      <ProductBar
        workspace={workspace.slug}
        products={products}
        selected={product}
        photos={photos}
        questions={[...new Set([...chosen, ...undecided].flatMap(({ words }) => words.questions))]}
        canCut={engine !== null}
      />

      {product && opened && (
        <Section title={others.length > 0 ? 'Обрані' : 'Обраний сценарій'}>
          <Chosen
            key={opened.id}
            workspace={workspace.slug}
            script={opened}
            rules={product.rules}
            prices={prices}
            voiced={speakerOf() !== null}
          />
          {others.map((script) => (
            <div
              key={script.id}
              className="mt-3 grid items-center gap-x-8 gap-y-3 rounded-lg border border-line bg-surface px-4 py-3 @4xl:grid-cols-[minmax(0,1fr)_26rem_auto]"
            >
              <div>
                <h3 className="font-semibold">{script.words.title}</h3>
                <p className="text-sm text-muted">{filmState(script)}</p>
              </div>
              <Strip workspace={workspace.slug} script={script} />
              <Link href={address(script.id)} className={buttonClass()}>
                Відкрити
              </Link>
            </div>
          ))}
        </Section>
      )}

      {product && (
        <Section
          title={scripts.length > 0 ? 'Варіанти' : 'Сценарії'}
          note={
            undecided.length > 0
              ? 'Кадри застосунку вже такі, якими будуть у ролику, решта поки ескізи. Першим стоїть той, з якого радить почати Claude.'
              : null
          }
          action={
            <WriteScripts
              workspace={workspace.slug}
              productId={product.id}
              first={scripts.length === 0}
              ready={Boolean(product.price && product.about)}
            />
          }
        >
          {undecided.map((script) => (
            <Variant
              key={script.id}
              workspace={workspace.slug}
              script={script}
              openHref={address(script.id)}
            />
          ))}
        </Section>
      )}

      {rejected.length > 0 && (
        <details className="mt-9">
          <summary className="max-w-max text-lg font-semibold tracking-tight">
            Відхилені{' '}
            <span className="text-sm font-normal text-muted tabular-nums">{rejected.length}</span>
          </summary>
          <p className="mt-0.5 text-sm text-muted">
            Claude бачить їх разом із причинами й не повторює.
          </p>
          <ul className="mt-3 divide-y divide-line rounded-lg border border-line bg-surface px-4">
            {rejected.map(({ id, words, reason }) => (
              <li key={id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2">
                <span className="mr-auto min-w-52 flex-1">
                  <span className="font-medium">{words.title}</span>{' '}
                  <span className="text-muted">{reason && SCRIPT_REASONS[reason]}</span>
                </span>
                <Restore workspace={workspace.slug} id={id} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </main>
  );
}

function Section({
  title,
  note,
  action,
  children,
}: {
  title: string;
  note?: string | null;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="mt-9">
      <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <div className="min-w-60 flex-1">
          <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
          {note && <p className="mt-0.5 max-w-2xl text-sm text-muted">{note}</p>}
        </div>
        {action}
      </div>
      <div className="mt-4 grid gap-3">{children}</div>
    </section>
  );
}
