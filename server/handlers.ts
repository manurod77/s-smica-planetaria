import type { Quake, SourceRec } from '../src/lib/types';
import { DbConfigError, query, type Row } from './db';
import { ingestRange } from './ingest';

const DAY = 24 * 3600 * 1000;
export const MAX_EVENTS = 30000;

const headers = (cache?: string): HeadersInit => ({
  'content-type': 'application/json; charset=utf-8',
  'access-control-allow-origin': '*',
  ...(cache ? { 'cache-control': cache } : { 'cache-control': 'no-store' }),
});
const json = (body: unknown, status = 200, cache?: string) => new Response(JSON.stringify(body), { status, headers: headers(cache) });
const bad = (msg: string, status = 400) => json({ error: msg }, status);

class ParamError extends Error {}

function num(p: URLSearchParams, k: string, def: number, lo: number, hi: number): number {
  const raw = p.get(k);
  if (raw === null || raw === '') return def;
  const v = Number(raw);
  if (!Number.isFinite(v) || v < lo || v > hi) throw new ParamError(`Parámetro ${k} fuera de rango [${lo}, ${hi}]`);
  return v;
}

/** Acepta milisegundos epoch o fecha ISO (YYYY-MM-DD o completa). */
function time(p: URLSearchParams, k: string, def: number): number {
  const raw = p.get(k);
  if (raw === null || raw === '') return def;
  const v = /^-?\d+$/.test(raw) ? Number(raw) : Date.parse(raw);
  if (!Number.isFinite(v)) throw new ParamError(`Parámetro ${k} no es una fecha válida`);
  return v;
}

function handleError(e: unknown): Response {
  if (e instanceof ParamError) return bad(e.message);
  if (e instanceof DbConfigError) return json({ error: 'Base de datos no configurada' }, 503);
  console.error(e);
  return json({ error: 'Error interno al consultar la base de datos' }, 500);
}

/** Filtro común (tiempo, magnitud, profundidad, caja). Devuelve cláusula WHERE y parámetros. */
function filterSql(p: URLSearchParams, defStartDays: number) {
  const now = Date.now();
  const start = time(p, 'start', now - defStartDays * DAY);
  const end = time(p, 'end', now);
  const minMag = num(p, 'minMag', -2, -2, 10);
  const maxMag = num(p, 'maxMag', 10, -2, 10);
  const minDepth = num(p, 'minDepth', -10, -10, 800);
  const maxDepth = num(p, 'maxDepth', 800, -10, 800);
  const where = ['time >= to_timestamp($1 / 1000.0)', 'time < to_timestamp($2 / 1000.0)', 'mag >= $3', 'mag <= $4', 'depth_km >= $5', 'depth_km <= $6'];
  const params: unknown[] = [start, end, minMag, maxMag, minDepth, maxDepth];
  const bbox = p.get('bbox');
  if (bbox) {
    const b = bbox.split(',').map(Number);
    if (b.length !== 4 || b.some((x) => !Number.isFinite(x))) throw new ParamError('bbox debe ser latMin,latMax,lonMin,lonMax');
    const [la0, la1, lo0, lo1] = b;
    params.push(la0, la1, lo0, lo1);
    where.push('lat >= $7 and lat <= $8');
    // lonMin > lonMax = la caja cruza el antimeridiano
    where.push(lo0 <= lo1 ? 'lon >= $9 and lon <= $10' : '(lon >= $9 or lon <= $10)');
  }
  const type = p.get('type');
  if (type) {
    params.push(type);
    where.push(`type = $${params.length}`);
  }
  return { start, end, minMag, where: where.join(' and '), params };
}

const rowToQuake = (r: Row): Quake => ({
  sources: r.sources as SourceRec[],
  id: String(r.event_key),
  mag: Number(r.mag),
  magType: String(r.mag_type) || '—',
  place: String(r.place) || 'Ubicación no especificada',
  time: Number(r.ms),
  updated: r.upd_ms === null ? Number(r.ms) : Number(r.upd_ms),
  lat: Number(r.lat),
  lon: Number(r.lon),
  depth: Number(r.depth_km),
  url: String(r.url),
  type: String(r.type),
  status: String(r.status),
  tsunami: Boolean(r.tsunami),
  sig: Number(r.sig),
  felt: r.felt === null ? null : Number(r.felt),
  net: String(r.net),
});

/** GET /api/events — eventos en el mismo formato `Quake` que usa el cliente. */
export async function eventsHandler(req: Request): Promise<Response> {
  try {
    const p = new URL(req.url).searchParams;
    const f = filterSql(p, 30);
    const limit = Math.min(num(p, 'limit', MAX_EVENTS, 1, MAX_EVENTS), MAX_EVENTS);
    const rows = await query(
      `select event_key, mag, mag_type, place, lat, lon, depth_km, url, type, status, tsunami, sig, felt, net, sources,
              (extract(epoch from time) * 1000)::float8 as ms,
              (extract(epoch from updated) * 1000)::float8 as upd_ms
         from events where ${f.where}
        order by time desc limit ${limit + 1}`,
      f.params,
    );
    const truncated = rows.length > limit;
    const items = rows.slice(0, limit).map(rowToQuake);
    return json({ items, start: f.start, end: f.end, minMag: f.minMag, truncated }, 200, 'public, s-maxage=60, stale-while-revalidate=300');
  } catch (e) {
    return handleError(e);
  }
}

/** GET /api/stats — agregados por periodo (day|month|year) y por clase de magnitud. */
export async function statsHandler(req: Request): Promise<Response> {
  try {
    const p = new URL(req.url).searchParams;
    const f = filterSql(p, 365);
    const bucket = p.get('bucket') ?? 'month';
    if (!['day', 'month', 'year'].includes(bucket)) throw new ParamError('bucket debe ser day, month o year');
    const series = await query(
      `select (extract(epoch from date_trunc('${bucket}', time at time zone 'UTC')) * 1000)::float8 as t,
              count(*)::int as n,
              max(mag)::float8 as mag_max,
              round(avg(depth_km)::numeric, 1)::float8 as depth_mean,
              (count(*) filter (where mag >= 5))::int as n5,
              (count(*) filter (where mag >= 6))::int as n6,
              (count(*) filter (where mag >= 7))::int as n7
         from events where ${f.where} group by 1 order by 1`,
      f.params,
    );
    const classes = await query(
      `select floor(mag)::int as m, count(*)::int as n from events where ${f.where} group by 1 order by 1`,
      f.params,
    );
    const top = await query(
      `select event_key, mag, place, (extract(epoch from time) * 1000)::float8 as ms
         from events where ${f.where} order by mag desc, time desc limit 10`,
      f.params,
    );
    return json(
      {
        start: f.start,
        end: f.end,
        bucket,
        series: series.map((r) => ({ t: r.t, n: r.n, magMax: r.mag_max, depthMean: r.depth_mean, n5: r.n5, n6: r.n6, n7: r.n7 })),
        classes: classes.map((r) => ({ m: r.m, n: r.n })),
        top: top.map((r) => ({ id: r.event_key, mag: Number(r.mag), place: r.place, time: r.ms })),
      },
      200,
      'public, s-maxage=300, stale-while-revalidate=900',
    );
  } catch (e) {
    return handleError(e);
  }
}

/**
 * Menor umbral de magnitud `t` tal que las ingestas con min_mag ≤ t cubren todo [start, end] sin huecos
 * (tolerancia de 1 min entre ventanas). null si ningún umbral logra cubrir el rango.
 */
export function coverageThreshold(runs: Array<{ a: number; b: number; m: number }>, start: number, end: number): number | null {
  const TOL = 60_000;
  for (const t of [...new Set(runs.map((r) => r.m))].sort((x, y) => x - y)) {
    let reach = start;
    for (const r of runs.filter((x) => x.m <= t).sort((x, y) => x.a - y.a)) {
      if (r.a > reach + TOL) break;
      reach = Math.max(reach, r.b);
      if (reach >= end - TOL) return t;
    }
  }
  return null;
}

/**
 * GET /api/health — estado de la base y cobertura temporal.
 * Con ?start&end agrega `minMagIngested`: menor umbral de magnitud con el que las ingestas cubren todo el rango
 * (null = el rango no está cubierto por completo). Por debajo de ese valor la base puede estar incompleta.
 */
export async function healthHandler(req?: Request): Promise<Response> {
  try {
    const [r] = await query(
      `select count(*)::int as n,
              (extract(epoch from min(time)) * 1000)::float8 as t0,
              (extract(epoch from max(time)) * 1000)::float8 as t1,
              (select (extract(epoch from max(started_at)) * 1000)::float8 from ingest_runs) as last_run
         from events`,
    );
    const body: Record<string, unknown> = { ok: true, events: r.n, from: r.t0, to: r.t1, lastIngest: r.last_run };
    const p = req ? new URL(req.url).searchParams : null;
    if (p && (p.has('start') || p.has('end'))) {
      const start = time(p, 'start', 0);
      const end = time(p, 'end', Date.now());
      const runs = await query(
        `select (extract(epoch from win_start) * 1000)::float8 as a, (extract(epoch from win_end) * 1000)::float8 as b,
                min_mag::float8 as m
           from ingest_runs
          where win_start < to_timestamp($2 / 1000.0) and win_end > to_timestamp($1 / 1000.0)`,
        [start, Math.min(end, Date.now())],
      );
      body.minMagIngested = coverageThreshold(
        runs.map((x) => ({ a: Number(x.a), b: Number(x.b), m: Number(x.m) })),
        start,
        Math.min(end, Date.now()),
      );
    }
    return json(body, 200, p?.has('start') ? 'public, s-maxage=60' : 'public, s-maxage=30');
  } catch (e) {
    if (e instanceof ParamError) return bad(e.message);
    if (e instanceof DbConfigError) return json({ ok: false, error: 'not-configured' }, 503);
    console.error(e);
    return json({ ok: false, error: 'db-error' }, 503);
  }
}

/**
 * GET|POST /api/ingest — ingesta incremental. Requiere `Authorization: Bearer <INGEST_SECRET|CRON_SECRET>`.
 * Parámetros: days (por defecto 2), minMag (2.5), o start/end explícitos. Acotado a 31 días por llamada.
 */
export async function ingestHandler(req: Request): Promise<Response> {
  const secret = process.env.INGEST_SECRET || process.env.CRON_SECRET;
  if (!secret) return json({ error: 'Ingesta deshabilitada: define INGEST_SECRET (o CRON_SECRET)' }, 503);
  if (req.headers.get('authorization') !== `Bearer ${secret}`) return bad('No autorizado', 401);
  try {
    const p = new URL(req.url).searchParams;
    const now = Date.now();
    const days = num(p, 'days', 2, 0.01, 31);
    const end = time(p, 'end', now);
    const start = time(p, 'start', end - days * DAY);
    if (end <= start) throw new ParamError('end debe ser posterior a start');
    if (end - start > 31 * DAY) throw new ParamError('El rango máximo por llamada es de 31 días; use el script db:backfill para cargas históricas');
    const minMag = num(p, 'minMag', 2.5, -2, 9);
    const res = await ingestRange({ start, end, minMag, windowDays: 7 });
    return json({ written: res.written, windows: res.windows });
  } catch (e) {
    return handleError(e);
  }
}
