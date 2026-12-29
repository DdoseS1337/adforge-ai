import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { Suspense } from 'react';
import { checkClaude } from '@/server/cli';
import { CopyButton } from '@/ui/copy-button';
import { currentWorkspace } from '../workspace';

export const metadata: Metadata = { title: 'Підключити Claude' };

const PHRASES = [
  'Розбери нову рекламу в AdForge',
  'Що тримається в конкурентів найдовше й чому?',
  'Порівняй кути конкурентів із нашими й запропонуй три ідеї',
  'Що з нашої реклами працює, а що варто зупинити?',
  'Додай конкурента shop.example',
];

export default async function ConnectClaude({ params }: PageProps<'/[workspace]/claude'>) {
  await currentWorkspace((await params).workspace);
  const address = `http://${(await headers()).get('host')}/mcp`;
  const command = `claude mcp add --transport http --scope user adforge ${address}`;

  return (
    <main className="w-full max-w-3xl px-4 py-5 md:px-6">
      <h1 className="text-xl font-semibold tracking-tight">Підключити Claude</h1>
      <p className="mt-1 text-muted">
        Рекламу розбирає Claude, який у тебе вже є. Окремий ключ API не потрібен, працює твоя
        звичайна підписка та її ліміти.
      </p>

      <Section title="Кнопками в застосунку">
        <Suspense fallback={<p className="text-muted">Перевіряю Claude Code…</p>}>
          <Status />
        </Suspense>
        <p className="mt-2 text-muted">
          Кнопки «Розібрати» та «Запропонувати» запускають Claude Code на цьому компʼютері. Він
          бачить лише те, що є в AdForge: без файлів, термінала, інтернету й інших підключень.
        </p>
      </Section>

      <Section title="Дані з Meta">
        <p className="text-muted">
          «Знайти нове» та «Креативи» беруть дані через офіційний конектор Meta. Підключи його один
          раз на claude.ai: Settings, Connectors, meta-ads. Потрібен вхід у Facebook з активним
          рекламним кабінетом.
        </p>
        <p className="mt-2 text-muted">
          Сам конектор уміє й змінювати рекламу, тому AdForge дозволяє йому тільки читати. «Знайти
          нове» шукає в бібліотеці реклами, а «Креативи» читають лише той кабінет, який ти там
          вибереш.
        </p>
      </Section>

      <Section title="Замовлення з CRM">
        <p className="text-muted">
          Покупки, які рахує Meta, ще не продажі: частину потім скасовують. Якщо твоя CRM теж
          підключена до claude.ai, «Креативи» рахуватимуть справжні замовлення. Розділ «Звідки
          цифри» внизу тієї сторінки пояснить, що для цього вписати.
        </p>
      </Section>

      <Section title="У розмові">
        <p className="text-muted">
          У теці проєкту сервер уже прописаний: Claude Code запитає дозвіл під час першого запуску.
          Щоб він працював і в інших теках, виконай один раз:
        </p>
        <Snippet text={command} />
        <p className="mt-4 text-muted">Далі пиши звичайними словами:</p>
        <ul className="mt-2 grid gap-1.5">
          {PHRASES.map((phrase) => (
            <li key={phrase}>«{phrase}»</li>
          ))}
        </ul>
      </Section>

      <Section title="Що куди йде">
        <p className="text-muted">
          Картинки, тексти й цифри лежать на цьому компʼютері. До Anthropic вони потрапляють лише
          тоді, коли з ними працює Claude: розбирає рекламу, пропонує ідеї або приносить дані з Meta
          та CRM. Діють умови твоєї підписки.
        </p>
        <p className="mt-2 text-muted">
          У Meta йдуть тільки запити: номери сторінок і країна для «Знайти нове», номер кабінету й
          дати для «Креативів». У CRM іде лише твій запит, а з відповіді застосунок бере мітки,
          кількість замовлень і суми за день: імен і телефонів він не зберігає.
        </p>
        <p className="mt-2 text-muted">
          Застосунок відкритий тільки для цього компʼютера, входу з паролем у ньому ще немає.
        </p>
      </Section>
    </main>
  );
}

async function Status() {
  const { ready, message } = await checkClaude();
  return <p className="font-medium">{ready ? `Готово. ${message}` : message}</p>;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-1.5 text-lg font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

function Snippet({ text }: { text: string }) {
  return (
    <div className="mt-2 flex items-center gap-2 rounded-lg border border-line bg-surface py-2 pr-2 pl-3.5">
      <code className="min-w-0 flex-1 font-mono text-xs leading-relaxed break-all [font-stretch:75%]">
        {text}
      </code>
      <CopyButton compact text={text}>
        Скопіювати
      </CopyButton>
    </div>
  );
}
