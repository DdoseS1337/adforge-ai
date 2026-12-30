'use client';

import { Camera, Trash2, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { deleteIdeaAction, updateIdeaAction } from '@/app/actions';
import { IDEA_STATUSES, type IdeaInput, type IdeaStatus } from '@/domain/analysis';
import { adCode, ideaCode } from '@/domain/codes';
import type { IdeaRow } from '@/server/ideas';
import { Thumb } from '@/ui/ad-bits';
import { Confirm } from '@/ui/confirm';
import { Button, buttonClass, Select } from '@/ui/controls';
import { CopyButton } from '@/ui/copy-button';
import { EditableText } from '@/ui/editable';
import { boardUrl, picturesUrl } from '@/ui/urls';
import { useAction } from '@/ui/use-action';

const FIELDS: { name: keyof IdeaInput; label: string; hint: string }[] = [
  { name: 'product', label: 'Товар', hint: 'Що саме рекламуємо' },
  { name: 'hookText', label: 'Головний текст', hint: 'Перша фраза або напис на картинці' },
  { name: 'scene', label: 'Що в кадрі', hint: 'Крок за кроком, щоб дизайнер почав без уточнень' },
  { name: 'offer', label: 'Пропозиція', hint: 'Знижка, подарунок, доставка, якщо є' },
  { name: 'cta', label: 'Заклик', hint: 'Що людина має зробити' },
  { name: 'why', label: 'Чому варто спробувати', hint: 'Що бачимо в конкурентів і що перевіряємо' },
];

export function IdeaPanel({
  workspace,
  idea,
  brief,
}: {
  workspace: string;
  idea: IdeaRow;
  brief: string;
}) {
  const router = useRouter();
  const { run } = useAction();
  const update = (changes: Parameters<typeof updateIdeaAction>[2]) =>
    run(() => updateIdeaAction(workspace, idea.no, changes));
  const close = `/${workspace}/ideas`;

  return (
    <aside
      aria-label={`Ідея ${ideaCode(idea.no)}`}
      className="fixed inset-0 z-30 overflow-y-auto bg-surface lg:sticky lg:top-0 lg:inset-auto lg:h-dvh lg:w-105 lg:shrink-0 lg:border-l lg:border-line"
    >
      <header className="sticky top-0 z-10 flex items-center gap-2 border-b border-line bg-surface py-2 pr-2 pl-5">
        <span className="code">{ideaCode(idea.no)}</span>
        <Select
          compact
          aria-label="Стан"
          value={idea.status}
          onChange={(event) => update({ status: event.target.value as IdeaStatus })}
          className="mr-auto"
        >
          {Object.entries(IDEA_STATUSES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <CopyButton compact text={brief}>
          Скопіювати ТЗ
        </CopyButton>
        <Link
          href={close}
          replace
          scroll={false}
          title="Закрити"
          className={buttonClass({ tone: 'quiet', compact: true })}
        >
          <X aria-hidden />
          <span className="sr-only">Закрити</span>
        </Link>
      </header>

      <div className="grid gap-4 px-5 py-5">
        <EditableText
          rows={1}
          value={idea.title}
          onSave={(title) => update({ title })}
          aria-label="Назва ідеї"
          maxLength={120}
          className="min-h-0! border-transparent! px-2! text-lg! leading-snug font-semibold -mx-2 w-[calc(100%+1rem)]!"
        />
        {FIELDS.map(({ name, label, hint }) => (
          <label key={name} className="grid gap-1">
            <span className="text-sm font-medium">{label}</span>
            <EditableText
              rows={1}
              value={idea[name]}
              onSave={(value) => update({ [name]: value })}
              placeholder={hint}
              className="min-h-8.5! py-1.5!"
            />
          </label>
        ))}

        <Link
          href={picturesUrl(workspace, { idea: idea.no })}
          className={`${buttonClass({ tone: 'primary' })} justify-self-start`}
        >
          <Camera aria-hidden />
          Намалювати в студії
        </Link>

        <section>
          <h3 className="mb-1.5 text-sm font-medium">На що спирається</h3>
          {idea.sources.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {idea.sources.map((source) => (
                <li key={source.id}>
                  <Link
                    href={boardUrl(workspace, { ad: source.no })}
                    className="block rounded-[3px]"
                  >
                    <Thumb workspace={workspace} cover={source.cover} className="h-24 w-19" />
                    <span className="code mt-1 block text-muted">{adCode(source.no)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">
              Приклад додається кнопкою «В ідею» у картці реклами.
            </p>
          )}
        </section>

        <p className="text-sm text-muted">
          Назви оголошення в кабінеті так, щоб воно починалося з{' '}
          <span className="code text-ink">{ideaCode(idea.no)}</span>. За цим кодом застосунок потім
          звʼяже ідею з витратами й замовленнями. Назви файлів зі студії починаються з нього самі.
        </p>

        <Confirm
          title={`Видалити ${ideaCode(idea.no)}?`}
          description="Текст ідеї зникне. Реклама, на яку вона спирається, залишиться."
          action="Видалити"
          onConfirm={() =>
            run(
              () => deleteIdeaAction(workspace, idea.no),
              () => router.replace(close, { scroll: false }),
            )
          }
        >
          <Button tone="quiet" compact className="-ml-2 justify-self-start">
            <Trash2 aria-hidden />
            Видалити ідею
          </Button>
        </Confirm>
      </div>
    </aside>
  );
}
