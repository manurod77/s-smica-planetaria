// GENERADO por scripts/build-api.mjs a partir de server/ — no editar a mano.

// server/entries/hazards.ts
var GDACS = "https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH";
var DAY = 24 * 3600 * 1e3;
var ymd = (t) => new Date(t).toISOString().slice(0, 10);
var headers = (cache) => ({
  "content-type": "application/json; charset=utf-8",
  "access-control-allow-origin": "*",
  "cache-control": cache
});
var hazards_default = {
  async fetch(request) {
    const url = new URL(request.url);
    const days = Math.min(90, Math.max(1, Number(url.searchParams.get("days")) || 30));
    const now = Date.now();
    const features = [];
    try {
      for (let page = 1; page <= 4; page++) {
        const q = new URLSearchParams({
          eventlist: "TC;FL;DR;VO;WF",
          alertlevel: "Green;Orange;Red",
          fromdate: ymd(now - days * DAY),
          todate: ymd(now),
          pageSize: "100",
          pageNumber: String(page)
        });
        const res = await fetch(`${GDACS}?${q.toString().replace(/%3B/g, ";")}`, {
          headers: { accept: "application/json" },
          signal: AbortSignal.timeout(15e3)
        });
        if (!res.ok) throw new Error(`GDACS respondi\xF3 ${res.status}`);
        const body = await res.json();
        const got = body.features ?? [];
        features.push(...got);
        if (got.length < 100) break;
      }
      return new Response(JSON.stringify({ type: "FeatureCollection", features, fetchedAt: now }), {
        status: 200,
        headers: headers("public, s-maxage=900, stale-while-revalidate=3600")
      });
    } catch (e) {
      console.error(e);
      return new Response(JSON.stringify({ error: "No se pudo consultar GDACS" }), { status: 502, headers: headers("no-store") });
    }
  }
};
export {
  hazards_default as default
};
