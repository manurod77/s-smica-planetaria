// GENERADO por scripts/build-api.mjs a partir de server/ — no editar a mano.

// server/entries/outbreaks.ts
var WHO = "https://www.who.int/api/news/diseaseoutbreaknews";
var headers = (cache) => ({
  "content-type": "application/json; charset=utf-8",
  "access-control-allow-origin": "*",
  "cache-control": cache
});
var outbreaks_default = {
  async fetch() {
    try {
      const q = new URLSearchParams({
        $orderby: "PublicationDate desc",
        $top: "80",
        $select: "Title,PublicationDate,DonId,ItemDefaultUrl"
      });
      const res = await fetch(`${WHO}?${q.toString()}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(15e3) });
      if (!res.ok) throw new Error(`OMS respondi\xF3 ${res.status}`);
      const body = await res.json();
      return new Response(JSON.stringify({ value: body.value ?? [], fetchedAt: Date.now() }), {
        status: 200,
        headers: headers("public, s-maxage=3600, stale-while-revalidate=86400")
      });
    } catch (e) {
      console.error(e);
      return new Response(JSON.stringify({ error: "No se pudo consultar la OMS" }), { status: 502, headers: headers("no-store") });
    }
  }
};
export {
  outbreaks_default as default
};
