import type { Metadata } from 'next';
import { type ReactNode, Suspense } from 'react';
import type { IdeaInput } from '@/domain/analysis';
import { ideaCode } from '@/domain/codes';
import { SCENES } from '@/domain/scenes';
import { type AdText, durationLabel, isOpen } from '@/domain/studio';
import { plural } from '@/domain/time';
import { listBrands } from '@/server/brands';
import { readBudget } from '@/server/budget';
import { engineOf } from '@/server/comfy';
import { listIdeas } from '@/server/ideas';
import { listProducts, listScenes, listShots, type ShotCard } from '@/server/studio';
import { packUrl, shotUrl, studioUrl } from '@/ui/urls';
import { currentWorkspace } from '../workspace';
import { BudgetLine } from './budget-line';
import { ConnectEngine, EngineNote } from './engine';
import { OrderForm } from './order-form';
import { type Pack, PackButton } from './pack';
import { Broken, Progress } from './queue';
import { SCENE_PICTURES } from './scene-pictures';
import type { SceneChoice } from './scenes';
import { ShotGrid, shotName } from './shot-grid';
import { ShotPanel } from './shot-panel';

export const metadata: Metadata = { title: 'Студія' };

type Section = { title: string; note: string; shots: ShotCard[] };

export default async function StudioPage({
  params,
  searchParams,
}: PageProps<'/[workspace]/studio'>) {
  const workspace = await currentWorkspace((await params).workspace);
  const query = await searchParams;
  const [products, ownScenes, shots, budget, ideas, brands] = await Promise.all([
    listProducts(workspace.id),
    listScenes(workspace.id),
    listShots(workspace.id),
    readBudget(workspace.id),
    listIdeas(workspace.id),
    listBrands(workspace.id),
  ]);
  const engine = engineOf();
  const { seconds } = budget;
  const idea = ideas.find(({ no }) => no === Number(query.idea)) ?? null;

  const drawing = shots.filter(({ status }) => isOpen(status));
  const broken = Map.groupBy(
    shots.filter(({ status }) => status === 'failed' || status === 'unknown'),
    ({ error }) => error ?? '',
  );
  const done = shots.filter(({ status }) => status === 'done');
  const undecided = done.filter(({ verdict }) => !verdict);
  const accepted = done.filter(({ verdict }) => verdict === 'accepted');
  const rejected = done.filter(({ verdict }) => verdict === 'rejected');
  const packs = packsOf(workspace.slug, accepted);
  const sections: Section[] = [
    {
      title: 'На схвалення',
      note: 'Далі йде лише те, що приймеш.',
      shots: [...drawing, ...undecided],
    },
    {
      title: 'З текстом',
      note: 'Готова реклама. В архіві будуть усі прийняті файли, назви оголошень, тексти й мітки для посилань.',
      shots: accepted.filter(({ kind }) => kind === 'ad'),
    },
    {
      title: 'Прийняті',
      note: 'На них можна накласти текст, домалювати 9:16 або оживити.',
      shots: accepted.filter(({ kind }) => kind !== 'ad'),
    },
  ];

  /** Архів беруть біля готової реклами, а доки її немає, біля чистих кадрів. */
  const ready = sections.slice(1).find((section) => section.shots.length > 0);

  const ideaNo = idea?.no ?? null;
  const address = (shot: string | null) => studioUrl(workspace.slug, { idea: ideaNo, shot });
  const order = [...sections.flatMap((section) => section.shots), ...rejected].filter(
    ({ status }) => status === 'done',
  );
  const place = order.findIndex(({ id }) => id === query.shot);
  const selected = order[place] ?? null;
  const step = (offset: number) => {
    const next = selected && order[place + offset];
    return next ? address(next.id) : null;
  };
  const turn = undecided.findIndex(({ id }) => id === selected?.id);
  const next = [...undecided.slice(turn + 1), ...undecided.slice(0, Math.max(turn, 0))][0];
  const relative = (shot: ShotCard) => ({ ...shot, name: shotName(shot) });
  const source = shots.find(({ id }) => id === selected?.parentId);

  const scenes: [SceneChoice, ...SceneChoice[]] = [
    { key: 'forest', ...SCENES.forest, picture: SCENE_PICTURES.forest.src, own: false },
    ...(['lake', 'camp', 'kitchen', 'street'] as const).map((key) => ({
      key,
      ...SCENES[key],
      picture: SCENE_PICTURES[key].src,
      own: false,
    })),
    ...ownScenes.map(({ id, scene }) => {
      // Прикладом до власної сцени стає останній файл, який у ній намальовано.
      const example = done.find(
        ({ kind, recipe }) => kind === 'scene' && recipe.scene?.place === scene.place,
      );
      const picture = example ? shotUrl(workspace.slug, example.id) : null;
      return { key: id, title: scene.title, place: scene.place, picture, own: true };
    }),
  ];

  const cuts = products.filter(({ cutting }) => cutting && isOpen(cutting.status)).length;
  const left = drawing.reduce((sum, { kind }) => sum + seconds[kind], cuts * seconds.cutout);

  return (
    <div className="flex flex-1 items-start">
      <main className="@container min-w-0 flex-1 px-4 py-5 md:px-6">
        <h1 className="text-xl font-semibold tracking-tight">Студія</h1>
        {workspace.isDemo ? (
          <p className="mt-1 max-w-2xl text-muted">
            Товари тут вигадані, а картинки намальовані по-справжньому: так виглядатиме студія з
            твоїми.
          </p>
        ) : engine ? (
          <Suspense fallback={<p className="mt-1 text-muted">Питаю ComfyUI…</p>}>
            <EngineNote engine={engine} />
          </Suspense>
        ) : (
          <p className="mt-1 max-w-2xl text-muted">
            Робить рекламні картинки й ролики з фото твого товару: ставить його в сцену, домальовує
            до 9:16, оживляє й накладає текст.
          </p>
        )}
        {engine && (
          <BudgetLine workspace={workspace.slug} budget={budget} rented={engine.place === 'own'} />
        )}
        {!engine && !workspace.isDemo && <ConnectEngine />}

        <OrderForm
          key={ideaNo}
          workspace={workspace.slug}
          products={products}
          scenes={scenes}
          idea={idea && { no: idea.no, title: idea.title, scene: idea.scene }}
          prices={engine && budget}
        />

        {drawing.length + cuts > 0 && (
          <Progress
            workspace={workspace.slug}
            count={drawing.length}
            estimate={durationLabel(left)}
          />
        )}
        {[...broken].map(([error, list]) => (
          <Broken
            key={error}
            workspace={workspace.slug}
            error={error}
            ids={list.map(({ id }) => id)}
            canRetry={engine !== null}
          />
        ))}

        {sections.map(
          (section) =>
            section.shots.length > 0 && (
              <section key={section.title} className="mt-9">
                <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
                  <div className="min-w-60 flex-1">
                    <Heading title={section.title} count={section.shots.length} />
                    <p className="mt-0.5 max-w-2xl text-sm text-muted">{section.note}</p>
                  </div>
                  {section === ready && <PackButton packs={packs} />}
                </div>
                <div className="mt-4">
                  <ShotGrid
                    workspace={workspace.slug}
                    shots={section.shots}
                    selected={selected?.id ?? null}
                    hrefFor={address}
                  />
                </div>
              </section>
            ),
        )}
        {rejected.length > 0 && (
          <details className="mt-9" open={rejected.some((shot) => shot === selected)}>
            <summary>
              <Heading title="Відхилені" count={rejected.length} inline />
            </summary>
            <div className="mt-4">
              <ShotGrid
                workspace={workspace.slug}
                shots={rejected}
                selected={selected?.id ?? null}
                hrefFor={address}
              />
            </div>
          </details>
        )}
        {shots.length === 0 && (
          <p className="mt-6 max-w-2xl rounded-lg border border-dashed border-line-strong px-5 py-8 text-muted">
            Обери товар, сцену й формат: готові файли зʼявляться тут. Кожен спершу чекає на твоє
            «Прийняти», і тільки з прийнятих робляться 9:16, ролики та реклама з текстом.
          </p>
        )}
      </main>
      {selected && (
        <ShotPanel
          key={selected.id}
          workspace={workspace.slug}
          ideaNo={ideaNo}
          shot={selected}
          source={source ? relative(source) : null}
          made={done.filter(({ parentId }) => parentId === selected.id).map(relative)}
          links={{ close: address(null), previous: step(-1), next: step(1) }}
          nextUndecided={next ? address(next.id) : null}
          prices={engine && budget}
          startText={startText(selected, {
            shots: done,
            idea: ideas.find(({ no }) => no === selected.idea?.no) ?? null,
            brand: brands.find(({ kind }) => kind === 'own')?.name ?? '',
          })}
        />
      )}
    </div>
  );
}

function Heading({ title, count, inline }: { title: string; count: number; inline?: boolean }) {
  const text: ReactNode = (
    <>
      {title}{' '}
      <span className="text-sm font-normal text-muted">
        {count} {plural(count, 'файл', 'файли', 'файлів')}
      </span>
    </>
  );
  const look = 'text-lg font-semibold tracking-tight';
  return inline ? <span className={look}>{text}</span> : <h2 className={look}>{text}</h2>;
}

/** Запускають зазвичай одну ідею, тож архів у кожної свій. Найновіша стоїть першою. */
function packsOf(workspace: string, accepted: ShotCard[]): Pack[] {
  const packs = [...Map.groupBy(accepted, ({ idea }) => idea?.no ?? 0)]
    .sort(([a], [b]) => b - a)
    .map(([no, files]) => ({
      href: packUrl(workspace, no || 'none'),
      code: no ? ideaCode(no) : null,
      title: files[0]?.idea?.title ?? 'Без ідеї',
      files: files.length,
    }));
  if (packs.length < 2) return packs;
  const all = { href: packUrl(workspace, 'all'), code: null, title: 'Усе разом' };
  return [...packs, { ...all, files: accepted.length }];
}

const fits = (text: string, max: number) => (text.length <= max ? text : '');

/** З чого почати текст: свій попередній, а для нового товару слова з ідеї. */
function startText(
  shot: ShotCard,
  from: { shots: ShotCard[]; idea: IdeaInput | null; brand: string },
): AdText {
  if (shot.recipe.text) return shot.recipe.text;
  const same = from.shots.filter(
    ({ kind, product }) => kind === 'ad' && product.id === shot.product.id,
  );
  const last = same.find(({ idea }) => idea?.no === shot.idea?.no) ?? (from.idea ? null : same[0]);
  if (last?.recipe.text) return last.recipe.text;
  return {
    look: same[0]?.recipe.text?.look ?? 'calm',
    brand: fits(same[0]?.recipe.text?.brand ?? from.brand, 40),
    headline: fits(from.idea?.hookText ?? '', 90),
    price: fits(from.idea?.offer ?? '', 24),
    button: fits(from.idea?.cta ?? '', 24),
  };
}
