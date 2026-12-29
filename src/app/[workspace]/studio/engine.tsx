import { TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { costLabel } from '@/domain/studio';
import { type Engine, isAlive } from '@/server/comfy';
import { CopyButton } from '@/ui/copy-button';

/** Хто малює і скільки вже витрачено. Власний сервер питаємо, чи він увімкнений. */
export async function EngineNote({ engine, spent }: { engine: Engine; spent: number }) {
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
      {spent > 0 && ` За 30 днів витрачено ${costLabel(spent)}.`}
    </p>
  );
}

/** Ціна години потрібна, щоб біля кожного файла стояло, скільки він коштував. */
const CLOUD_SETTINGS = 'COMFY_API_KEY=\nCOMFY_USD_PER_HOUR=3,49';
/** Порт сервера приходить на цей компʼютер через SSH, тому адреса місцева й ключа не треба. */
const SERVER_SETTINGS = 'COMFY_BASE_URL=http://127.0.0.1:8189\nCOMFY_USD_PER_HOUR=1,08';

/** Студія працює на моделях ComfyUI. Де саме вони запущені, вирішує людина: це її гроші. */
export function ConnectEngine() {
  return (
    <section className="mt-5 max-w-4xl rounded-lg border border-dashed border-line-strong px-5 py-5">
      <h2 className="font-semibold">Щоб малювати, підключи ComfyUI</h2>
      <p className="mt-1 text-muted">
        Моделям потрібна потужна відеокарта. Є два шляхи, у коді вони відрізняються лише рядками у
        файлі <span className="code text-ink">.env</span>. Після зміни перезапусти застосунок.
      </p>
      <div className="mt-4 grid gap-x-8 gap-y-5 @2xl:grid-cols-2">
        <Way title="Сервер на годину" price="близько 1 $ за годину" settings={SERVER_SETTINGS}>
          Орендуєш відеокарту, малюєш партію й вимикаєш. Платиш лише за час, але сервер треба
          підготувати: моделі займають 69 ГБ.
        </Way>
        <Way title="Comfy Cloud" price="20 $ на місяць" settings={CLOUD_SETTINGS}>
          Нічого ставити не треба, працює одразу. Потрібна підписка Standard: на безкоштовній
          запуски ззовні закриті.
        </Way>
      </div>
      <p className="mt-4 text-sm text-muted">
        Як підготувати сервер, крок за кроком:{' '}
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
