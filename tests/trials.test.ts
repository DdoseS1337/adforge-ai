import { beforeEach, describe, expect, it, vi } from 'vitest';
import { adName } from '@/domain/studio';
import { BLANK, stageLabel } from '@/domain/trial';
import { linkAccount } from '@/server/account';
import { jobOf, startJob } from '@/server/claude';
import { listAccounts, loadCreatives, setOwnTarget, setTarget } from '@/server/creatives';
import { linkCrm } from '@/server/crm';
import { inWorkspace } from '@/server/db';
import { createIdea, deleteIdea, listIdeas, updateIdea } from '@/server/ideas';
import { crms, orderDays, trials, type Workspace } from '@/server/schema';
import { judgeShot } from '@/server/studio';
import { decideTrial, loadTrials, markLaunched, saveTerms } from '@/server/trials';
import { findWorkspace } from '@/server/workspaces';
import { ago, answer, cabinet, image, resetCabinet } from './fake-cabinet';
import { replyWith } from './fake-connectors';
import { newWorkspace, sampleIdea } from './helpers';
import { callTool, connect } from './mcp-client';
import { sampleScript } from './sample-script';
import { scripted, withFilms } from './scripts-kit';
import { withComfy } from './studio-kit';

vi.mock('@/server/cli', async (original) => ({
  ...(await original<typeof import('@/server/cli')>()),
  runCli: vi.fn(),
}));
vi.mock('@/server/site', async (original) => ({
  ...(await original<typeof import('@/server/site')>()),
  readAdImage: vi.fn().mockRejectedValue(new Error('Картинки тут не потрібні')),
}));

vi.mock('@/server/film/make', async (original) => ({
  ...(await original<typeof import('@/server/film/make')>()),
  makeFilm: vi.fn(),
}));

const TERMS = { question: 'Чи продає загадка?', target: 10, budget: 100, currency: 'USD' };

let workspace: Workspace;
let ideaNo: number;

async function sync() {
  await startJob(workspace, 'sync', 'http://127.0.0.1:3100');
  await vi.waitFor(() => expect(jobOf(workspace.id)?.status).not.toBe('running'), 10_000);
  const job = jobOf(workspace.id);
  expect(job?.status).toBe('done');
  return job?.message ?? '';
}
const addIdea = (title = 'Що за тінь?') =>
  createIdea(workspace.id, sampleIdea({ title }), { adNos: [], author: 'claude' });
const trialOf = async (no = ideaNo) => (await loadTrials(workspace.id)).trials.get(no);
const statuses = async () =>
  (await listIdeas(workspace.id)).toSorted((a, b) => a.no - b.no).map(({ status }) => status);

/** Оголошення з кодом ідеї: два дні показу за вказані гроші й продажі. */
function air(
  name: string,
  spend: number,
  purchases = 0,
  more: { id?: string; hash?: string } = {},
) {
  const { id = '70009', hash = 'bbb' } = more;
  cabinet.ads.push({
    ...{ id, name, creative: `8${id}` },
    days: { 2: { spend: spend / 2 }, 1: { spend: spend / 2, purchases, revenue: purchases * 40 } },
  });
  cabinet.creatives[`8${id}`] = image(hash);
}

/** Записані умови старшають: ніби це було стільки днів тому. */
const backdate = (days: number) =>
  inWorkspace(workspace.id, (tx) =>
    tx.update(trials).set({ registeredAt: new Date(`${ago(days)}T09:00:00Z`) }),
  );

beforeEach(async () => {
  workspace = await newWorkspace();
  await linkAccount(workspace.id, { id: '500600700800', name: 'Кабінет', currency: 'USD' });
  ideaNo = await addIdea();
  resetCabinet();
  replyWith(answer);
});

describe('запущене оголошення', () => {
  it('упізнається за кодом у назві, і ідея стає запущеною сама', async () => {
    const [waiting, refused] = [await addIdea('Чекає'), await addIdea('Відхилена')];
    await updateIdea(workspace.id, refused, { status: 'rejected' });
    air(`AF-000${ideaNo} | Кружка | 9х16`, 20);
    air(`Копія AF-000${refused}`, 20, 0, { id: '70010', hash: 'ccc' });

    expect(await sync()).toContain('Упізнано за кодом: AF-0001.');
    expect(waiting).toBe(2);
    expect(await statuses()).toEqual(['launched', 'new', 'rejected']);
    const shown = await trialOf();
    expect(shown).toMatchObject({ terms: null, decision: null, elsewhere: [] });
    expect(shown?.airing).toMatchObject({
      ...{ currency: 'USD', by: 'purchases', first: ago(2), until: ago(1) },
      periods: { life: { spend: 20 } },
    });
    // Удруге про те саме не кажемо.
    expect(await sync()).not.toContain('Упізнано');
  });

  it('упізнається й тоді, коли код дописали пізніше', async () => {
    air('Кружка в лісі', 20);
    await sync();
    expect(await trialOf()).toBeUndefined();
    const added = cabinet.ads.at(-1);
    if (added) added.name = `Кружка в лісі AF-000${ideaNo}`;
    expect(await sync()).toContain('Упізнано за кодом: AF-0001.');
    expect((await trialOf())?.airing?.periods.life.spend).toBe(20);
  });

  it('без коду нічого не чіпає', async () => {
    await sync();
    expect(await markLaunched(workspace.id)).toEqual([]);
    expect((await loadTrials(workspace.id)).trials.size).toBe(0);
  });

  it('з кодом ідеї, якої немає, нікому не заважає', async () => {
    air('AF-0777 чужий код', 20);
    expect(await sync()).not.toContain('Упізнано');
    expect(await statuses()).toEqual(['new']);
  });
});

describe('умови тесту', () => {
  it('можна міняти, доки оголошення ніхто не бачив', async () => {
    await saveTerms(workspace.id, ideaNo, TERMS);
    await backdate(5);
    await saveTerms(workspace.id, ideaNo, { ...TERMS, budget: 150 });
    expect((await trialOf())?.terms).toEqual({ ...TERMS, budget: 150, registeredOn: ago(0) });
  });

  it('після показу не міняються', async () => {
    await saveTerms(workspace.id, ideaNo, TERMS);
    await backdate(5);
    air('AF-0001', 20);
    await sync();
    const change = saveTerms(workspace.id, ideaNo, { ...TERMS, target: 50 });
    await expect(change).rejects.toThrow('вже показали людям');
    expect((await trialOf())?.terms?.target).toBe(10);
  });

  it('записані вже після запуску приймаються, а виправити їх можна лише того самого дня', async () => {
    air('AF-0001', 20);
    await sync();
    await saveTerms(workspace.id, ideaNo, { ...TERMS, target: 100 });
    await saveTerms(workspace.id, ideaNo, TERMS);
    await backdate(1);
    const change = saveTerms(workspace.id, ideaNo, { ...TERMS, target: 50 });
    await expect(change).rejects.toThrow('вже показали людям');
  });

  it.each([
    ['бюджет менший за ціну одного продажу', { budget: 5 }, 'На весь тест треба більше'],
    ['кабінету з такою валютою немає', { currency: 'EUR' }, 'підключи кабінет'],
  ])('не записуються, коли %s', async (_, changes, message) => {
    const save = saveTerms(workspace.id, ideaNo, { ...TERMS, ...changes });
    await expect(save).rejects.toThrow(message);
    expect(await trialOf()).toBeUndefined();
  });

  it('не записуються до ідеї, якої немає, і зникають разом із нею', async () => {
    await expect(saveTerms(workspace.id, 77, TERMS)).rejects.toThrow('ідеї вже немає');
    await saveTerms(workspace.id, ideaNo, TERMS);
    await deleteIdea(workspace.id, ideaNo);
    expect((await loadTrials(workspace.id)).trials.size).toBe(0);
  });

  it('стають ціллю для файла й на сторінці «Креативи», доки йому не дали своєї', async () => {
    air('AF-0001', 20);
    await sync();
    await saveTerms(workspace.id, ideaNo, TERMS);
    const goals = async () => {
      const [account] = await listAccounts(workspace.id);
      const files = account ? await loadCreatives(workspace.id, account) : [];
      return files.map(({ ads: [ad], trialTarget, ownTarget, card }) => ({
        ...{ name: ad?.name, trialTarget, ownTarget, no: card.no },
      }));
    };
    const own = (await goals()).find(({ name }) => name === 'AF-0001');
    expect(own).toMatchObject({ trialTarget: 10, ownTarget: null });
    expect((await goals()).filter(({ trialTarget }) => trialTarget !== null)).toHaveLength(1);
    await setOwnTarget(workspace.id, own?.no ?? 0, 7);
    expect((await goals()).find(({ name }) => name === 'AF-0001')?.ownTarget).toBe(7);
  });

  it('починаються з того, чим кабінет живе зараз', async () => {
    expect((await loadTrials(workspace.id)).baselines).toEqual([
      { currency: 'USD', by: 'purchases', usual: null, target: null },
    ]);
    await sync();
    const [account] = await listAccounts(workspace.id);
    await setTarget(workspace.id, account?.id ?? '', 12);
    // За місяць витрачено 30 $ на дві покупки, а давніші дні вже нічого не кажуть про теперішні ціни.
    expect((await loadTrials(workspace.id)).baselines).toEqual([
      { currency: 'USD', by: 'purchases', usual: 15, target: 12 },
    ]);
  });
});

describe('висновок', () => {
  it('записує людина, а поруч лишаються цифри, які вона бачила', async () => {
    await saveTerms(workspace.id, ideaNo, TERMS);
    await backdate(5);
    air('AF-0001', 60, 10);
    await sync();
    await decideTrial(workspace.id, ideaNo, 'works');
    const saved = (await trialOf())?.decision;
    expect(saved).toMatchObject({
      ...{ outcome: 'works', decidedOn: ago(0) },
      facts: { until: ago(1), by: 'purchases', proposed: 'works' },
    });
    expect(saved?.facts.totals).toMatchObject({ spend: 60, purchases: 10 });

    // Кабінет рахує далі, а записане не міняється.
    const [added] = cabinet.ads.filter(({ id }) => id === '70009');
    if (added) added.days[1] = { spend: 530, purchases: 10 };
    await sync();
    const later = await trialOf();
    expect(later?.airing?.periods.life.spend).toBe(560);
    expect(later?.decision?.facts.totals.spend).toBe(60);
    await expect(saveTerms(workspace.id, ideaNo, TERMS)).rejects.toThrow('Висновок уже записано');

    await decideTrial(workspace.id, ideaNo, null);
    expect((await trialOf())?.decision).toBeNull();
    await decideTrial(workspace.id, ideaNo, 'fails');
    expect((await trialOf())?.decision?.facts).toMatchObject({ proposed: 'fails' });
  });

  it('не робиться без умов і доки тест триває', async () => {
    air('AF-0001', 20);
    await sync();
    const decide = () => decideTrial(workspace.id, ideaNo, 'works');
    await expect(decide()).rejects.toThrow('Спершу запиши умови');
    await saveTerms(workspace.id, ideaNo, TERMS);
    await expect(decide()).rejects.toThrow('ще триває');
    expect((await trialOf())?.decision).toBeNull();
  });

  /** Одне оголошення, за міткою якого CRM бачить усі десять учорашніх замовлень. */
  async function airWithOrders(spend: number, cancelled = 0) {
    await linkCrm(workspace.id, {
      ...{ connector: 'Keep CRM', tool: 'run_sql' },
      query: "select json_agg(t) from orders t where day >= '{{since}}'",
    });
    // Інша реклама без замовлень зробила б CRM ненадійною: вона бачила б замало покупок.
    cabinet.ads = [];
    air('AF-0001', spend, 10);
    const label = { source: '', medium: '', campaign: 'zahadka', content: '' };
    cabinet.creatives['870009'] = image('bbb', { url_tags: 'utm_campaign=zahadka' });
    cabinet.orders = [
      { ...label, day: ago(1), currency: 'UAH', orders: 10, cancelled, revenue: 4500 },
    ];
  }

  it('рахується за замовленнями з CRM, коли їх видно', async () => {
    await airWithOrders(60, 1);
    await sync();
    expect((await trialOf())?.airing).toMatchObject({
      by: 'orders',
      periods: { life: { orders: 9, cancelled: 1, purchases: 10 } },
    });
  });

  it('не поспішає, доки CRM не віддала замовлень за останні дні', async () => {
    await saveTerms(workspace.id, ideaNo, TERMS);
    await airWithOrders(40);
    await sync();
    const stage = async () => stageLabel((await trialOf()) ?? BLANK);
    expect(await stage()).toBe('Схоже, працює: підтверди висновок');
    // Учорашні 20 $ уже видно, а замовлень за вчора ще немає: разом це мало б вигляд провалу.
    await inWorkspace(workspace.id, async (tx) => {
      await tx.update(crms).set({ syncedAt: new Date(`${ago(1)}T12:00:00Z`) });
      await tx.delete(orderDays);
    });
    expect(await stage()).toBe('Тест триває');
    expect((await trialOf())?.airing).toMatchObject({
      until: ago(2),
      periods: { life: { spend: 20, orders: 0 } },
    });
  });
});

describe('два кабінети', () => {
  it('у різних валютах не змішуються: у тесті той, для якого записано умови', async () => {
    await linkAccount(workspace.id, { id: '900', name: 'Гривневий', currency: 'UAH' });
    air('AF-0001', 20);
    const dollars = cabinet.ads;
    const hryvnias = [
      { id: '90001', name: 'AF-0001', creative: '80002', days: { 1: { spend: 9 } } },
    ];
    replyWith((call) => {
      const { ad_account_id: from } = call.input;
      if (from) cabinet.ads = from === '900' ? hryvnias : dollars;
      return answer(call);
    });
    await sync();
    // Доки умов немає, показуємо кабінет, де оголошення побачили більше людей.
    expect(await trialOf()).toMatchObject({ airing: { currency: 'USD' }, elsewhere: ['UAH'] });
    await saveTerms(workspace.id, ideaNo, { ...TERMS, currency: 'UAH' });
    expect(await trialOf()).toMatchObject({ airing: { currency: 'UAH' }, elsewhere: ['USD'] });
    expect((await loadTrials(workspace.id)).baselines).toHaveLength(2);
  });
});

describe('ролик за сценарієм', () => {
  withComfy();
  withFilms();

  it('проходить увесь шлях: умови, назва файла, цифри й висновок, який бачить Claude', async () => {
    const { id, slug, productId, read, launch } = await scripted(sampleScript());
    const found = await findWorkspace(slug);
    if (!found) throw new Error('Простору немає');
    workspace = found;
    await linkAccount(id, { id: '500600700800', name: 'Кабінет', currency: 'USD' });
    const { ideaNo: no, film, trial } = await launch();
    expect(trial).toEqual(BLANK);
    if (!no) throw new Error('Сценарій не отримав ідеї');
    await judgeShot(id, film.id, 'accepted', null);
    await saveTerms(id, no, TERMS);
    air(adName({ ideaNo: no, product: 'Термокружка', format: '9x16', id: film.id }), 60, 10);
    await sync();

    const [script] = await read();
    expect(script?.trial.airing?.periods.life).toMatchObject({ spend: 60, purchases: 10 });
    const client = await connect();
    const report = async () => {
      const { text } = await callTool(client, 'get_product', {
        workspace: slug,
        product: productId,
      });
      return text.replaceAll('\u00a0', ' ');
    };
    expect(await report()).toContain(
      'у кабінеті 60 $, 10 покупок по 6 $; готові платити до 10 $; за правилом «Працює», людина ще не підтвердила; ',
    );
    await decideTrial(id, no, 'works');
    expect(await report()).toContain('готові платити до 10 $; висновок людини «Працює»');
    await client.close();
  });
});
