import clsx from 'clsx';
import type { Metadata } from 'next';
import Link from 'next/link';
import { IDEA_STATUSES, type IdeaStatus } from '@/domain/analysis';
import { ideaBrief } from '@/domain/brief';
import { ideaCode } from '@/domain/codes';
import { listAds } from '@/server/ads';
import { type IdeaRow, listIdeas } from '@/server/ideas';
import { Thumb } from '@/ui/ad-bits';
import { currentWorkspace } from '../workspace';
import { IdeaPanel } from './idea-panel';
import { IdeasHeader } from './ideas-header';

export const metadata: Metadata = { title: 'Ідеї' };

const GROUPS: Record<IdeaStatus, string> = { ...IDEA_STATUSES, new: 'Нові' };

export default async function Ideas({ params, searchParams }: PageProps<'/[workspace]/ideas'>) {
  const workspace = await currentWorkspace((await params).workspace);
  const [ideas, ads] = await Promise.all([listIdeas(workspace.id), listAds(workspace.id)]);
  const selected = Number((await searchParams).idea) || null;
  const idea = ideas.find((item) => item.no === selected);
  const analyzed = ads.filter((ad) => ad.analyzed).length;
  const byStatus = Map.groupBy(ideas, (item) => item.status);

  return (
    <div className="flex flex-1 items-start">
      <main className="min-w-0 flex-1 px-4 py-5 md:px-6">
        <IdeasHeader workspace={workspace.slug} canSuggest={analyzed > 0} />
        {ideas.length === 0 ? (
          <p className="mt-6 max-w-2xl rounded-lg border border-dashed border-line-strong px-5 py-8 text-muted">
            Ідея це коротке завдання для дизайнера: що в кадрі, який текст і на яку рекламу вона
            спирається. Почни з кнопки «В ідею» на дошці або у висновках.
          </p>
        ) : (
          <div className="mt-6 grid max-w-4xl grid-cols-1 gap-8">
            {(Object.keys(GROUPS) as IdeaStatus[]).map((status) => {
              const group = byStatus.get(status);
              if (!group) return null;
              return (
                <section key={status}>
                  <h2 className="mb-2 text-sm font-semibold">
                    {GROUPS[status]}
                    <span className="ml-1.5 font-normal text-muted">{group.length}</span>
                  </h2>
                  <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
                    {group.map((item) => (
                      <IdeaLine
                        key={item.id}
                        workspace={workspace.slug}
                        idea={item}
                        current={item.no === selected}
                      />
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
      </main>
      {idea && (
        <IdeaPanel key={idea.no} workspace={workspace.slug} idea={idea} brief={ideaBrief(idea)} />
      )}
    </div>
  );
}

function IdeaLine({
  workspace,
  idea,
  current,
}: {
  workspace: string;
  idea: IdeaRow;
  current: boolean;
}) {
  return (
    <li>
      <Link
        href={`/${workspace}/ideas?idea=${idea.no}`}
        scroll={false}
        aria-current={current ? 'true' : undefined}
        className={clsx(
          'flex items-center gap-4 px-4 py-3 transition-colors',
          current ? 'bg-accent-soft' : 'hover:bg-raised',
        )}
      >
        <span className="code w-14 shrink-0 text-muted">{ideaCode(idea.no)}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{idea.title}</span>
          <span className="block truncate text-sm text-muted">
            {idea.hookText || idea.why || 'Опиши, що в кадрі'}
          </span>
        </span>
        <span className="hidden shrink-0 gap-1 sm:flex">
          {idea.sources.slice(0, 3).map((source) => (
            <Thumb
              key={source.id}
              workspace={workspace}
              cover={source.cover}
              className="h-11 w-9"
            />
          ))}
        </span>
      </Link>
    </li>
  );
}
