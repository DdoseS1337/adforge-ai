import clsx from 'clsx';
import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { adCode, ideaCode } from '@/domain/codes';
import { campaignTag } from '@/domain/labels';
import { pageLabel } from '@/domain/links';
import { moneyIn } from '@/domain/money';
import {
  type Creative,
  type CreativeAd,
  clickShare,
  costOf,
  type Day,
  GROUPS,
  groupOf,
  holdShare,
  intoSpans,
  type Measure,
  MONTH,
  objectiveLabel,
  roughly,
  soldCount,
  soldLabel,
  statusLabel,
  type Totals,
  WEEK,
} from '@/domain/results';
import { dateLabel, daysBetween, rangeLabel } from '@/domain/time';
import type { IdeaRow } from '@/server/ideas';
import { AdCode } from '@/ui/ad-bits';
import { buttonClass } from '@/ui/controls';
import { Block, Panel, type PanelLinks } from '@/ui/panel';
import { boardUrl, ideaUrl, scriptUrl } from '@/ui/urls';
import { CreativePicture, GroupIcon, Remarks } from './creative-grid';
import { DaysChart } from './days-chart';
import { OwnTarget } from './target';

const KINDS = { image: 'Картинка', video: 'Відео', set: 'Каталог' };
const count = new Intl.NumberFormat('uk-UA');
const tenths = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 1 });

/** Усе, що відомо про один креатив: цифри за три відрізки, дні й оголошення, де він крутиться. */
export function CreativePanel({
  workspace,
  creative,
  idea,
  by: usualMeasure,
  days,
  target,
  currency,
  crmCurrency,
  links,
}: {
  workspace: string;
  creative: Creative;
  /** Ідея, код якої стоїть у назві оголошення. */
  idea: IdeaRow | null;
  /** Чим міряємо весь кабінет. */
  by: Measure;
  days: Day[];
  target: number | null;
  currency: string;
  /** null, поки замовлень із CRM немає. */
  crmCurrency: string | null;
  links: PanelLinks;
}) {
  const { card, kind, ads, periods, by } = creative;
  const money = moneyIn(currency);
  const crmMoney = moneyIn(crmCurrency ?? currency);
  const group = groupOf(creative, target);
  const share = (value: number | null) =>
    value === null ? '–' : `${tenths.format(value * 100)}\u00A0%`;
  const price = (totals: Totals) => {
    const cost = costOf(totals, by);
    return cost === null ? '–' : money(cost);
  };
  type Row = { label: string; value: (totals: Totals) => string };
  const revenue: Row = { label: 'Виручка за Meta', value: (totals) => money(totals.revenue) };
  const ordered: Row[] = [
    { label: 'Замовлення', value: (totals) => soldCount(totals, 'orders') },
    { label: 'Ціна замовлення', value: price },
    { label: 'Скасовано', value: (totals) => roughly(totals.cancelled, totals) },
    { label: 'Виручка в CRM', value: ({ income }) => crmMoney(income) },
    { label: 'Покупки за Meta', value: (totals) => soldCount(totals, 'purchases') },
    revenue,
  ];
  const bought: Row[] = [
    { label: 'Покупки', value: (totals) => soldCount(totals, 'purchases') },
    { label: 'Ціна покупки', value: price },
    revenue,
    ...(crmCurrency
      ? [{ label: 'Замовлення в CRM', value: (totals: Totals) => soldCount(totals, 'orders') }]
      : []),
  ];
  const rows: Row[] = [
    { label: 'Витрати', value: ({ spend }) => money(spend) },
    ...(by === 'orders' ? ordered : bought),
    { label: 'Покази', value: ({ impressions }) => count.format(impressions) },
    { label: 'Клікають', value: (totals) => share(clickShare(totals)) },
    ...(kind === 'video'
      ? [{ label: 'Додивляються', value: (totals: Totals) => share(holdShare(totals)) }]
      : []),
  ];

  const spans = intoSpans(days);
  const last = spans.at(-1);
  const spanDays = last ? daysBetween(last.since, last.until) + 1 : 1;

  return (
    <Panel
      label={`Креатив ${adCode(card.no)}`}
      heading={
        <>
          <AdCode no={card.no} starred={card.starred} />
          <span className="text-sm text-muted">{KINDS[kind]}</span>
        </>
      }
      links={links}
    >
      <div className={clsx('relative bg-raised', !card.cover && 'h-36')}>
        <CreativePicture workspace={workspace} creative={creative} size="full" />
      </div>

      <div className="grid gap-1 px-5 pt-4 text-sm empty:hidden">
        {group && (
          <p className="flex items-center gap-2 text-lg font-semibold">
            <GroupIcon group={group} />
            {GROUPS[group].title}
          </p>
        )}
        <Remarks creative={creative} by={usualMeasure} target={target} money={money} />
      </div>

      {idea && (
        <Block title={idea.script ? 'Зроблено за сценарієм' : 'Зроблено за ідеєю'}>
          <Link
            href={idea.script ? scriptUrl(workspace, idea.script) : ideaUrl(workspace, idea.no)}
            className="text-sm text-accent hover:underline"
          >
            <span className="code">{ideaCode(idea.no)}</span> {idea.title}
          </Link>
        </Block>
      )}

      <Block title="Цифри">
        <table className="w-full text-sm tabular-nums">
          <thead>
            <tr className="text-right text-xs text-muted">
              <td />
              <th scope="col" className="py-1 pl-2 font-normal">
                {WEEK} днів
              </th>
              <th scope="col" className="py-1 pl-2 font-normal">
                {MONTH} днів
              </th>
              <th scope="col" className="py-1 pl-2 font-normal">
                Весь час
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ label, value }) => (
              <tr key={label} className="border-t border-line text-right">
                <th scope="row" className="py-1.5 text-left font-normal text-muted">
                  {label}
                </th>
                <td className="py-1.5 pl-2">{value(periods.week)}</td>
                <td className="py-1.5 pl-2">{value(periods.month)}</td>
                <td className="py-1.5 pl-2 font-medium">{value(periods.life)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {by === 'orders' && periods.life.split > 0 && (
          <p className="mt-2 text-xs text-muted">
            Ту саму мітку мають кілька креативів, тому замовлення поділено між ними так, як покупки
            рахує Meta.
          </p>
        )}
      </Block>

      {spans.length > 1 && (
        <Block title={spanDays === 1 ? 'По днях' : spanDays === WEEK ? 'По тижнях' : 'По 4 тижні'}>
          <DaysChart
            spans={spans.map((span) => {
              const cost = costOf(span, by);
              return {
                label: rangeLabel(span.since, span.until),
                spend: span.spend,
                sold: span[by],
                spendLabel: money(span.spend),
                soldCount: soldCount(span, by),
                soldLabel: soldLabel(span, by),
                costLabel: cost === null ? null : money(cost),
              };
            })}
            by={by}
            ends={[dateLabel(spans[0]?.since ?? ''), dateLabel(last?.until ?? '')]}
          />
        </Block>
      )}

      <Block title={ads.length > 1 ? `Оголошення, ${ads.length}` : 'Оголошення'}>
        <ul className="divide-y divide-line border-y border-line text-sm">
          {ads.map((ad) => (
            <AdLine key={ad.id} ad={ad} by={by} money={money} />
          ))}
        </ul>
      </Block>

      <Block title="Своя ціль">
        <div className="text-sm">
          <OwnTarget
            workspace={workspace}
            no={card.no}
            value={creative.ownTarget}
            usual={creative.trialTarget ?? target}
            currency={currency}
            by={by}
          />
          <p className="mt-1 text-xs text-muted">
            Якщо цей товар окупається не так, як решта. Порожнє поле бере{' '}
            {creative.trialTarget === null ? 'загальну ціль' : 'ціль, записану перед запуском'}.
          </p>
        </div>
      </Block>

      {card.copyText && (
        <Block title="Текст оголошення">
          <p className="text-sm whitespace-pre-line">{card.copyText}</p>
        </Block>
      )}

      <div className="mt-6 px-5">
        <Link
          href={boardUrl(workspace, { ad: card.no })}
          className={buttonClass({ compact: true })}
        >
          Розбір і нотатки на дошці
          <ArrowUpRight aria-hidden />
        </Link>
      </div>
    </Panel>
  );
}

const SHORT = { orders: 'зам.', purchases: 'пок.' };

function AdLine({
  ad,
  by,
  money,
}: {
  ad: CreativeAd;
  by: Measure;
  money: (value: number) => string;
}) {
  const { life } = ad.periods;
  const tag = campaignTag(ad);
  const page = ad.landingUrl && pageLabel(ad.landingUrl);
  return (
    <li className="grid gap-0.5 py-2.5 text-xs text-muted">
      <p className="flex items-baseline gap-3 text-sm text-ink">
        <span className="min-w-0 flex-1 font-medium wrap-anywhere">{ad.name}</span>
        {life.impressions > 0 && (
          <span className="shrink-0 tabular-nums">
            {money(life.spend)}, {soldCount(life, by)} {SHORT[by]}
          </span>
        )}
      </p>
      <p>
        {statusLabel(ad.status)},{' '}
        {life.impressions > 0
          ? rangeLabel(ad.first, ad.last)
          : `запущено ${dateLabel(ad.first)}, цифр ще немає`}
      </p>
      <p className="wrap-anywhere">
        Кампанія «{ad.campaign}» збирає {objectiveLabel(ad.objective)}
      </p>
      {(page || tag) && (
        <p className="flex flex-wrap items-baseline gap-x-3 wrap-anywhere">
          {page && (
            <a
              href={ad.landingUrl ?? ''}
              target="_blank"
              rel="noreferrer"
              className="text-accent hover:underline"
            >
              {page}
            </a>
          )}
          {tag && (
            <span
              className="code text-ink"
              title="utm_campaign: за цією міткою замовлення видно в CRM"
            >
              {tag}
            </span>
          )}
        </p>
      )}
    </li>
  );
}
