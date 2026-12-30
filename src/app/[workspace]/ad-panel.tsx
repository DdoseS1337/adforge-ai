'use client';

import clsx from 'clsx';
import {
  ChartNoAxesColumnIncreasing,
  ClipboardPaste,
  ExternalLink,
  Eye,
  EyeOff,
  Lightbulb,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  adoptAdvertisersAction,
  createIdeaAction,
  deleteAdAction,
  deleteMediaAction,
  setTagAction,
  updateAdAction,
} from '@/app/actions';
import { type AdDetail, type AdTag, awaitsAnalysis } from '@/domain/ad';
import { adCode, ideaCode } from '@/domain/codes';
import { SOURCES } from '@/domain/links';
import { TAXONOMY, valueLabel, valueOptions } from '@/domain/taxonomy';
import { dateLabel, daysLabel, LONG_RUN_DAYS, today } from '@/domain/time';
import { AdCode } from '@/ui/ad-bits';
import { Confirm } from '@/ui/confirm';
import { Button, buttonClass, Input, Select } from '@/ui/controls';
import { EditableLine, EditableText } from '@/ui/editable';
import { Block, Fact, Panel, type PanelLinks } from '@/ui/panel';
import { useToast } from '@/ui/toast';
import { creativesUrl, ideaUrl, mediaUrl } from '@/ui/urls';
import { useAction } from '@/ui/use-action';
import { useIntake } from './intake';
import { Viewer } from './viewer';

export function AdPanel({
  workspace,
  ad,
  brands,
  links,
}: {
  workspace: string;
  ad: AdDetail;
  brands: { id: string; name: string }[];
  links: PanelLinks;
}) {
  const router = useRouter();
  const { run, busy } = useAction();
  const update = (changes: Parameters<typeof updateAdAction>[2]) =>
    run(() => updateAdAction(workspace, ad.no, changes));
  const running = ad.endedAt === null;
  // Дати й саму картку веде кабінет: руками їх не міняємо, інакше не зійшлися б цифри.
  const { accountId } = ad;

  const makeIdea = () =>
    run(
      () =>
        createIdeaAction(
          workspace,
          {
            title: `Ідея з ${adCode(ad.no)}`,
            why: ad.analysis?.take ?? '',
            offer: '',
          },
          [ad.no],
        ),
      (no) => router.push(ideaUrl(workspace, no)),
    );

  return (
    <Panel
      label={`Реклама ${adCode(ad.no)}`}
      heading={
        <>
          <AdCode no={ad.no} starred={ad.starred} />
          <span className="text-sm text-muted">{SOURCES[ad.source]}</span>
        </>
      }
      links={links}
    >
      <Viewer workspace={workspace} ad={ad} />
      <Pictures
        workspace={workspace}
        ad={ad}
        onRemove={(id) => run(() => deleteMediaAction(workspace, id))}
      />

      <div className="flex flex-wrap items-center gap-1.5 px-5 pt-3">
        <Button compact aria-pressed={ad.starred} onClick={() => update({ starred: !ad.starred })}>
          <Star aria-hidden className={clsx(ad.starred && 'fill-mark')} />
          {ad.starred ? 'Обрана' : 'Обрати'}
        </Button>
        <Button compact disabled={busy} onClick={makeIdea}>
          <Lightbulb aria-hidden />В ідею
        </Button>
        {accountId ? (
          <Link
            href={creativesUrl(workspace, { account: accountId, creative: ad.no })}
            className={buttonClass({ compact: true })}
          >
            <ChartNoAxesColumnIncreasing aria-hidden />
            Результати
          </Link>
        ) : (
          <>
            <Button
              compact
              title={
                running
                  ? 'Познач, якщо в бібліотеці її вже немає'
                  : 'Познач, якщо вона знову зʼявилась'
              }
              onClick={() => update({ running: !running })}
            >
              {running ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
              {running ? 'Зникла' : 'Знову крутиться'}
            </Button>
            <Confirm
              title={`Видалити ${adCode(ad.no)}?`}
              description={`Зникнуть картинки, розбір і мітки цієї реклами. Повернути їх не вийде.${ad.copies ? ' «Знайти нове» її більше не додасть.' : ''}`}
              action="Видалити"
              onConfirm={() =>
                run(
                  () => deleteAdAction(workspace, ad.no),
                  () => router.replace(links.close, { scroll: false }),
                )
              }
            >
              <Button tone="quiet" compact className="ml-auto">
                <Trash2 aria-hidden />
                <span className="sr-only">Видалити рекламу</span>
              </Button>
            </Confirm>
          </>
        )}
      </div>

      <dl className="mt-4 grid grid-cols-[7.5rem_1fr] items-center gap-x-3 gap-y-1.5 px-5 text-sm">
        <Fact label="Бренд">
          <Select
            compact
            aria-label="Бренд"
            value={ad.brand?.id ?? ''}
            onChange={(event) => update({ brandId: event.target.value || null })}
            className="block"
          >
            <option value="">Не вказано</option>
            {brands.map((brand) => (
              <option key={brand.id} value={brand.id}>
                {brand.name}
              </option>
            ))}
          </Select>
          {!ad.brand && ad.advertiser && (
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => adoptAdvertisersAction(workspace, [ad.advertiser ?? '']))}
              className="mt-1 text-left font-medium text-accent hover:underline"
            >
              Додати «{ad.advertiser}» до конкурентів
            </button>
          )}
        </Fact>
        <Fact label="Початок показу">
          {accountId && ad.startedAt ? (
            dateLabel(ad.startedAt)
          ) : (
            <Input
              key={ad.startedAt}
              type="date"
              aria-label="Початок показу"
              defaultValue={ad.startedAt ?? ''}
              onBlur={(event) => {
                const value = event.target.value || null;
                if (value !== ad.startedAt) update({ startedAt: value });
              }}
              className="h-7! px-2!"
            />
          )}
        </Fact>
        <Fact label={running ? 'Бачили активною' : accountId ? 'Останній показ' : 'Зникла'}>
          <span className="flex min-h-7 flex-wrap items-center gap-x-3">
            {dateLabel(ad.endedAt ?? ad.lastSeenAt)}
            {running && !accountId && ad.lastSeenAt !== today() && (
              <button
                type="button"
                onClick={() => update({ running: true })}
                className="font-medium text-accent hover:underline"
              >
                Бачу сьогодні
              </button>
            )}
          </span>
        </Fact>
        <Fact label={running ? 'Крутиться' : 'Крутилася'}>
          {ad.days === null ? (
            <span className="text-muted">Вкажи початок показу</span>
          ) : (
            <span className={clsx(ad.days >= LONG_RUN_DAYS && 'font-semibold')}>
              {daysLabel(ad.days)}
            </span>
          )}
        </Fact>
        {ad.title && <Fact label="Заголовок">{ad.title}</Fact>}
        {ad.copies && ad.copies.length > 1 && (
          <Fact label="Копій">{ad.copies.length}, запущені одного дня</Fact>
        )}
        <Fact label="Посилання">
          <span className="flex items-center gap-1">
            <EditableLine
              value={ad.link ?? ''}
              onSave={(link) => update({ link })}
              aria-label="Посилання на рекламу"
              placeholder="Встав посилання"
              className="h-7! px-2!"
            />
            {ad.link && (
              <a
                href={ad.link}
                target="_blank"
                rel="noreferrer"
                className={buttonClass({ tone: 'quiet', compact: true })}
              >
                <ExternalLink aria-hidden />
                <span className="sr-only">Відкрити рекламу</span>
              </a>
            )}
          </span>
        </Fact>
      </dl>

      <Analysis ad={ad} />
      <Tags
        tags={ad.tagDetails}
        onChange={(dimension, value) => run(() => setTagAction(workspace, ad.no, dimension, value))}
      />

      <Block title="Текст оголошення">
        <EditableText
          value={ad.copyText}
          onSave={(copyText) => update({ copyText })}
          aria-label="Текст оголошення"
          placeholder="Текст поза картинкою, якщо він є"
        />
      </Block>
      <Block title="Нотатка">
        <EditableText
          value={ad.note}
          onSave={(note) => update({ note })}
          aria-label="Нотатка"
          placeholder="Що помітив, про що запитати колег"
        />
      </Block>
      {ad.ideas.length > 0 && (
        <Block title="Ідеї з цієї реклами">
          <ul className="grid gap-1">
            {ad.ideas.map((idea) => (
              <li key={idea.no}>
                <Link
                  href={ideaUrl(workspace, idea.no)}
                  className="flex items-baseline gap-2 hover:underline"
                >
                  <span className="code">{ideaCode(idea.no)}</span>
                  {idea.title}
                </Link>
              </li>
            ))}
          </ul>
        </Block>
      )}
    </Panel>
  );
}

/** Решта кадрів, якщо їх кілька, і вставка ще одного просто з буфера обміну. */
function Pictures({
  workspace,
  ad,
  onRemove,
}: {
  workspace: string;
  ad: AdDetail;
  onRemove: (id: string) => void;
}) {
  const intake = useIntake();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const pictures = ad.media.filter((file) => file.kind !== 'video');

  const pasteFrame = async () => {
    setBusy(true);
    try {
      const files: File[] = [];
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find((name) => name.startsWith('image/'));
        if (type) files.push(new File([await item.getType(type)], 'frame', { type }));
      }
      if (files.length) await intake.attach(ad.no, files);
      else toast('У буфері обміну немає картинки. Спершу зроби знімок.', 'error');
    } catch {
      toast('Браузер не дав прочитати буфер обміну. Дозволь доступ і спробуй ще раз.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-1.5 overflow-x-auto px-5 pt-3 pb-0.5">
      {pictures.length > 1 &&
        pictures.map((file) => (
          <span key={file.id} className="group relative shrink-0">
            <img
              src={mediaUrl(workspace, file.id)}
              alt={file.timeMs === null ? 'Кадр' : `Кадр на ${(file.timeMs / 1000).toFixed(1)} с`}
              loading="lazy"
              className="h-14 rounded-[3px] ring-1 ring-line"
            />
            {file.timeMs !== null && (
              <span className="code absolute bottom-0.5 left-0.5 rounded-[2px] bg-black/65 px-1 text-white">
                {(file.timeMs / 1000).toFixed(1)}
              </span>
            )}
            <button
              type="button"
              onClick={() => onRemove(file.id)}
              title="Прибрати кадр"
              className="absolute top-0.5 right-0.5 grid size-5 place-items-center rounded-full bg-black/65 text-white opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
            >
              <X aria-hidden className="size-3" />
              <span className="sr-only">Прибрати кадр</span>
            </button>
          </span>
        ))}
      <Button tone="quiet" compact disabled={busy} onClick={pasteFrame} className="-ml-2">
        <ClipboardPaste aria-hidden />
        {ad.media.length > 0 ? 'Вставити ще кадр' : 'Вставити знімок'}
      </Button>
    </div>
  );
}

function Analysis({ ad }: { ad: AdDetail }) {
  const { analysis } = ad;
  if (!analysis) {
    return (
      <Block title="Розбір">
        <p className="text-sm text-muted">
          {awaitsAnalysis(ad)
            ? 'Ще не розібрано. Кнопка «Розібрати через Claude» над дошкою візьме всю нову рекламу разом.'
            : 'Спершу додай знімок: без нього немає що розбирати.'}
        </p>
      </Block>
    );
  }
  return (
    <section className="mt-6 grid gap-3 px-5">
      <h3 className="text-lg leading-snug font-semibold text-balance">{analysis.summary}</h3>
      <p>
        <strong className="marker mr-1.5 font-semibold">Взяти</strong>
        {analysis.take}
      </p>
      <p className="text-sm text-muted">
        <strong className="font-semibold text-ink">Чому може працювати.</strong>{' '}
        {analysis.whyItMayWork}
      </p>
      {analysis.offer && (
        <p className="text-sm text-muted">
          <strong className="font-semibold text-ink">Пропозиція.</strong> {analysis.offer}
        </p>
      )}
      {analysis.risk && (
        <p className="text-sm text-muted">
          <strong className="font-semibold text-ink">Ризик.</strong> {analysis.risk}
        </p>
      )}
    </section>
  );
}

function Tags({
  tags,
  onChange,
}: {
  tags: AdTag[];
  onChange: (dimension: AdTag['dimension'], value: string | null) => void;
}) {
  return (
    <Block title="Ознаки">
      <dl className="grid grid-cols-[7.5rem_1fr] gap-x-3 gap-y-2 text-sm">
        {tags.map((tag) => (
          <Fact key={tag.dimension} label={TAXONOMY[tag.dimension].label}>
            <Select
              compact
              aria-label={TAXONOMY[tag.dimension].label}
              title={TAXONOMY[tag.dimension].question}
              value={tag.value ?? ''}
              onChange={(event) => onChange(tag.dimension, event.target.value || null)}
              className="block"
            >
              <option value="">Не видно</option>
              {valueOptions(tag.dimension).map(({ value, label, definition }) => (
                <option key={value} value={value} title={definition}>
                  {label}
                </option>
              ))}
            </Select>
            {tag.corrected ? (
              <span className="mt-0.5 block text-xs text-muted">
                Виправлено. Claude вважав:{' '}
                {tag.modelValue ? valueLabel(tag.dimension, tag.modelValue) : 'не видно'}
              </span>
            ) : (
              tag.evidence && (
                <span className="mt-0.5 block text-xs text-muted">{tag.evidence}</span>
              )
            )}
          </Fact>
        ))}
      </dl>
    </Block>
  );
}
