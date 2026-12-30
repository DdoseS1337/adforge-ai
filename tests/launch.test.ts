import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { crc32 } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { GET } from '@/app/api/[workspace]/pack/route';
import { type LaunchFile, launchPlan, NOTES, packName } from '@/domain/launch';
import type { AdText } from '@/domain/studio';
import { createIdea } from '@/server/ideas';
import { filePath } from '@/server/media';
import { judgeShot, listShots, saveAd } from '@/server/studio';
import { studioIdle } from '@/server/studio-run';
import { newWorkspace, sampleIdea } from './helpers';
import { COMFY, sampleScript, withShots } from './sample-script';
import { fileOf, rowsOf, studio, withComfy } from './studio-kit';

withComfy();

const TEXT: AdText = {
  look: 'calm',
  brand: 'Лісова Кружка',
  headline: 'Кава, що не поспішає',
  price: '790 ₴',
  button: '',
};

const file = (changes: Partial<LaunchFile> = {}): LaunchFile => ({
  id: randomUUID(),
  text: TEXT,
  format: '4x5',
  mime: 'image/jpeg',
  product: 'Термокружка',
  idea: {
    ...{ no: 2, title: 'Замір на балконі', hookText: 'Залили о 8:00.', offer: '', cta: '' },
    terms: null,
  },
  script: null,
  rules: 'none',
  ...changes,
});

/** Читає архів за його змістом у кінці, як це роблять програми. Файли в ньому не стиснуто. */
function unzip(zip: Buffer): Map<string, Buffer> {
  const end = zip.lastIndexOf(Buffer.from('PK\x05\x06'));
  const files = new Map<string, Buffer>();
  let at = zip.readUInt32LE(end + 16);
  for (let left = zip.readUInt16LE(end + 10); left > 0; left--) {
    const [flags, method] = [zip.readUInt16LE(at + 8), zip.readUInt16LE(at + 10)];
    const [sum, size] = [zip.readUInt32LE(at + 16), zip.readUInt32LE(at + 24)];
    const [name, extra] = [zip.readUInt16LE(at + 28), zip.readUInt16LE(at + 30)];
    const start = zip.readUInt32LE(at + 42);
    const from = start + 30 + zip.readUInt16LE(start + 26) + zip.readUInt16LE(start + 28);
    const data = zip.subarray(from, from + size);
    // Без позначки UTF-8 Windows показала б кирилицю в назвах кракозябрами.
    expect({ method, utf8: (flags & 0x800) > 0, sum: crc32(data) }).toEqual({
      method: 0,
      utf8: true,
      sum,
    });
    files.set(zip.toString('utf8', at + 46, at + 46 + name), data);
    at += 46 + name + extra + zip.readUInt16LE(at + 32);
  }
  return files;
}

const ask = (workspace: string, query = '') =>
  GET(new Request(`http://127.0.0.1:3100/${query}`), { params: Promise.resolve({ workspace }) });

async function open(workspace: string, query = '') {
  const response = await ask(workspace, query);
  expect(response.status).toBe(200);
  const zip = Buffer.from(await response.arrayBuffer());
  return { files: unzip(zip), name: response.headers.get('content-disposition') };
}

describe('що лежить в архіві', () => {
  it('готова реклама зверху, чисті кадри в теці, назва оголошення та сама, що й у файла', () => {
    const [ad, clean] = [file(), file({ text: null, mime: 'video/mp4', format: '9x16' })];
    const { paths, notes } = launchPlan([ad, clean], '2026-12-29');
    expect(paths).toEqual([
      `AF-0002_termokruzhka_4x5_${ad.id.slice(0, 4)}.jpg`,
      `Без тексту/AF-0002_termokruzhka_9x16_${clean.id.slice(0, 4)}.mp4`,
    ]);
    expect(notes).toContain('AF-0002 Замір на балконі\r\nГоловний текст: Залили о 8:00.\r\n');
    expect(notes).toContain(
      `${paths[0]}\r\n    Картинка 4:5, напис: Кава, що не поспішає / 790 ₴\r\n`,
    );
    expect(notes).toContain(`${paths[1]}\r\n    Ролик 9:16, без тексту\r\n`);
    expect(notes).not.toContain('Пропозиція');
    expect(notes).toContain('utm_content={{ad.id}}');
  });

  it('ролик за сценарієм лежить зверху і несе власний текст оголошення', () => {
    const ready = { text: null, mime: 'video/mp4', format: '9x16' } as const;
    const script = sampleScript();
    const { paths, notes } = launchPlan([file({ ...ready, script })], '2026-12-29');
    expect(paths[0]).toMatch(/^AF-0002_termokruzhka_9x16_\w{4}\.mp4$/);
    expect(notes).toContain(
      [
        `${paths[0]}`,
        '    Ролик 9:16, 15 с, готовий, без кадрів від ШІ',
        `    Заголовок: ${script.ad.title}`,
        `    Текст: ${script.ad.text}`,
      ].join('\r\n'),
    );
    // Текст ідеї тут лише плутав би: у ролика він свій.
    expect(notes).not.toContain('Головний текст');

    const drawn = withShots({ 1: { make: COMFY } });
    const medical = launchPlan(
      [file({ ...ready, script: drawn, rules: 'medical' }), file()],
      '2026-12-29',
    ).notes;
    expect(medical).toContain('    Ролик 9:16, 15 с, готовий\r\n');
    expect(medical).toMatch(/Текст: .+ 1 290 грн\. Самолікування .+ з лікарем\.\r\n/);
    expect(medical).toContain('Головний текст: Залили о 8:00.');
  });

  it('нагадує умови тесту: коли зупинитися, видно й поза застосунком', () => {
    const { idea } = file();
    if (!idea) throw new Error('Ідеї немає');
    const terms = {
      question: 'Чи продає замір\nкраще за знижку?',
      ...{ target: 250, budget: 2500, currency: 'UAH' },
    };
    const { notes } = launchPlan([file({ idea: { ...idea, terms } })], '2026-12-29');
    expect(notes.replaceAll('\u00a0', ' ')).toContain(
      [
        'Перевіряємо: Чи продає замір краще за знижку?',
        'Бюджет тесту: 2 500 ₴. Готові платити за замовлення до 250 ₴.',
        'Вимкнути раніше: якщо після 750 ₴ не буде жодного замовлення.',
      ].join('\r\n'),
    );
  });

  it('два файли з однаковим хвостом назви не затирають один одного', () => {
    const ids = ['1f3a0001-0000-4000-8000-000000000000', '1f3a0002-0000-4000-8000-000000000000'];
    const twins = ids.map((id) => file({ id }));
    expect(launchPlan([...twins, file()], '2026-12-29').paths.slice(0, 2)).toEqual([
      'AF-0002_termokruzhka_4x5_1f3a0001.jpg',
      'AF-0002_termokruzhka_4x5_1f3a0002.jpg',
    ]);
    // Назви оголошень теж різні, навіть коли один із файлів лежить у теці.
    const [ad, clean] = ids.map((id, i) => file({ id, text: i ? null : TEXT }));
    if (!ad || !clean) throw new Error('Файлів немає');
    expect(launchPlan([ad, clean], '2026-12-29').paths).toEqual([
      'AF-0002_termokruzhka_4x5_1f3a0001.jpg',
      'Без тексту/AF-0002_termokruzhka_4x5_1f3a0002.jpg',
    ]);
  });

  it('архів зветься за ідеєю, а без неї за простором', () => {
    const idea = { no: 2, title: 'Замір на балконі' };
    expect(packName('kruzhky', idea, '2026-12-29')).toBe('AF-0002_zamir-na-balkoni_2026-12-29.zip');
    expect(packName('kruzhky', { ...idea, title: '☕' }, '2026-12-29')).toBe(
      'AF-0002_2026-12-29.zip',
    );
    expect(packName('kruzhky', null, '2026-12-29')).toBe('kruzhky_2026-12-29.zip');
  });
});

describe('архів за адресою', () => {
  it('містить лише прийняте, і кожен файл дорівнює збереженому', async () => {
    const { id, slug, order } = await studio();
    const ideaNo = await createIdea(id, sampleIdea({ hookText: 'Залили о 8:00.' }), {
      adNos: [],
      author: 'person',
    });
    expect((await ask(slug)).status).toBe(404);
    await order({ ideaNo, count: 2 });
    await order();
    await studioIdle(id);
    const shots = await listShots(id);
    const [first, second] = shots.filter(({ idea }) => idea);
    const [other] = shots.filter(({ idea }) => !idea);
    if (!first || !second || !other) throw new Error('Картинок немає');
    await judgeShot(id, first.id, 'accepted', null);
    await judgeShot(id, second.id, 'rejected', 'taste');
    await judgeShot(id, other.id, 'accepted', null);
    const batch = randomUUID();
    const adId = await saveAd(id, { batch, parentId: first.id, text: TEXT });

    const named = (shot: string) => `AF-0001_termokruzhka_4x5_${shot.slice(0, 4)}`;
    const pack = await open(slug, `?idea=${ideaNo}`);
    expect(pack.name).toMatch(/filename="AF-0001_zamir-na-balkoni_\d{4}-\d\d-\d\d\.zip"$/);
    expect([...pack.files.keys()]).toEqual([
      NOTES,
      `${named(adId)}.jpg`,
      `Без тексту/${named(first.id)}.png`,
    ]);
    const sha256Of = new Map((await rowsOf(id)).map((row) => [row.id, row.sha256]));
    const stored = await fileOf(id, sha256Of.get(adId));
    expect(pack.files.get(`${named(adId)}.jpg`)?.equals(stored)).toBe(true);

    expect((await open(slug, '?idea=none')).files.size).toBe(2);
    expect((await open(slug)).files.size).toBe(4);
    expect((await ask(slug, '?idea=7')).status).toBe(404);
    expect((await ask(slug, '?idea=усе')).status).toBe(404);
    expect((await ask((await newWorkspace()).slug)).status).toBe(404);
    expect((await ask('nemaie-takoho')).status).toBe(404);

    // Краще жодного архіву, ніж архів без файла, про який ніхто не скаже.
    await rm(filePath(id, sha256Of.get(first.id) ?? '', 'original'));
    expect((await ask(slug, `?idea=${ideaNo}`)).status).toBe(404);
  });
});
