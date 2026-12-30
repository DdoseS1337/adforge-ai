'use client';

import { Play, RotateCw, Trash2, Upload } from 'lucide-react';
import { deleteShotAction, redrawFrameAction } from '@/app/actions';
import { type ScriptShot, secondsLabel } from '@/domain/script';
import { type Prices, pathOf, quoteAll } from '@/domain/studio';
import type { ScriptCard, ScriptFrame } from '@/server/scripts';
import { Button, buttonClass } from '@/ui/controls';
import { CopyButton } from '@/ui/copy-button';
import { useAction } from '@/ui/use-action';
import { useOrder } from '@/ui/use-order';
import { useUpload } from '@/ui/use-upload';

/** Кадри, яких застосунок сам не намалює: що зняти, як саме, і куди покласти відео. */
export function Shooting({
  workspace,
  script,
  prices,
}: {
  workspace: string;
  script: ScriptCard;
  prices: Prices | null;
}) {
  const list = script.words.shots
    .map((shot, index) => ({ shot, index, frame: script.frames[index] }))
    .filter(({ shot }) => shot.make.way !== 'code');
  if (list.length === 0) return null;
  return (
    <section className="mt-7">
      <h4 className="font-semibold">Що зняти й намалювати</h4>
      <p className="text-sm text-muted">
        Відео вертикальне, до 150 МБ. У ролик піде його початок, тож дія має статися одразу.
      </p>
      <ol className="mt-3 divide-y divide-line border-t border-line">
        {list.map(
          ({ shot, index, frame }) =>
            frame && (
              <li
                key={index}
                className="grid gap-x-8 gap-y-3 py-3.5 @3xl:grid-cols-[minmax(0,1fr)_19rem]"
              >
                <Task shot={shot} index={index} />
                <Material
                  workspace={workspace}
                  scriptId={script.id}
                  shot={shot}
                  index={index}
                  frame={frame}
                  prices={prices}
                />
              </li>
            ),
        )}
      </ol>
    </section>
  );
}

/** Що має бути в кадрі. */
function Task({ shot, index }: { shot: ScriptShot; index: number }) {
  const { make, see, voice } = shot;
  return (
    <div className="max-w-2xl">
      <p className="font-medium">
        Кадр {index + 1}, {secondsLabel(shot.seconds)}
      </p>
      <p>{see}</p>
      {make.way === 'phone' && <p className="mt-1 text-muted">{make.tip}</p>}
      {make.way === 'comfy' && (
        <p className="mt-1 text-muted">
          Сцена для ComfyUI: {make.scene.title}
          {make.thing && `, у ній фото «${make.thing.photo}»`}.
        </p>
      )}
      {make.way === 'phone' && voice && (
        <p className="mt-1 text-muted">Якщо говориш за кадром: «{voice}»</p>
      )}
    </div>
  );
}

/** Що вже є для кадру і звідки взяти решту. */
function Material({
  workspace,
  scriptId,
  shot,
  index,
  frame: { file, drawing, error },
  prices,
}: {
  workspace: string;
  scriptId: string;
  shot: ScriptShot;
  index: number;
  frame: ScriptFrame;
  prices: Prices | null;
}) {
  const { run, busy: removing } = useAction();
  const { order, busy: ordering } = useOrder();
  const upload = useUpload(`/api/${workspace}/upload/take`);
  const { make } = shot;
  const taken = file?.kind === 'take' ? file : null;
  const ways = make.way === 'comfy' && prices && !taken && (file || error);
  const again = ways && quoteAll(prices, pathOf('scene', true));
  const motion = ways && file && quoteAll(prices, ['clip']);

  const send = (video: File | undefined) => {
    if (!video) return;
    const form = new FormData();
    form.set('script', scriptId);
    form.set('shot', String(index));
    form.set('video', video);
    upload.send(form);
  };

  return (
    <div className="text-sm">
      {file && (
        <p className="mb-2">
          {taken ? 'Відео є' : 'Намальовано'}
          {taken?.length && `, ${secondsLabel(taken.length)}`}.
          {taken?.length && taken.length < shot.seconds && (
            <span className="block text-muted">
              Воно коротше за кадр: наприкінці картинка стоятиме.
            </span>
          )}
        </p>
      )}
      {error && !drawing && <p className="mb-2 text-danger">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <label
          className={`${buttonClass({ tone: file ? 'plain' : 'primary', compact: true })} cursor-pointer has-disabled:opacity-50 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent`}
        >
          <Upload aria-hidden />
          {upload.busy ? 'Завантажую…' : taken ? 'Інше відео' : 'Завантажити відео'}
          <input
            type="file"
            accept="video/*"
            disabled={upload.busy}
            className="sr-only"
            onChange={(event) => {
              send(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
        </label>
        {taken && (
          <Button
            tone="quiet"
            compact
            disabled={removing}
            onClick={() => run(() => deleteShotAction(workspace, taken.id))}
          >
            <Trash2 aria-hidden />
            Прибрати
          </Button>
        )}
        {make.way === 'phone' && (
          <CopyButton
            tone="quiet"
            compact
            text={make.prompt}
            title="Той самий кадр англійською, для моделі, яка малює відео"
          >
            Опис для відеомоделі
          </CopyButton>
        )}
        {again && (
          <Button
            tone="quiet"
            compact
            disabled={ordering || drawing || !again.fits}
            title={again.text}
            onClick={() =>
              order((batch) => redrawFrameAction(workspace, scriptId, index, 'scene', batch))
            }
          >
            <RotateCw aria-hidden />
            Намалювати ще раз
          </Button>
        )}
        {motion && (
          <Button
            tone="quiet"
            compact
            disabled={ordering || drawing || !motion.fits}
            title={`Те саме місце, інший рух. ${motion.text}`}
            onClick={() =>
              order((batch) => redrawFrameAction(workspace, scriptId, index, 'clip', batch))
            }
          >
            <Play aria-hidden />
            {file?.kind === 'clip' ? 'Оживити ще раз' : 'Оживити'}
          </Button>
        )}
      </div>
      {upload.error && (
        <p role="alert" className="mt-2 text-danger">
          {upload.error}
        </p>
      )}
    </div>
  );
}
