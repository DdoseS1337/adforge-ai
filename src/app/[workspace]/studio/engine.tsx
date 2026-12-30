import { TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { type Engine, isAlive } from '@/server/comfy';
import { CopyButton } from '@/ui/copy-button';

/** Хто малює. Власний сервер питаємо, чи він увімкнений. */
export async function EngineNote({ engine }: { engine: Engine }) {
  if (!(await isAlive(engine))) {
    return (
      <p className="mt-1 flex max-w-2xl items-start gap-1.5">
        <TriangleAlert aria-hidden className="mt-0.75 size-4 shrink-0 text-danger" />
        <span>
          Сервер ComfyUI <span className="code">{engine.host}</span> не відповідає. Увімкни його, і
          можна буде малювати. Готові файли доступні й так.
        </span>
      </p>
    );
  }
  return (
    <p className="mt-1 max-w-2xl text-muted">
      {engine.place === 'cloud' ? (
        'Малює Comfy Cloud.'
      ) : (
        <>
          Малює твій сервер <span className="code text-ink">{engine.host}</span>.
        </>
      )}
    </p>
  );
}

/** За ціною години рахуємо, скільки коштує кожен файл і чи не вийшли витрати за ліміт. */
const CLOUD_SETTINGS = 'COMFY_API_KEY=\nCOMFY_USD_PER_HOUR=3,49';
/** Саме так, без --yes: скопійоване нічого не орендує, лише показує карту й ціну. */
const SERVER_COMMAND = 'npm run gpu -- up';

/** Студія працює на моделях ComfyUI. Де саме вони запущені, вирішує людина: це її гроші. */
export function ConnectEngine() {
  return (
    <section className="mt-5 max-w-4xl rounded-lg border border-dashed border-line-strong px-5 py-5">
      <h2 className="font-semibold">Щоб малювати, підключи ComfyUI</h2>
      <p className="mt-1 text-muted">
        Моделям потрібна потужна відеокарта. Є два шляхи, у коді вони відрізняються лише рядками у
        файлі <span className="code text-ink">.env</span>. Після зміни перезапусти застосунок. За
        ціною години студія рахує витрати й не малює понад ліміт: на початку це 10 $ на 30 днів.
      </p>
      <div className="mt-4 grid gap-x-8 gap-y-5 @2xl:grid-cols-2">
        <Way title="Сервер на годину" price="близько 2,4 $ за годину" settings={SERVER_COMMAND}>
          Команда покаже карту й ціну, а з <span className="code">--yes</span> орендує її на годину,
          за 6–8 хвилин поставить ComfyUI з моделями й надрукує рядки для{' '}
          <span className="code">.env</span>.
        </Way>
        <Way title="Comfy Cloud" price="20 $ на місяць" settings={CLOUD_SETTINGS}>
          Нічого ставити не треба, працює одразу. Потрібна підписка Standard: на безкоштовній
          запуски ззовні закриті.
        </Way>
      </div>
      <p className="mt-4 text-sm text-muted">
        Що треба для сервера, як узяти його надовше й видалити:{' '}
        <span className="code text-ink">docs/08-gpu-inference.md</span>, розділ «Власний ComfyUI для
        студії».
      </p>
    </section>
  );
}

function Way({
  title,
  price,
  settings,
  children,
}: {
  title: string;
  price: string;
  settings: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col">
      <h3 className="font-medium">
        {title}
        <span className="font-normal text-muted">, {price}</span>
      </h3>
      <p className="mt-0.5 mb-2.5 text-sm text-muted">{children}</p>
      <div className="mt-auto flex items-start gap-2 rounded-md border border-line bg-surface py-1.5 pr-1.5 pl-3">
        <pre className="min-w-0 flex-1 overflow-x-auto py-1 font-mono text-xs leading-relaxed [font-stretch:75%]">
          {settings}
        </pre>
        <CopyButton compact tone="quiet" text={settings}>
          Скопіювати
        </CopyButton>
      </div>
    </div>
  );
}
