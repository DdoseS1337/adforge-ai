'use client';

import clsx from 'clsx';
import { LoaderCircle, Undo2 } from 'lucide-react';
import { judgeScriptAction, updateScriptAction } from '@/app/actions';
import { type RulesKey, rulesOf } from '@/domain/rules';
import { adTextOf, PARTS, secondsLabel } from '@/domain/script';
import { adName, isOpen, type Prices } from '@/domain/studio';
import { type Baseline, stageOf } from '@/domain/trial';
import type { ScriptCard } from '@/server/scripts';
import { Button } from '@/ui/controls';
import { CopyButton } from '@/ui/copy-button';
import { EditableLine, EditableText } from '@/ui/editable';
import { useAction } from '@/ui/use-action';
import { TrialBlock } from '../../trial';
import { Evidence } from './evidence';
import { FilmStage, isReady, Launch } from './film';
import { Shooting } from './shooting';
import { Meta, Still } from './strip';

/** Обраний сценарій: кадри зі словами, запуск і готовий ролик. */
export function Chosen({
  workspace,
  product,
  script,
  rules,
  baselines,
  prices,
  voiced,
}: {
  workspace: string;
  /** Назва товару: вона є в назві оголошення. */
  product: string;
  script: ScriptCard;
  rules: RulesKey;
  baselines: Baseline[];
  /** null: ComfyUI не підключено. */
  prices: Prices | null;
  /** Чи підключено голос диктора. */
  voiced: boolean;
}) {
  const { run, busy } = useAction();
  const { id, words, film, problems, ideaNo, trial } = script;
  const made = film?.status === 'done' ? film : null;
  const ready = film && isReady(film) ? film : null;

  return (
    <article
      aria-labelledby={`script-${id}`}
      className="rounded-lg border border-line bg-surface px-4 py-4 @2xl:px-5 @2xl:py-5"
    >
      <div
        className={clsx(
          'grid gap-x-7',
          made && '@3xl:grid-cols-[17rem_minmax(0,1fr)] @3xl:grid-rows-[auto_1fr]',
        )}
      >
        <div>
          <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
            <div className="min-w-60 flex-1">
              <h3 id={`script-${id}`} className="scroll-mt-8 text-xl font-semibold tracking-tight">
                {words.title}
              </h3>
              <Meta script={script} />
            </div>
            {!made && !(film && isOpen(film.status)) && (
              <Button
                tone="quiet"
                compact
                disabled={busy}
                onClick={() =>
                  run(() => judgeScriptAction(workspace, id, { verdict: null, reason: null }))
                }
              >
                <Undo2 aria-hidden />
                Передумати
              </Button>
            )}
          </div>
          <p className="mt-2 max-w-2xl">{words.idea}</p>
          {problems.length > 0 && (
            <div className="mt-4 max-w-2xl text-danger">
              <p className="font-medium">Спершу виправ:</p>
              <ul className="list-disc pl-5">
                {problems.map((problem) => (
                  <li key={problem}>{problem}</li>
                ))}
              </ul>
            </div>
          )}
          <Launch workspace={workspace} script={script} prices={prices} voiced={voiced} />
          {ideaNo !== null && (ready || stageOf(trial) !== 'blank') && (
            <section className="mt-6 max-w-2xl">
              <h4 className="mb-2 font-semibold">Тест у кабінеті</h4>
              <TrialBlock
                workspace={workspace}
                ideaNo={ideaNo}
                trial={trial}
                baselines={baselines}
                question={words.test}
                adName={ready && adName({ ideaNo, product, format: '9x16', id: ready.id })}
              />
            </section>
          )}
        </div>
        {/* На вузькому екрані ролик іде одразу за кнопками, а на широкому стоїть ліворуч. */}
        {made && (
          <>
            <div className="mt-5 @3xl:order-first @3xl:row-span-2 @3xl:mt-0">
              <FilmStage key={made.id} workspace={workspace} scriptId={id} film={made} />
            </div>
            <div className="@container">
              <Words workspace={workspace} script={script} rules={rules} />
            </div>
          </>
        )}
      </div>

      <h4 className="mt-7 font-semibold">Кадри</h4>
      <p className="text-sm text-muted">Напис під кадром можна змінити: у ролику буде новий.</p>
      <ol className="mt-3 grid grid-cols-2 gap-x-4 gap-y-5 @xl:grid-cols-3 @4xl:grid-cols-6">
        {words.shots.map((shot, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: порядок кадрів у сценарії сталий
          <li key={index} className="min-w-0">
            <span className="relative block">
              <Still workspace={workspace} script={script} index={index} shot={shot} />
              {script.frames[index]?.drawing && (
                <span className="absolute inset-0 grid place-items-center rounded-[3px] bg-black/50 text-white">
                  <LoaderCircle aria-label="Малюється" className="size-6 animate-spin" />
                </span>
              )}
            </span>
            <p className="mt-2 flex items-baseline gap-1.5 text-sm">
              <span className="min-w-0 truncate font-medium">
                {index + 1}. {PARTS[shot.part].label}
              </span>
              <span className="ml-auto shrink-0 text-muted tabular-nums">
                {secondsLabel(shot.seconds)}
              </span>
            </p>
            <EditableText
              aria-label={`Напис у кадрі ${index + 1}`}
              rows={1}
              value={shot.text.join('\n')}
              onSave={(value) => {
                const text = value.split('\n').filter((line) => line.trim());
                return run(() => updateScriptAction(workspace, id, { shot: { index, text } }));
              }}
              placeholder="Без напису"
              className="mt-1.5 min-h-0! py-1.5!"
            />
          </li>
        ))}
      </ol>

      <Narration workspace={workspace} script={script} voiced={voiced} />
      <Shooting workspace={workspace} script={script} prices={prices} />
      {!made && <Words workspace={workspace} script={script} rules={rules} />}
      <Evidence workspace={workspace} script={script} />
    </article>
  );
}

/** Слова диктора за кадрами. Тут само виправляють наголос, який голос поставив не там. */
function Narration({
  workspace,
  script: { id, words },
  voiced,
}: {
  workspace: string;
  script: ScriptCard;
  voiced: boolean;
}) {
  const { run } = useAction();
  return (
    <section className="mt-7">
      <h4 className="font-semibold">Слова диктора</h4>
      <p className="max-w-2xl text-sm text-muted">
        {voiced
          ? 'Їх начитає синтетичний голос. Якщо наголос хибний, постав + перед наголошеною голосною: зам+ок.'
          : 'Голос не підключено, тож у ролику їх не буде.'}
      </p>
      <ol className="mt-3 grid gap-x-6 gap-y-2 @3xl:grid-cols-2">
        {words.shots.map(({ voice }, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: порядок кадрів у сценарії сталий
          <li key={index} className="flex items-baseline gap-2.5">
            <span aria-hidden className="w-3 shrink-0 text-right text-sm text-muted tabular-nums">
              {index + 1}
            </span>
            <EditableText
              aria-label={`Слова диктора в кадрі ${index + 1}`}
              rows={1}
              value={voice}
              onSave={(line) =>
                run(() =>
                  updateScriptAction(workspace, id, {
                    shot: { index, voice: line.replace(/\s+/g, ' ') },
                  }),
                )
              }
              maxLength={160}
              placeholder="Диктор мовчить"
              className="min-h-0! py-1.5!"
            />
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Текст оголошення, а поруч те, що варто знати перед запуском. */
function Words({
  workspace,
  script: { id, words },
  rules,
}: {
  workspace: string;
  script: ScriptCard;
  rules: RulesKey;
}) {
  const { run } = useAction();
  const { ad, why, test } = words;
  const { warning } = rulesOf(rules);
  const update = (changes: Partial<typeof ad>) =>
    run(() => updateScriptAction(workspace, id, { ad: { ...ad, ...changes } }));

  return (
    <div className="mt-7 grid gap-x-8 gap-y-6 @2xl:grid-cols-2">
      <section className="grid content-start gap-3">
        <div className="flex items-center gap-3">
          <h4 className="mr-auto font-semibold">Текст оголошення</h4>
          <CopyButton compact text={`${ad.title}\n\n${adTextOf(words, rules)}`}>
            Скопіювати
          </CopyButton>
        </div>
        <label className="grid gap-1 text-sm">
          <span className="text-muted">Заголовок</span>
          <EditableLine
            value={ad.title}
            onSave={(title) => update({ title })}
            maxLength={40}
            autoComplete="off"
          />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-muted">Текст</span>
          <EditableText
            rows={2}
            value={ad.text}
            onSave={(text) => update({ text })}
            maxLength={300}
          />
        </label>
        {warning && (
          <p className="text-sm text-muted">
            Наприкінці застосунок сам додасть: «{warning.text}. {warning.also}»
          </p>
        )}
      </section>
      <section className="grid content-start gap-3">
        <div>
          <h4 className="font-semibold">Чому це може спрацювати</h4>
          <p className="mt-1">{why}</p>
        </div>
        <div>
          <h4 className="font-semibold">Що дізнаємось</h4>
          <p className="mt-1">{test}</p>
        </div>
      </section>
    </div>
  );
}
