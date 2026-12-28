import { afterEach, expect, it, vi } from 'vitest';
import { GET } from '../api/live';

afterEach(() => vi.unstubAllGlobals());
const ask = (id: string) => GET(new Request(`https://x.test/api/live?event=${id}`));

it('refuses anything that is not an event id', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  expect((await ask('../secret')).status).toBe(400);
  expect(fetch).not.toHaveBeenCalled();
});
it('caches good answers and never caches failures', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ events: [] }));
  const good = await ask('401916371');
  expect([good.status, good.headers.get('Cache-Control')]).toEqual([
    200,
    expect.stringContaining('s-maxage=60'),
  ]);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', async () => new Response('', { status: 500 }));
  const bad = await ask('401916371');
  expect([bad.status, bad.headers.get('Cache-Control')]).toEqual([502, null]);
});
