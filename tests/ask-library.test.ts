import { beforeEach, expect, it, vi } from 'vitest';
import { runCli } from '@/server/cli';
import { askLibrary } from '@/server/library';
import { callsIn, replyWith } from './fake-connectors';
import { libraryAd, libraryAnswer } from './helpers';

vi.mock('@/server/cli', async (original) => ({
  ...(await original<typeof import('@/server/cli')>()),
  runCli: vi.fn(),
}));

const PAGE = '100200300400500';
const OTHER = '100200300400501';
const list = libraryAnswer([libraryAd('900000000000001', '2026-11-09T08:00:00Z')]);

beforeEach(() => {
  vi.mocked(runCli).mockReset();
});

it('питає про активну рекламу кожної сторінки й повертає її за номером сторінки', async () => {
  replyWith(({ input }) => (String(input.page_ids) === PAGE ? list : libraryAnswer([])));

  const found = await askLibrary([PAGE, OTHER], 'UA');
  expect(found.get(PAGE)?.launches).toHaveLength(1);
  expect(found.get(OTHER)).toEqual({ launches: [], complete: true });

  const [, options] = vi.mocked(runCli).mock.lastCall ?? [];
  expect(callsIn(options?.input)).toMatchObject(
    [PAGE, OTHER].map((page) => ({
      tool: 'ads_library_search',
      input: { page_ids: [page], countries: ['UA'], ad_active_status: 'ACTIVE', limit: 50 },
    })),
  );
});

it('пропускає сторінку, про яку Meta промовчала', async () => {
  replyWith(({ input }) => (String(input.page_ids) === PAGE ? list : null));
  expect([...(await askLibrary([PAGE, OTHER], 'UA')).keys()]).toEqual([PAGE]);
});
