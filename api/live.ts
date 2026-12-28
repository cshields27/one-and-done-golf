// Vercel function. Cached at the edge for a minute, so many phones cost ESPN one request.
import { type EspnResponse, espnUrl, readBoard } from '../src/domain/espn.js';

export async function GET(request: Request): Promise<Response> {
  const id = new URL(request.url).searchParams.get('event') ?? '';
  if (!/^\d{6,12}$/.test(id)) return Response.json({ error: 'Unknown event.' }, { status: 400 });
  try {
    const r = await fetch(espnUrl(id), { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`ESPN answered ${r.status}`);
    const board = readBoard((await r.json()) as EspnResponse);
    return Response.json(board, {
      headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' },
    });
  } catch (e) {
    console.error(e);
    return Response.json({ error: 'Live scores are not available right now.' }, { status: 502 });
  }
}
