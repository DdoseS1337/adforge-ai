import { jobOf } from '@/server/claude';
import { resumeStudio } from '@/server/studio-run';
import { findWorkspace } from '@/server/workspaces';

/** Відкрита сторінка питає, чи змінилися дані, і стежить за роботою Claude. */
export async function GET(_: Request, context: RouteContext<'/api/[workspace]/pulse'>) {
  const workspace = await findWorkspace((await context.params).workspace);
  if (!workspace) return new Response('Такого простору немає', { status: 404 });
  // Якщо застосунок перезапустили посеред роботи, студія продовжить її звідси.
  await resumeStudio(workspace.id);
  return Response.json(
    { revision: workspace.revision, job: jobOf(workspace.id) },
    { headers: { 'cache-control': 'no-store' } },
  );
}
