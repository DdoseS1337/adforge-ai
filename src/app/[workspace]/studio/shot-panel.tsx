'use client';

import {
  Check,
  ChevronDown,
  Download,
  Film,
  type LucideIcon,
  MoveVertical,
  RotateCw,
  Trash2,
  Type,
  Undo2,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { DropdownMenu } from 'radix-ui';
import { type ReactNode, useState } from 'react';
import {
  deleteShotAction,
  judgeShotAction,
  orderClipAction,
  orderTallAction,
  repeatShotAction,
} from '@/app/actions';
import { ideaCode } from '@/domain/codes';
import {
  type AdText,
  CAMERAS,
  type Camera,
  costLabel,
  durationLabel,
  estimateLabel,
  FORMATS,
  REJECT_REASONS,
  type RejectReason,
} from '@/domain/studio';
import type { Measured, ShotCard } from '@/server/studio';
import { Confirm } from '@/ui/confirm';
import { Button, buttonClass } from '@/ui/controls';
import { Block, Fact, Panel, type PanelLinks } from '@/ui/panel';
import { shotUrl, studioUrl } from '@/ui/urls';
import { useAction } from '@/ui/use-action';
import { useOrder } from '@/ui/use-order';
import { ClipStage, Compare, PictureStage } from './stage';
import { TextForm } from './text-form';

/** Файл того самого родоводу: з чого зроблено або що з нього вийшло. */
type Relative = Pick<ShotCard, 'id' | 'kind' | 'format' | 'parentId'> & { name: string };

/** Один файл студії: подивитися, вирішити й зробити з нього наступний. */
export function ShotPanel({
  workspace,
  ideaNo,
  shot,
  source,
  made,
  links,
  nextUndecided,
  engine,
  seconds,
  startText,
}: {
  workspace: string;
  /** Ідея, за якою малюють зараз: перехід між файлами її не губить. */
  ideaNo: number | null;
  shot: ShotCard;
  /** З чого файл зроблено. */
  source: Relative | null;
  /** Що зроблено з нього. */
  made: Relative[];
  links: PanelLinks;
  /** Куди перейти, коли з цим файлом вирішено. */
  nextUndecided: string | null;
  engine: { usdPerHour: number | null } | null;
  seconds: Measured['seconds'];
  startText: AdText;
}) {
  const { kind, format, verdict, recipe } = shot;
  const router = useRouter();
  const [writing, setWriting] = useState(false);
  const [watched, setWatched] = useState(false);
  const open = (href: string) => router.replace(href, { scroll: false });
  const address = (id: string) => studioUrl(workspace, { idea: ideaNo, shot: id });
  const pictureId = kind === 'ad' ? shot.parentId : shot.id;

  const heading = <span className="truncate font-medium">{shot.product.name}</span>;
  if (writing && pictureId) {
    return (
      <Panel label="Текст на картинці" heading={heading} links={links}>
        <TextForm
          workspace={workspace}
          picture={{ id: pictureId, format }}
          start={startText}
          onClose={() => setWriting(false)}
          onSaved={(id) => {
            setWriting(false);
            open(address(id));
          }}
        />
      </Panel>
    );
  }

  return (
    <Panel label="Файл студії" heading={heading} links={links}>
      {kind === 'clip' ? (
        <ClipStage workspace={workspace} shot={shot} onWatched={() => setWatched(true)} />
      ) : (
        <PictureStage workspace={workspace} shot={shot} />
      )}

      <div className="px-5 pt-4">
        <Decision
          workspace={workspace}
          shot={shot}
          ready={kind !== 'clip' || watched}
          onDecided={() => nextUndecided && open(nextUndecided)}
        />
        {verdict === 'accepted' ? (
          <NextSteps
            workspace={workspace}
            shot={shot}
            engine={engine}
            seconds={seconds}
            onWrite={() => setWriting(true)}
          />
        ) : (
          engine &&
          kind !== 'ad' &&
          kind !== 'cutout' && (
            <Repeat
              workspace={workspace}
              id={shot.id}
              price={estimateLabel(seconds[kind], engine.usdPerHour)}
            />
          )
        )}
      </div>

      {(source || made.length > 0) && (
        <Block title={source && made.length === 0 ? 'Зроблено з' : 'Повʼязані файли'}>
          <ul className="flex flex-wrap gap-2.5">
            {[source, ...made].map(
              (item) =>
                item && (
                  <li key={item.id}>
                    <Link
                      href={address(item.id)}
                      replace
                      scroll={false}
                      className="group block w-19 rounded-[3px]"
                    >
                      <span className="block h-24 overflow-hidden rounded-[3px] bg-raised ring-1 ring-line group-hover:ring-ink">
                        <img
                          src={shotUrl(
                            workspace,
                            (item.kind === 'clip' && item.parentId) || item.id,
                          )}
                          alt=""
                          className="size-full object-contain"
                        />
                      </span>
                      <span className="mt-1 block text-xs text-muted">{item.name}</span>
                    </Link>
                  </li>
                ),
            )}
          </ul>
        </Block>
      )}

      <dl className="mt-6 grid grid-cols-[7.5rem_1fr] gap-x-3 gap-y-1.5 px-5 text-sm">
        <Fact label="Формат">
          {FORMATS[format].label}
          {kind === 'tall' && ', верх і низ домальовано'}
        </Fact>
        {recipe.scene && <Fact label="Сцена">{recipe.scene.title}</Fact>}
        {recipe.camera && <Fact label="Камера">{CAMERAS[recipe.camera].label}</Fact>}
        {shot.idea && (
          <Fact label="Ідея">
            <Link
              href={`/${workspace}/ideas?idea=${shot.idea.no}`}
              className="text-accent hover:underline"
            >
              <span className="code">{ideaCode(shot.idea.no)}</span> {shot.idea.title}
            </Link>
          </Fact>
        )}
        {shot.seconds !== null && (
          <Fact label="Малювалося">
            {durationLabel(shot.seconds)}
            {shot.costMicroUsd !== null && `, ${costLabel(shot.costMicroUsd)}`}
          </Fact>
        )}
        {shot.graph && (
          <Fact label="Граф і зерно">
            <span className="code">
              {shot.graph} · {shot.seed}
            </span>
          </Fact>
        )}
      </dl>
      {shot.prompt && (
        <details className="mt-3 px-5 text-sm">
          <summary className="max-w-max text-muted hover:text-ink">Опис для моделі</summary>
          <p lang="en" className="mt-1.5 rounded-md bg-raised px-3 py-2.5 wrap-break-word">
            {shot.prompt}
          </p>
        </details>
      )}
      <Remove
        workspace={workspace}
        shot={shot}
        blocked={made.length > 0}
        onRemoved={() => open(links.next ?? links.previous ?? links.close)}
      />
    </Panel>
  );
}

/** На що дивитися саме в цьому файлі. */
function advice({ kind, product, recipe }: ShotCard): string {
  if (kind === 'ad') return 'Перечитай напис: чи немає помилок і чи правильна ціна.';
  if (kind === 'clip') {
    return recipe.camera === 'moving' || product.seeThrough
      ? 'Товар у ролику намалювала модель. Стеж, чи не пливуть форма й написи і чи не зʼявляється зайве.'
      : 'Товар у кожному кадрі справжній. Стеж за тлом: чи нічого не миготить і не зʼявляється.';
  }
  if (product.seeThrough) {
    return 'Цей товар намалювала модель. Звір із фото форму, колір і написи.';
  }
  return kind === 'tall'
    ? 'Нове тут лише зверху й знизу. Глянь, чи не видно шва і чи немає зайвого.'
    : 'Товар збігається з фото піксель у піксель. Глянь на світло, тінь і чи добре він стоїть.';
}

function Decision({
  workspace,
  shot,
  ready,
  onDecided,
}: {
  workspace: string;
  shot: ShotCard;
  /** Ролик приймають, лише коли додивилися. */
  ready: boolean;
  onDecided: () => void;
}) {
  const { run, busy } = useAction();
  const { id, kind, verdict, reason } = shot;

  if (verdict) {
    return (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <p className="mr-auto flex items-center gap-1.5 font-medium">
          {verdict === 'accepted' ? (
            <>
              <Check aria-hidden className="size-4 text-accent" />
              {kind === 'ad' ? 'Готово до запуску' : 'Прийнято'}
            </>
          ) : (
            <>Відхилено{reason && `: ${REJECT_REASONS[reason].toLowerCase()}`}</>
          )}
        </p>
        <Button
          tone="quiet"
          compact
          disabled={busy}
          onClick={() => run(() => judgeShotAction(workspace, id, { verdict: null }))}
        >
          <Undo2 aria-hidden />
          Передумати
        </Button>
      </div>
    );
  }

  const reject = (why: RejectReason) =>
    run(() => judgeShotAction(workspace, id, { verdict: 'rejected', reason: why }), onDecided);
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          tone="primary"
          disabled={busy || !ready}
          onClick={() =>
            run(() => judgeShotAction(workspace, id, { verdict: 'accepted' }), onDecided)
          }
        >
          <Check aria-hidden />
          Прийняти
        </Button>
        <Menu
          label="Відхилити"
          disabled={busy}
          items={(Object.entries(REJECT_REASONS) as [RejectReason, string][]).map(
            ([value, label]) => ({ key: value, label, onSelect: () => reject(value) }),
          )}
        />
        {kind !== 'clip' && kind !== 'ad' && <Compare workspace={workspace} shot={shot} />}
      </div>
      <p className="mt-2 text-sm text-muted">
        {ready ? advice(shot) : 'Додивись ролик до кінця, тоді його можна буде прийняти.'}
      </p>
    </>
  );
}

type Item = { key: string; label: string; about?: string; onSelect: () => void };

function Menu({
  label,
  icon: Icon,
  disabled,
  items,
}: {
  label: string;
  icon?: LucideIcon;
  disabled: boolean;
  items: Item[];
}) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger disabled={disabled} className={buttonClass()}>
        {Icon && <Icon aria-hidden />}
        {label}
        <ChevronDown aria-hidden className="size-3.5! text-muted" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={6}
          collisionPadding={8}
          className="z-50 max-w-76 min-w-56 rounded-lg border border-line bg-surface p-1 shadow-pop"
        >
          {items.map(({ key, label: name, about, onSelect }) => (
            <DropdownMenu.Item
              key={key}
              onSelect={onSelect}
              className="cursor-default rounded-md px-2.5 py-1.5 text-sm outline-none data-highlighted:bg-raised"
            >
              {name}
              {about && <span className="block text-muted">{about}</span>}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Що можна зробити з прийнятим файлом. Ціна стоїть поруч: ролик коштує як десяток картинок. */
function NextSteps({
  workspace,
  shot,
  engine,
  seconds,
  onWrite,
}: {
  workspace: string;
  shot: ShotCard;
  engine: { usdPerHour: number | null } | null;
  seconds: Measured['seconds'];
  onWrite: () => void;
}) {
  const { order, busy } = useOrder();
  const { id: parentId, kind, format } = shot;
  const picture = kind === 'scene' || kind === 'tall';
  const price = (value: number) => estimateLabel(value, engine?.usdPerHour ?? null);
  const animate = (camera: Camera) =>
    order((batch) => orderClipAction(workspace, { batch, parentId, count: 1, camera }));

  return (
    <div className="mt-4 grid gap-2">
      <div className="flex flex-wrap gap-2">
        <a
          href={shotUrl(workspace, parentId, 'download')}
          download
          className={buttonClass({ tone: kind === 'ad' || kind === 'clip' ? 'primary' : 'plain' })}
        >
          <Download aria-hidden />
          Завантажити
        </a>
        {(picture || kind === 'ad') && (
          <Button tone={picture ? 'primary' : 'plain'} onClick={onWrite}>
            <Type aria-hidden />
            {picture ? 'Додати текст' : 'Інший текст'}
          </Button>
        )}
      </div>
      {picture && engine && (
        <div className="flex flex-wrap items-center gap-2">
          {kind === 'scene' && format === '4x5' && (
            <Step note={price(seconds.tall)}>
              <Button
                disabled={busy}
                onClick={() =>
                  order((batch) => orderTallAction(workspace, { batch, parentId, count: 1 }))
                }
              >
                <MoveVertical aria-hidden />
                Домалювати 9:16
              </Button>
            </Step>
          )}
          {format !== '1x1' && (
            <Step note={price(seconds.clip)}>
              <Menu
                label="Оживити"
                icon={Film}
                disabled={busy}
                items={(Object.keys(CAMERAS) as Camera[]).map((camera) => ({
                  key: camera,
                  ...CAMERAS[camera],
                  onSelect: () => animate(camera),
                }))}
              />
            </Step>
          )}
        </div>
      )}
    </div>
  );
}

function Step({ note, children }: { note: string; children: ReactNode }) {
  return (
    <span className="flex items-center gap-2">
      {children}
      <span className="text-xs text-muted">{note}</span>
    </span>
  );
}

function Repeat({ workspace, id, price }: { workspace: string; id: string; price: string }) {
  const { order, busy } = useOrder();
  return (
    <div className="mt-2 -ml-2">
      <Step note={price}>
        <Button
          tone="quiet"
          compact
          disabled={busy}
          onClick={() => order((batch) => repeatShotAction(workspace, id, batch))}
        >
          <RotateCw aria-hidden />
          Намалювати ще один такий
        </Button>
      </Step>
    </div>
  );
}

function Remove({
  workspace,
  shot,
  blocked,
  onRemoved,
}: {
  workspace: string;
  shot: ShotCard;
  /** З файла вже щось зроблено. */
  blocked: boolean;
  onRemoved: () => void;
}) {
  const { run, busy } = useAction();
  if (blocked) return null;
  return (
    <div className="mt-6 px-5">
      <Confirm
        title="Видалити файл?"
        description="Він зникне зі студії й з диска. Намалювати точно такий самий удруге не вийде."
        action="Видалити"
        onConfirm={() => run(() => deleteShotAction(workspace, shot.id), onRemoved)}
      >
        <Button tone="quiet" compact disabled={busy} className="-ml-2">
          <Trash2 aria-hidden />
          Видалити файл
        </Button>
      </Confirm>
    </div>
  );
}
