import { describe, expect, it } from 'vitest';
import { GET } from '@/app/api/[workspace]/shot/[id]/route';
import { POST } from '@/app/api/[workspace]/upload/product/route';
import { createIdea } from '@/server/ideas';
import { listProducts } from '@/server/studio';
import { studioIdle } from '@/server/studio-run';
import { productPhoto } from './fake-comfy';
import { newWorkspace, sampleIdea } from './helpers';
import { rowsOf, studio, withComfy } from './studio-kit';

withComfy();

describe('додавання товару зі сторінки', () => {
  const send = async (
    slug: string,
    fields: Record<string, string>,
    { photo = true, origin = 'http://127.0.0.1:3100' } = {},
  ) => {
    const form = new FormData();
    for (const [name, value] of Object.entries(fields)) form.set(name, value);
    if (photo) form.set('photo', new File([await productPhoto()], 'mug.png'));
    const request = new Request('http://127.0.0.1:3100/', {
      method: 'POST',
      body: form,
      headers: { host: '127.0.0.1:3100', origin },
    });
    const response = await POST(request, { params: Promise.resolve({ workspace: slug }) });
    return { status: response.status, ...(await response.json()) };
  };

  it('приймає товар, лише коли людина підтвердила права на фото', async () => {
    const { id, slug } = await newWorkspace();
    expect(await send(slug, { name: 'Кружка' })).toMatchObject({
      status: 400,
      error: 'Підтвердь, що фото твоє, а товар можна рекламувати.',
    });
    expect(await listProducts(id)).toEqual([]);
    const added = await send(slug, { name: ' Кружка ', allowed: 'yes' });
    expect(added.status).toBe(200);
    expect(await listProducts(id)).toMatchObject([{ id: added.id, name: 'Кружка' }]);
  });

  it('каже, чого бракує, а чужому сайту відмовляє', async () => {
    const { id, slug } = await newWorkspace();
    const fields = { name: 'Кружка', allowed: 'yes' };
    expect(await send(slug, fields, { photo: false })).toMatchObject({ status: 400 });
    expect(await send(slug, { ...fields, name: ' ' })).toMatchObject({
      error: 'Впиши назву товару.',
    });
    expect(await send(slug, fields, { origin: 'https://evil.example' })).toMatchObject({
      status: 403,
    });
    expect(await send('nemaie-takoho', fields)).toMatchObject({ status: 404 });
    expect(await listProducts(id)).toEqual([]);
  });
});

describe('файл студії за адресою', () => {
  it('зберігається з кодом ідеї в назві, а чужому простору не віддається', async () => {
    const { id, slug, order } = await studio();
    const ideaNo = await createIdea(id, sampleIdea(), { adNos: [], author: 'person' });
    await order({ ideaNo });
    await studioIdle(id);
    const [shot] = await rowsOf(id);
    const ask = (workspace: string, query = '') =>
      GET(new Request(`http://127.0.0.1:3100/${query}`), {
        params: Promise.resolve({ workspace, id: shot?.id ?? '' }),
      });
    const saved = await ask(slug, '?download');
    expect(saved.headers.get('content-type')).toBe('image/png');
    expect(saved.headers.get('content-disposition')).toBe(
      `attachment; filename="AF-0001_termokruzhka_4x5_${shot?.id.slice(0, 4)}.png"`,
    );
    expect((await ask(slug)).headers.get('content-disposition')).toBeNull();
    expect((await ask(slug, '?small')).headers.get('content-type')).toBe('image/webp');
    expect((await ask((await newWorkspace()).slug)).status).toBe(404);
  });
});
