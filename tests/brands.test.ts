import { expect, it, vi } from 'vitest';
import { parseSite } from '@/domain/links';
import { addBrand, listBrands, updateBrand } from '@/server/brands';
import { newWorkspace } from './helpers';

/** Сайт, на якому бренд посилається на свій Instagram і Facebook. */
vi.mock('@/server/site', () => ({
  readSite: async () => ({
    ok: true,
    homepage: {
      name: 'Північ',
      description: 'Термоси для гір',
      iconUrls: [],
      socials: {
        instagram: 'https://www.instagram.com/pivnich',
        facebook: 'https://www.facebook.com/pivnich',
      },
    },
    icon: null,
  }),
}));

async function add(workspaceId: string, address: string) {
  const site = parseSite(address);
  if (!site) throw new Error(`Не розібрано: ${address}`);
  return addBrand(workspaceId, site, { kind: 'competitor' });
}

it('сторінку, яку вже знайшли на сайті, вдруге не додає', async () => {
  const { id } = await newWorkspace();
  const { brand } = await add(id, 'pivnich.example');
  expect(brand).toMatchObject({ name: 'Північ', domain: 'pivnich.example' });
  expect(await add(id, 'https://www.instagram.com/pivnich/')).toEqual({ status: 'exists', brand });
  expect(await listBrands(id)).toHaveLength(1);
});

it('сайт доповнює сторінки, які вказала людина, а не стирає їх', async () => {
  const { id } = await newWorkspace();
  await add(id, 'https://www.tiktok.com/@pivnich');
  const { brand } = await add(id, 'https://www.instagram.com/pivnich');
  const change = (domain: string) =>
    updateBrand(id, brand.id, { name: 'Північ', domain, metaPageId: null });

  await change('pivnich.example');
  const [saved] = await listBrands(id);
  expect(saved).toMatchObject({ domain: 'pivnich.example', description: 'Термоси для гір' });
  expect(Object.keys(saved?.socials ?? {}).sort()).toEqual(['facebook', 'instagram', 'tiktok']);

  // Інший сайт означає, що попередній був помилкою: його сторінки більше не потрібні.
  await change('nova.example');
  expect(Object.keys((await listBrands(id))[0]?.socials ?? {}).sort()).toEqual([
    'facebook',
    'instagram',
  ]);
});
