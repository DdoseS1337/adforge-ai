import Link from 'next/link';
import { adCode } from '@/domain/codes';
import type { ScriptCard } from '@/server/scripts';
import { Thumb } from '@/ui/ad-bits';
import { boardUrl } from '@/ui/urls';

/** Реклама з дошки, прийоми якої взято в сценарій. */
export function Evidence({ workspace, script }: { workspace: string; script: ScriptCard }) {
  if (script.evidence.length === 0) return null;
  return (
    <div className="mt-4 border-t border-line pt-3">
      <h4 className="text-sm font-medium">Звідки прийоми</h4>
      <ul className="mt-2 grid gap-x-8 gap-y-3 @2xl:grid-cols-2 @4xl:grid-cols-3">
        {script.evidence.map(({ no, takes, title, cover }) => (
          <li key={no}>
            <Link
              href={boardUrl(workspace, { ad: no })}
              className="group flex items-start gap-2.5 rounded-[3px]"
            >
              {cover && <Thumb workspace={workspace} cover={cover} className="h-13 w-10" />}
              <span className="min-w-0 text-sm">
                <span className="flex items-baseline gap-1.5">
                  <span className="code shrink-0">{adCode(no)}</span>
                  <span className="truncate group-hover:underline">{title}</span>
                </span>
                <span className="block text-muted">{takes}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
