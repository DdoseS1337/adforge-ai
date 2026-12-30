import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SCENES } from '@/domain/scenes';
import { runCli } from '@/server/cli';
import { describeProduct, describeScene } from '@/server/describe';
import { addProduct, describeAgain, listProducts, updateProduct } from '@/server/studio';
import { productPhoto } from './fake-comfy';
import { ends, stream } from './fake-connectors';
import { newWorkspace } from './helpers';

vi.mock('@/server/cli', async (original) => ({
  ...(await original<typeof import('@/server/cli')>()),
  runCli: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(runCli).mockReset();
});

const photo = { data: Buffer.from('фото').toString('base64'), mimeType: 'image/jpeg' };
const answer = (text: string) => stream(() => [ends(text)]);

describe('Claude описує товар', () => {
  it('бачить фото, а інструментів не має', async () => {
    answer('```json\n{"phrase":"clear glass bottle","seeThrough":true,"warning":null}\n```');
    expect(await describeProduct(photo)).toEqual({
      phrase: 'clear glass bottle',
      seeThrough: true,
      warning: null,
    });
    const [args, options] = vi.mocked(runCli).mock.calls[0] ?? [];
    expect(args?.[(args?.indexOf('--tools') ?? 0) + 1]).toBe('');
    expect(args).toContain('--strict-mcp-config');
    const sent = JSON.parse(options?.input ?? '');
    expect(sent.message.content[0]).toMatchObject({
      type: 'image',
      source: { type: 'base64', media_type: 'image/jpeg', data: photo.data },
    });
  });

  it.each([
    ['не JSON', 'На фото гарна пляшка'],
    ['опис українською', '{"phrase":"скляна пляшка","seeThrough":true,"warning":null}'],
    ['без потрібного поля', '{"phrase":"glass bottle"}'],
  ])('відповідь не приймає, коли це %s', async (_name, text) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    answer(text);
    await expect(describeProduct(photo)).rejects.toThrow('впиши опис вручну');
    log.mockRestore();
  });
});

describe('опис товару в студії', () => {
  const claude = '{"phrase":"green travel tumbler","seeThrough":true,"warning":"На фото ціна"}';

  it('заповнюється сам', async () => {
    const { id } = await newWorkspace();
    const productId = await addProduct(id, { name: 'Кружка', photo: await productPhoto() });
    answer(claude);
    await describeAgain(id, productId);
    expect(await listProducts(id)).toMatchObject([JSON.parse(claude)]);
  });

  it('не затирає того, що людина вписала, доки Claude дивився', async () => {
    const { id } = await newWorkspace();
    const productId = await addProduct(id, { name: 'Кружка', photo: await productPhoto() });
    answer(claude);
    const reply = vi.mocked(runCli).getMockImplementation();
    vi.mocked(runCli).mockImplementation(async (...call) => {
      await updateProduct(id, productId, { phrase: 'my own words' });
      if (!reply) throw new Error('Claude має відповісти');
      return reply(...call);
    });
    await describeAgain(id, productId);
    expect(await listProducts(id)).toMatchObject([
      { phrase: 'my own words', seeThrough: false, warning: 'На фото ціна' },
    ]);
  });
});

describe('Claude складає сцену', () => {
  it('за побажанням людини', async () => {
    answer(JSON.stringify(SCENES.camp));
    expect(await describeScene('Вечір біля намету')).toEqual(SCENES.camp);
    expect(vi.mocked(runCli).mock.calls[0]?.[1]?.input).toContain('Вечір біля намету');
  });

  it('помилку самого Claude переказує', async () => {
    stream(() => [ends('Credit balance is too low', true)], { code: 1 });
    await expect(describeScene('Вечір біля намету')).rejects.toThrow();
  });
});
