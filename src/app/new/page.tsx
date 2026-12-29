import type { Metadata } from 'next';
import { Mark } from '@/ui/rail';
import { WorkspaceForm } from './workspace-form';

export const metadata: Metadata = { title: 'Новий простір' };

export default function NewWorkspace() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-12">
      <Mark />
      <h1 className="mt-5 text-xl font-semibold tracking-tight">
        Для якого бізнесу збираємо рекламу?
      </h1>
      <p className="mt-1.5 text-muted">
        Простір тримає окремо конкурентів, рекламу й ідеї одного бізнесу. Їх може бути кілька.
      </p>
      <WorkspaceForm />
    </main>
  );
}
