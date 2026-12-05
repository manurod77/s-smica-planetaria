// GENERADO por scripts/build-api.mjs a partir de server/ — no editar a mano.

// server/entries/nino12.ts
var NOAA = "https://www.cpc.ncep.noaa.gov/data/indices/sstoi.indices";
var headers = (cache) => ({
  "content-type": "application/json; charset=utf-8",
  "access-control-allow-origin": "*",
  "cache-control": cache
});
var nino12_default = {
  async fetch() {
    try {
      const res = await fetch(NOAA, { signal: AbortSignal.timeout(15e3) });
      if (!res.ok) throw new Error(`NOAA respondi\xF3 ${res.status}`);
      const text = await res.text();
      const rows = text.split("\n").map((l) => l.trim().split(/\s+/).map(Number)).filter((c) => c.length >= 9 && c.every((n) => Number.isFinite(n))).slice(-13).map((c) => ({ year: c[0], month: c[1], sst: c[2], anom: c[3] }));
      return new Response(JSON.stringify({ rows, fetchedAt: Date.now() }), {
        status: 200,
        headers: headers("public, s-maxage=21600, stale-while-revalidate=86400")
      });
    } catch (e) {
      console.error(e);
      return new Response(JSON.stringify({ error: "No se pudo consultar NOAA" }), { status: 502, headers: headers("no-store") });
    }
  }
};
export {
  nino12_default as default
};
