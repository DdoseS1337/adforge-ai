'use client';

import {
  Archive,
  Check,
  CircleStop,
  Clapperboard,
  Download,
  LoaderCircle,
  Undo2,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { judgeShotAction, launchScriptAction, stopShotsAction } from '@/app/actions';
import { framesLabel } from '@/domain/script';
import { isOpen, type Prices, pathOf, type Quote, quoteAll, type ShotKind } from '@/domain/studio';
import { plural } from '@/domain/time';
import type { ScriptCard, ScriptFilm } from '@/server/scripts';
import { Button, buttonClass } from '@/ui/controls';
import { packUrl, picturesUrl, shotUrl } from '@/ui/urls';
import { useAction } from '@/ui/use-action';
import { useOrder } from '@/ui/use-order';
import { ClipStage } from '../stage';
import { Reject } from './reject';
import { drawingIn, lackingIn, stillIn } from './strip';

/** Готовий ролик зі звуком. Прийняти його можна, коли додивилися. */
export function FilmStage({
  workspace,
  scriptId,
  film,
}: {
  workspace: string;
  scriptId: string;
  film: ScriptFilm;
}) {
  const { run, busy } = useAction();
  const [watched, setWatched] = useState(false);
  const { id, verdict, sketches, stale } = film;
  const ready = sketches.length === 0 && !stale;
  return (
    <div>
      <ClipStage
        workspace={workspace}
        shot={{ id, format: '9x16' }}
        whole
        onWatched={() => setWatched(true)}
      />
      {!verdict && (
        <div className="mt-3 flex flex-wrap gap-2">
          {ready && (
            <Button
              tone="primary"
              disabled={busy || !watched}
              onClick={() => run(() => judgeShotAction(workspace, id, { verdict: 'accepted' }))}
            >
              <Check aria-hidden />
              Прийняти
            </Button>
          )}
          <Reject workspace={workspace} id={scriptId} />
          {ready && !watched && (
            <p className="basis-full text-sm text-muted">
              Додивись зі звуком до кінця, тоді приймеш.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** Чого ще бракує і скільки коштує це намалювати. Те, що вже малюється, оплачено раніше. */
function plan(script: ScriptCard, prices: Prices | null) {
  const drawing = drawingIn(script);
  const toFilm = lackingIn(script, 'phone');
  const toDraw = lackingIn(script, 'comfy').filter((index) => !drawing.includes(index));
  const kinds = prices
    ? [
        ...toDraw.flatMap(() => pathOf('scene', true)),
        ...stillIn(script).map((): ShotKind => 'clip'),
      ]
    : [];
  const price: Quote =
    prices && kinds.length > 0
      ? quoteAll(prices, kinds)
      : { text: 'Безкоштовно, на цьому компʼютері, до хвилини', fits: true };
  return { drawing, toFilm, toDraw, price, draws: kinds.length > 0 };
}

/** Запуск сценарію: від кнопки до готового ролика. */
export function Launch({
  workspace,
  script,
  prices,
  voiced,
}: {
  workspace: string;
  script: ScriptCard;
  prices: Prices | null;
  /** Чи підключено голос диктора. */
  voiced: boolean;
}) {
  const { order, busy } = useOrder();
  const { id, words, film, problems } = script;
  if (film && isOpen(film.status)) {
    return <Building workspace={workspace} scriptId={id} drawing={drawingIn(script).length} />;
  }

  const { drawing, toFilm, toDraw, price, draws } = plan(script, prices);
  const made = film?.status === 'done' ? film : null;
  /** Ролик зібрано ще без диктора, а тепер голос є. */
  const mute = Boolean(made && voiced && !made.voice && words.shots.some(({ voice }) => voice));
  /** Новий ролик відрізнятиметься від того, що вже є. */
  const worth = !made || made.stale || draws || mute || drawing.length > 0;
  return (
    <div className="mt-4 grid max-w-2xl gap-3">
      {film && !made && <p className="text-danger">{film.error ?? 'Ролик не зібрався.'}</p>}
      {made && <Result workspace={workspace} script={script} film={made} />}
      {worth && (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Button
              tone="primary"
              disabled={busy || problems.length > 0 || !price.fits}
              onClick={() => order((batch) => launchScriptAction(workspace, id, batch))}
            >
              <Clapperboard aria-hidden />
              {draws
                ? 'Намалювати кадри й зібрати ролик'
                : mute
                  ? 'Зібрати з голосом'
                  : 'Зібрати ролик'}
            </Button>
            <span className="text-sm text-muted">{price.text}</span>
          </div>
          {drawing.length > 0 && (
            <p className="text-sm text-muted">
              {framesLabel(drawing)} ще {drawing.length > 1 ? 'малюються' : 'малюється'}: ролик
              зачекає.
            </p>
          )}
          {toFilm.length > 0 && (
            <p className="text-sm text-muted">
              {framesLabel(toFilm)} ще не знято. Можна зібрати й зараз: там стоятимуть ескізи, і
              вийде чернетка.
            </p>
          )}
          {toDraw.length > 0 && !prices && (
            <p className="text-sm text-muted">
              {framesLabel(toDraw)} малює ComfyUI, а він не підключений: доки так, там стоятимуть
              ескізи.{' '}
              <Link href={picturesUrl(workspace)} className="text-accent hover:underline">
                Як підключити
              </Link>
            </p>
          )}
        </>
      )}
    </div>
  );
}

/** Прийнятий ролик, у якому все на місці: такий можна запускати. */
export const isReady = ({ status, verdict, sketches, stale }: ScriptFilm) =>
  status === 'done' && verdict === 'accepted' && sketches.length === 0 && !stale;

/** Що далі робити з роликом, який уже зібрано. */
function Result({
  workspace,
  script: { ideaNo, trial },
  film: { id, verdict, sketches, stale },
}: {
  workspace: string;
  script: ScriptCard;
  film: ScriptFilm;
}) {
  const { run, busy } = useAction();
  if (stale) return <p>Відтоді змінилися слова або кадри, а тут ще попередній ролик.</p>;
  if (sketches.length > 0) {
    return (
      <p>
        <span className="font-medium">Це чернетка.</span> {framesLabel(sketches)}{' '}
        {sketches.length > 1 ? 'стоять ескізами' : 'стоїть ескізом'}: додай для них відео нижче, і
        ролик можна буде зібрати начисто.
      </p>
    );
  }
  if (verdict !== 'accepted') return <p className="font-medium">Ролик готовий, глянь його.</p>;
  const launched = trial.airing !== null;
  return (
    <div>
      <p className="flex items-center gap-1.5 font-medium">
        <Check aria-hidden className="size-4 text-accent" />
        {launched ? 'Уже в кабінеті' : 'Готово до запуску'}
      </p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <a
          href={shotUrl(workspace, id, 'download')}
          download
          className={buttonClass({ tone: trial.terms && !launched ? 'primary' : 'plain' })}
        >
          <Download aria-hidden />
          Завантажити ролик
        </a>
        <a
          href={packUrl(workspace, ideaNo ?? 'none')}
          download
          title="Ролик, назва оголошення, тексти й мітки для посилань"
          className={buttonClass()}
        >
          <Archive aria-hidden />
          Архів для запуску
        </a>
        {!launched && (
          <Button
            tone="quiet"
            disabled={busy}
            onClick={() => run(() => judgeShotAction(workspace, id, { verdict: null }))}
          >
            <Undo2 aria-hidden />
            Передумати
          </Button>
        )}
      </div>
    </div>
  );
}

function Building({
  workspace,
  scriptId,
  drawing,
}: {
  workspace: string;
  scriptId: string;
  /** Скільки кадрів ще малює ComfyUI. */
  drawing: number;
}) {
  const { run, busy } = useAction();
  return (
    <div className="mt-4 flex max-w-2xl flex-wrap items-center gap-x-3 gap-y-2 rounded-md bg-raised py-2 pr-2 pl-3.5">
      <LoaderCircle aria-hidden className="size-4 shrink-0 animate-spin text-accent" />
      <p role="status" className="mr-auto min-w-52 flex-1">
        {drawing > 0
          ? `ComfyUI малює ${drawing} ${plural(drawing, 'кадр', 'кадри', 'кадрів')}, а потім застосунок збере ролик.`
          : 'Збираю ролик, це до хвилини.'}{' '}
        <span className="text-muted">Сторінку можна закрити.</span>
      </p>
      <Button
        compact
        disabled={busy}
        onClick={() => run(() => stopShotsAction(workspace, scriptId))}
      >
        <CircleStop aria-hidden />
        Зупинити
      </Button>
    </div>
  );
}
