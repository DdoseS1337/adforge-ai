import clsx from 'clsx';
import {
  Boxes,
  CircleCheck,
  CircleSlash,
  Equal,
  Hourglass,
  Image as ImageIcon,
  ImageOff,
  type LucideIcon,
  OctagonPause,
  Play,
  TrendingDown,
} from 'lucide-react';
import Link from 'next/link';
import {
  type Creative,
  costOf,
  disputeOf,
  type Group,
  groupOf,
  isRunning,
  type Measure,
  otherGoal,
  reasonOf,
  soldLabel,
  tiredness,
  wordsOf,
} from '@/domain/results';
import { AdCode } from '@/ui/ad-bits';
import { mediaUrl } from '@/ui/urls';

const ICONS: Record<Group, LucideIcon> = {
  stop: OctagonPause,
  works: CircleCheck,
  even: Equal,
  early: Hourglass,
  lost: CircleSlash,
};

export function GroupIcon({ group }: { group: Group }) {
  const Icon = ICONS[group];
  return (
    <Icon
      aria-hidden
      className={clsx(
        'size-4.5 shrink-0',
        group === 'stop' ? 'text-danger' : group === 'works' ? 'text-accent' : 'text-muted',
      )}
    />
  );
}

/** Однакові рамки, щоб цифри під картинками стояли в ряд. Саму картинку не обрізаємо. */
export function CreativeGrid({
  workspace,
  creatives,
  by,
  target,
  money,
  selected,
  hrefFor,
}: {
  workspace: string;
  creatives: Creative[];
  /** Чим міряємо кабінет: окремий файл без міток може відставати. */
  by: Measure;
  target: number | null;
  money: (value: number) => string;
  selected: number | null;
  hrefFor: (no: number) => string;
}) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(11rem,46%),1fr))] gap-x-4 gap-y-7">
      {creatives.map((creative) => {
        const { card, ads, periods } = creative;
        const { life } = periods;
        const cost = costOf(life, creative.by);
        const { each, many } = wordsOf(creative.by);
        const differs = creative.by === 'orders' && Math.round(life.orders) !== life.purchases;
        const current = card.no === selected;
        return (
          <li key={card.id} className="min-w-0">
            <Link
              href={hrefFor(card.no)}
              scroll={false}
              aria-current={current ? 'true' : undefined}
              className="group block rounded-[3px] outline-offset-4"
            >
              <span
                className={clsx(
                  'relative block aspect-4/5 overflow-hidden rounded-[3px] bg-surface transition-shadow',
                  current ? 'ring-2 ring-accent' : 'ring-1 ring-line group-hover:ring-ink',
                )}
              >
                <CreativePicture workspace={workspace} creative={creative} />
              </span>
              <span className="mt-2 flex min-w-0 items-baseline gap-2">
                <AdCode no={card.no} starred={card.starred} />
                <span className="min-w-0 truncate text-sm text-muted" title={ads[0]?.name}>
                  {ads[0]?.name}
                </span>
              </span>
              <span className="mt-0.5 block">
                <strong className="text-lg font-semibold">
                  {cost === null ? `Без ${many}` : money(cost)}
                </strong>
                {cost !== null && <span className="text-sm"> за {each}</span>}
              </span>
              <span className="block text-sm">
                {money(life.spend)}
                {cost !== null && `, ${soldLabel(life, creative.by)}`}
                <span className="text-muted">
                  , {isRunning(creative) ? 'крутиться' : 'вимкнено'}
                </span>
              </span>
              <span className="mt-1 grid gap-0.5 text-xs text-muted">
                {differs && !disputeOf(creative) && (
                  <span>
                    За Meta {life.purchases > 0 ? soldLabel(life, 'purchases') : 'жодної покупки'}.
                  </span>
                )}
                <Remarks creative={creative} by={by} target={target} money={money} />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Чому креатив у своїй групі й що ще варто про нього знати. */
export function Remarks({
  creative,
  by,
  target,
  money,
}: {
  creative: Creative;
  by: Measure;
  target: number | null;
  money: (value: number) => string;
}) {
  const dispute = disputeOf(creative);
  const reason = reasonOf(creative, target, money);
  const goal = otherGoal(creative);
  const drop = isRunning(creative) ? tiredness(creative.periods) : null;
  const unprofitable = ['stop', 'lost'].includes(groupOf(creative, target) ?? '');
  return (
    <>
      {by === 'orders' && creative.by === 'purchases' && (
        <span>Без мітки замовлень у CRM не видно, тому рахуємо покупки за Meta.</span>
      )}
      {reason && <span>{reason}</span>}
      {dispute && <span className="text-ink">{dispute}</span>}
      {goal && (
        <span>
          Кампанія збирала {goal}, а не покупки
          {unprofitable ? ': спершу спробуй ту саму картинку на продажі.' : '.'}
        </span>
      )}
      {drop !== null && (
        <span className="flex gap-1 text-ink">
          <TrendingDown aria-hidden className="mt-px size-3.5 shrink-0" />
          Втомлюється: клікають на {Math.round(drop * 100)} % рідше, ніж тиждень тому.
        </span>
      )}
    </>
  );
}

const PENDING = {
  icon: ImageIcon,
  title: 'Ще не завантажено',
  note: 'Картинка прийде з оновленням',
};

const MISSING = {
  image: { icon: ImageOff, title: 'Картинки немає', note: 'Meta її вже не віддає' },
  video: { icon: Play, title: 'Відео', note: 'Без обкладинки' },
  set: { icon: Boxes, title: 'Каталог товарів', note: 'Товар кожному підбирає Meta' },
};

export function CreativePicture({
  workspace,
  creative: { card, kind, coverPending, ads },
  size = 'small',
}: {
  workspace: string;
  creative: Creative;
  size?: 'small' | 'full';
}) {
  if (!card.cover) {
    const { icon: Icon, title, note } = coverPending ? PENDING : MISSING[kind];
    return (
      <span className="flex size-full flex-col items-center justify-center gap-1 p-3 text-center">
        <Icon aria-hidden className="mb-1 size-6 text-muted" />
        <span className="text-sm font-medium">{title}</span>
        <span className="text-xs text-muted">{note}</span>
      </span>
    );
  }
  const { id, width, height } = card.cover;
  return (
    <>
      <img
        src={mediaUrl(workspace, id, size)}
        alt={card.summary ?? ads[0]?.name ?? ''}
        width={width}
        height={height}
        {...(size === 'small'
          ? { loading: 'lazy', className: 'size-full object-contain' }
          : {
              // Ширину рахуємо наперед, щоб текст під картинкою не стрибав, коли вона завантажиться.
              style: { width: `min(100%, 44vh * ${width / height})` },
              className: 'mx-auto h-auto',
            })}
      />
      {kind === 'video' && (
        <span className="absolute top-2 left-2 grid size-6 place-items-center rounded-full bg-black/65 text-white">
          <Play aria-label="Відео" className="size-3 fill-current" />
        </span>
      )}
    </>
  );
}
