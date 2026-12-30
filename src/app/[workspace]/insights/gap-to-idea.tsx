'use client';

import { Lightbulb } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { createIdeaAction } from '@/app/actions';
import { Button } from '@/ui/controls';
import { ideaUrl } from '@/ui/urls';
import { useAction } from '@/ui/use-action';

export function GapToIdea({
  workspace,
  title,
  why,
  adNos,
}: {
  workspace: string;
  title: string;
  why: string;
  adNos: number[];
}) {
  const router = useRouter();
  const { run, busy } = useAction();
  return (
    <Button
      compact
      disabled={busy}
      onClick={() =>
        run(
          () => createIdeaAction(workspace, { title, why }, adNos),
          (no) => router.push(ideaUrl(workspace, no)),
        )
      }
    >
      <Lightbulb aria-hidden />В ідею
    </Button>
  );
}
