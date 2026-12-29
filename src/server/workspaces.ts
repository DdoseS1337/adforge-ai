import { asc, eq } from 'drizzle-orm';
import { slugify } from '@/domain/slug';
import { db } from './db';
import { type Workspace, workspaces } from './schema';

export function listWorkspaces(): Promise<Workspace[]> {
  return db.select().from(workspaces).orderBy(asc(workspaces.isDemo), asc(workspaces.createdAt));
}

export async function findWorkspace(slug: string): Promise<Workspace | null> {
  const [found] = await db.select().from(workspaces).where(eq(workspaces.slug, slug)).limit(1);
  return found ?? null;
}

/** Ці адреси зайняті сторінками самого застосунку. */
const RESERVED = new Set(['api', 'mcp', 'new']);

export async function createWorkspace(input: {
  name: string;
  country?: string;
  isDemo?: boolean;
}): Promise<Workspace> {
  const base = slugify(input.name);
  for (let attempt = 1; attempt <= 50; attempt++) {
    const slug = attempt === 1 ? base : `${base}-${attempt}`;
    if (RESERVED.has(slug)) continue;
    const [created] = await db
      .insert(workspaces)
      .values({ ...input, slug })
      .onConflictDoNothing({ target: workspaces.slug })
      .returning();
    if (created) return created;
  }
  throw new Error('Не вдалося підібрати адресу для простору');
}
