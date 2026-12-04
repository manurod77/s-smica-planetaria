/** Proxy de GDACS (ONU/UE): ciclones, inundaciones, sequías, volcanes e incendios de los últimos 30 días. */
const GDACS = 'https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH';
const DAY = 24 * 3600 * 1000;
const ymd = (t: number) => new Date(t).toISOString().slice(0, 10);

const headers = (cache: string): HeadersInit => ({
  'content-type': 'application/json; charset=utf-8',
  'access-control-allow-origin': '*',
  'cache-control': cache,
});

export default {
  async fetch(request: Request) {
    const url = new URL(request.url);
    const days = Math.min(90, Math.max(1, Number(url.searchParams.get('days')) || 30));
    const now = Date.now();
    const features: unknown[] = [];
    try {
      for (let page = 1; page <= 4; page++) {
        const q = new URLSearchParams({
          eventlist: 'TC;FL;DR;VO;WF',
          alertlevel: 'Green;Orange;Red',
          fromdate: ymd(now - days * DAY),
          todate: ymd(now),
          pageSize: '100',
          pageNumber: String(page),
        });
        const res = await fetch(`${GDACS}?${q.toString().replace(/%3B/g, ';')}`, {
          headers: { accept: 'application/json' },
          signal: AbortSignal.timeout(15000),
        });
        if (!res.ok) throw new Error(`GDACS respondió ${res.status}`);
        const body = (await res.json()) as { features?: unknown[] };
        const got = body.features ?? [];
        features.push(...got);
        if (got.length < 100) break;
      }
      return new Response(JSON.stringify({ type: 'FeatureCollection', features, fetchedAt: now }), {
        status: 200,
        headers: headers('public, s-maxage=900, stale-while-revalidate=3600'),
      });
    } catch (e) {
      console.error(e);
      return new Response(JSON.stringify({ error: 'No se pudo consultar GDACS' }), { status: 502, headers: headers('no-store') });
    }
  },
};
