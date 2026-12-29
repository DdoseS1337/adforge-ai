import { redirect } from 'next/navigation';
import { listWorkspaces } from '@/server/workspaces';

export default async function Home() {
  const [first] = await listWorkspaces();
  redirect(first ? `/${first.slug}` : '/new');
}
