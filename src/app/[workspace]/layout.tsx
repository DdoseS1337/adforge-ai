import type { Metadata } from 'next';
import { jobOf } from '@/server/claude';
import { loadCounts } from '@/server/overview';
import { listWorkspaces } from '@/server/workspaces';
import { PulseProvider } from '@/ui/pulse';
import { Rail } from '@/ui/rail';
import { currentWorkspace, workspaceBySlug } from './workspace';

export async function generateMetadata({ params }: LayoutProps<'/[workspace]'>): Promise<Metadata> {
  const workspace = await workspaceBySlug((await params).workspace);
  if (!workspace) return { title: 'Не знайдено' };
  // Шаблон діє лише на вкладені сторінки, а дошка лежить поруч, тож її назву пишемо повністю.
  const { name } = workspace;
  return { title: { absolute: `Дошка · ${name}`, template: `%s · ${name}` } };
}

export default async function WorkspaceLayout({ children, params }: LayoutProps<'/[workspace]'>) {
  const workspace = await currentWorkspace((await params).workspace);
  const [all, counts] = await Promise.all([listWorkspaces(), loadCounts(workspace.id)]);
  const option = ({ slug, name, isDemo }: typeof workspace) => ({ slug, name, isDemo });

  return (
    <PulseProvider
      workspace={workspace.slug}
      revision={workspace.revision}
      job={jobOf(workspace.id)}
    >
      <div className="flex min-h-dvh flex-col md:flex-row">
        <Rail workspace={option(workspace)} workspaces={all.map(option)} counts={counts} />
        <div className="flex min-w-0 flex-1 flex-col">{children}</div>
      </div>
    </PulseProvider>
  );
}
