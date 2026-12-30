import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { beforeAll, describe, expect, it } from 'vitest';
import { POST } from '@/app/mcp/route';
import { groupOf, isRunning, otherGoal, tiredness } from '@/domain/results';
import { addDays, today } from '@/domain/time';
import { isLate, stageOf } from '@/domain/trial';
import { createAd, listAds, saveAnalysis, updateAd } from '@/server/ads';
import { listAccounts, loadCreatives } from '@/server/creatives';
import { createIdea, listIdeas } from '@/server/ideas';
import { listOtherOrders } from '@/server/orders';
import type { Workspace } from '@/server/schema';
import { readBrief } from '@/server/scripts';
import { listProducts, listShots } from '@/server/studio';
import { loadTrials } from '@/server/trials';
import { DEMO } from '../demo/demo';
import { addOrders, addResults } from '../demo/results';
import { addScripts } from '../demo/scripts';
import { addStudio } from '../demo/studio';
import { addTrial } from '../demo/trial';
import { newWorkspace, sampleIdea } from './helpers';

const ago = (days: number | undefined) => (days === undefined ? null : addDays(today(), -days));

let workspace: Workspace;

/** Кладе на дошку рекламу демо з розбором, але без картинок: тут вони не потрібні. */
async function addAds(workspaceId: string, files: string[]) {
  for (const file of files) {
    const ad = DEMO.ads.find((item) => item.file === file);
    if (!ad?.analysis) throw new Error(`У демо немає реклами ${file} з розбором`);
    const { no } = await createAd(workspaceId, { startedAt: ago(ad.startedDaysAgo) });
    await saveAnalysis(workspaceId, no, ad.analysis, 'claude');
    await updateAd(workspaceId, no, { endedAt: ago(ad.endedDaysAgo) });
  }
}

beforeAll(async () => {
  workspace = await newWorkspace('Демо');
  await addAds(
    workspace.id,
    DEMO.account.results.map(({ file }) => file),
  );
  await addResults(workspace.id);
  await addOrders(workspace.id);
});

describe('Вигадані результати в демо', () => {
  it('показують різні висновки', async () => {
    const [account] = await listAccounts(workspace.id);
    if (!account) throw new Error('Кабінету немає');
    const creatives = await loadCreatives(workspace.id, account);
    const shown = creatives.map((creative) => ({
      name: creative.ads[0]?.name,
      group: groupOf(creative, account.targetCost),
      running: isRunning(creative),
      tired: tiredness(creative.periods) !== null,
      goal: otherGoal(creative),
    }));
    expect(shown).toEqual([
      { name: 'Нові кольори, стрічка', group: 'works', running: true, tired: true, goal: null },
      { name: 'Тепло в лісі', group: 'lost', running: false, tired: false, goal: 'кліки' },
      { name: 'Знижка до неділі', group: 'stop', running: true, tired: false, goal: null },
    ]);
  });

  it('міряють замовленнями з вигаданої CRM', async () => {
    const [account] = await listAccounts(workspace.id);
    if (!account) throw new Error('Кабінету немає');
    for (const { by, periods } of await loadCreatives(workspace.id, account)) {
      expect(by).toBe('orders');
      expect(periods.life.orders + periods.life.cancelled).toBe(periods.life.purchases);
    }
    expect(await listOtherOrders(workspace.id)).toHaveLength(2);
  });

  it('вдруге не додаються', async () => {
    expect(await addResults(workspace.id)).toBe(false);
    expect(await addOrders(workspace.id)).toBe(false);
    expect(await listAccounts(workspace.id)).toHaveLength(1);
    expect(await listAds(workspace.id)).toHaveLength(3);
  });

  it('Claude бачить ті самі висновки через get_results', async () => {
    const client = new Client({ name: 'test', version: '1.0.0' });
    await client.connect(
      new StreamableHTTPClientTransport(new URL('http://127.0.0.1:3100/mcp'), {
        fetch: (url, init) => POST(new Request(url, init)),
      }),
    );
    const { content } = await client.callTool({
      name: 'get_results',
      arguments: { workspace: workspace.slug, limit: 2 },
    });
    await client.close();
    const text = (content as { text: string }[]).map((block) => block.text).join('\n');
    expect(text).toContain('Замовлення з CRM, скасованих серед них немає.');
    expect(text).toContain('Готові платити за одне замовлення: 250');
    expect(text).toContain('Показано 2 із 3');
    expect(text).toMatch(/картинка \| Працює \| Ціна замовлення на \d+ % нижча за ціль\./);
    expect(text).toMatch(/за весь час скасовано \d, за Meta \d+ покуп/);
    expect(text).toMatch(/Не окупились \| .+ \| вимкнено \| кампанія збирала кліки, а не покупки/);
  });

  it('один із них тестує ідею: умови записано заздалегідь, а висновок чекає на людину', async () => {
    expect(await addTrial(workspace.id)).toBe(true);
    expect(await addTrial(workspace.id)).toBe(false);
    expect(await listIdeas(workspace.id)).toMatchObject([
      { no: 1, status: 'launched', title: DEMO.trial.idea.title },
    ]);
    const trial = (await loadTrials(workspace.id)).trials.get(1);
    expect(trial?.airing).toMatchObject({ by: 'orders', currency: 'UAH' });
    expect(trial && [stageOf(trial), isLate(trial)]).toEqual(['proposed', false]);
  });
});

it('студія в демо показує всі свої кроки, а вдруге не додається', async () => {
  const { id } = await newWorkspace('Демо студії');
  const idea = sampleIdea({ title: DEMO.studio.mug.idea });
  const ideaNo = await createIdea(id, idea, { adNos: [], author: 'claude' });
  expect(await addStudio(id)).toBe(true);
  expect(await addStudio(id)).toBe(false);

  expect(await listProducts(id)).toMatchObject([
    { name: 'Скляна пляшка', seeThrough: true },
    { name: 'Термокружка «Бір»', seeThrough: false },
  ]);
  const files = await listShots(id);
  const shown = files.map(({ kind, format, verdict, idea: from }) =>
    [kind, format, verdict, from?.no ?? null].join(' '),
  );
  expect(shown).toEqual([
    `ad 4x5 accepted ${ideaNo}`,
    `ad 4x5 accepted ${ideaNo}`,
    `clip 4x5 accepted ${ideaNo}`,
    `tall 9x16 accepted ${ideaNo}`,
    `scene 4x5 accepted ${ideaNo}`,
    `scene 1x1  ${ideaNo}`,
    'scene 4x5  ',
    'scene 1x1 rejected ',
  ]);
  expect(files.slice(0, 2).map(({ mime }) => mime)).toEqual(['video/mp4', 'image/jpeg']);

  // Сценарії спираються на рекламу з дошки, тож без неї не збереглися б.
  await addAds(id, ['l2', 'l3', 't2', 'p1']);
  expect(await addScripts(id)).toBe(true);
  expect(await addScripts(id)).toBe(false);
  const mug = (await listProducts(id)).find(({ name }) => name === DEMO.studio.mug.name);
  const { scripts, photos } = await readBrief(id, mug?.id ?? '');
  expect(photos).toMatchObject([{ label: 'У лісі' }]);
  expect(scripts.map(({ words }) => words.title)).toEqual([
    ...['Що за тінь?', 'Чай і негода', 'Руки зайняті'],
  ]);
  for (const { verdict, problems, evidence } of scripts) {
    expect({ verdict, problems, evidence: evidence.length }).toEqual({
      ...{ verdict: null, problems: [], evidence: 2 },
    });
  }
});
