'use client';

import { Unplug } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { unlinkAccountAction } from '@/app/actions';
import { plural } from '@/domain/time';
import { Confirm } from '@/ui/confirm';
import { Button } from '@/ui/controls';
import { useAction } from '@/ui/use-action';

export function Unlink({
  workspace,
  account,
  creatives,
}: {
  workspace: string;
  account: { id: string; name: string };
  creatives: number;
}) {
  const router = useRouter();
  const { run, busy } = useAction();
  return (
    <Confirm
      title={`Відʼєднати «${account.name}»?`}
      description={`З AdForge зникнуть цифри цього кабінету й ${creatives} ${plural(creatives, 'картка', 'картки', 'карток')} з розборами та нотатками. У Meta нічого не зміниться, кабінет можна підключити знову.`}
      action="Відʼєднати"
      onConfirm={() =>
        run(
          () => unlinkAccountAction(workspace, account.id),
          () => router.replace(`/${workspace}/creatives`),
        )
      }
    >
      <Button compact disabled={busy}>
        <Unplug aria-hidden />
        Відʼєднати кабінет
      </Button>
    </Confirm>
  );
}
