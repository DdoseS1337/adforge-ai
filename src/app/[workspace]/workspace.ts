import { notFound } from 'next/navigation';
import { cache } from 'react';
import { findWorkspace } from '@/server/workspaces';

/** Простір з адреси сторінки. За один показ сторінки читаємо його з бази раз. */
export const workspaceBySlug = cache(findWorkspace);

export async function currentWorkspace(slug: string) {
  const workspace = await workspaceBySlug(slug);
  if (!workspace) notFound();
  return workspace;
}
