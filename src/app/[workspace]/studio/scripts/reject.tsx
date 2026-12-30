'use client';

import { judgeScriptAction } from '@/app/actions';
import { SCRIPT_REASONS, type ScriptReason } from '@/domain/script';
import { Menu } from '@/ui/menu';
import { useAction } from '@/ui/use-action';

/** Відхиляє сценарій із причиною: її бачить Claude, коли пише наступні. */
export function Reject({ workspace, id }: { workspace: string; id: string }) {
  const { run, busy } = useAction();
  return (
    <Menu
      label="Відхилити"
      disabled={busy}
      items={(Object.entries(SCRIPT_REASONS) as [ScriptReason, string][]).map(([key, label]) => ({
        key,
        label,
        onSelect: () =>
          run(() => judgeScriptAction(workspace, id, { verdict: 'rejected', reason: key })),
      }))}
    />
  );
}
