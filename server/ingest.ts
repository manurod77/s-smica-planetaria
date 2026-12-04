import { fetchCatalog } from '../src/lib/catalog';
import type { Quake } from '../src/lib/types';
import { query } from './db';

const DAY = 24 * 3600 * 1000;
/** Margen en cada borde de ventana para no partir parejas USGS/EMSC (el criterio de unión usa ±30 s). */
const EDGE_MS = 60_000;
const BATCH = 1000;

export interface IngestOptions {
  start: number;
  end: number;
  minMag: number;
  /** tamaño de cada ventana consultada a las fuentes (días) */
  windowDays?: number;
  onWindow?: (info: IngestWindowResult) => void;
}

export interface IngestWindowResult {
  start: number;
  end: number;
  usgs: number;
  emsc: number;
  matched: number;
  written: number;
  truncated: boolean;
  status: Record<string, string>;
}

export interface IngestResult {
  windows: IngestWindowResult[];
  written: number;
}

/** Ventanas consecutivas [a, b) de `windowDays` días. */
export function splitWindows(start: number, end: number, windowDays: number): Array<[number, number]> {
  const step = windowDays * DAY;
  const out: Array<[number, number]> = [];
  for (let a = start; a < end; a += step) out.push([a, Math.min(a + step, end)]);
  return out;
}

const primaryEmscId = (q: Quake) => (q.id.startsWith('emsc:') ? q.id.slice(5) : null);

/**
 * Escribe un lote. Reglas contra duplicados entre ejecuciones:
 *  1. Si un evento fusionado (USGS+EMSC) absorbe un registro EMSC que antes estaba guardado solo,
 *     se borra esa fila previa ('emsc:<unid>').
 *  2. Un evento solo-EMSC no se inserta si otra fila ya contiene ese registro EMSC en `sources`.
 *  3. Mismo event_key → se actualiza (USGS revisa magnitud/estado con el tiempo).
 */
async function writeBatch(items: Quake[]): Promise<number> {
  if (!items.length) return 0;
  const absorbed = items
    .filter((q) => !q.id.startsWith('emsc:'))
    .flatMap((q) => q.sources.filter((s) => s.source === 'EMSC').map((s) => `emsc:${s.id}`));
  if (absorbed.length) await query('delete from events where event_key = any($1::text[])', [absorbed]);

  const rows = await query(
    `insert into events (event_key, time, lat, lon, depth_km, mag, mag_type, place, type, status,
                         tsunami, sig, felt, net, url, updated, sources)
     select t.k, to_timestamp(t.ms / 1000.0), t.lat, t.lon, t.depth, t.mag, t.mt, t.place, t.typ, t.st,
            t.ts, t.sg, t.fl, t.net, t.url,
            case when t.upd is null then null else to_timestamp(t.upd / 1000.0) end,
            t.src::jsonb
       from unnest($1::text[], $2::float8[], $3::float8[], $4::float8[], $5::float8[], $6::float8[],
                   $7::text[], $8::text[], $9::text[], $10::text[], $11::bool[], $12::int[], $13::int[],
                   $14::text[], $15::text[], $16::float8[], $17::text[], $18::text[])
            as t(k, ms, lat, lon, depth, mag, mt, place, typ, st, ts, sg, fl, net, url, upd, src, emsc_only)
      where t.emsc_only = ''
         or not exists (select 1 from events e
                         where e.event_key <> t.k
                           and e.sources @> jsonb_build_array(jsonb_build_object('source', 'EMSC', 'id', t.emsc_only)))
     on conflict (event_key) do update set
       time = excluded.time, lat = excluded.lat, lon = excluded.lon, depth_km = excluded.depth_km,
       mag = excluded.mag, mag_type = excluded.mag_type, place = excluded.place, type = excluded.type,
       status = excluded.status, tsunami = excluded.tsunami, sig = excluded.sig, felt = excluded.felt,
       net = excluded.net, url = excluded.url, updated = excluded.updated, sources = excluded.sources,
       ingested_at = now()
     returning 1 as ok`,
    [
      items.map((q) => q.id),
      items.map((q) => q.time),
      items.map((q) => q.lat),
      items.map((q) => q.lon),
      items.map((q) => q.depth),
      items.map((q) => q.mag),
      items.map((q) => q.magType),
      items.map((q) => q.place),
      items.map((q) => q.type),
      items.map((q) => q.status),
      items.map((q) => q.tsunami),
      items.map((q) => Math.round(q.sig)),
      items.map((q) => q.felt),
      items.map((q) => q.net),
      items.map((q) => q.url),
      items.map((q) => (Number.isFinite(q.updated) ? q.updated : null)),
      items.map((q) => JSON.stringify(q.sources)),
      items.map((q) => primaryEmscId(q) ?? ''),
    ],
  );
  return rows.length;
}

export async function ingestRange(opts: IngestOptions): Promise<IngestResult> {
  const windows: IngestWindowResult[] = [];
  let written = 0;
  for (const [a, b] of splitWindows(opts.start, opts.end, opts.windowDays ?? 7)) {
    const res = await fetchCatalog(a - EDGE_MS, b + EDGE_MS, undefined, opts.minMag);
    // solo se guardan eventos cuyo tiempo cae en [a, b): el margen existe únicamente para emparejar
    const inWin = res.items.filter((q) => q.time >= a && q.time < b);
    let n = 0;
    for (let i = 0; i < inWin.length; i += BATCH) n += await writeBatch(inWin.slice(i, i + BATCH));
    written += n;
    const info: IngestWindowResult = {
      start: a,
      end: b,
      usgs: res.stats.usgs,
      emsc: res.stats.emsc,
      matched: res.stats.matched,
      written: n,
      truncated: res.truncated,
      status: res.status,
    };
    windows.push(info);
    await query(
      `insert into ingest_runs (win_start, win_end, min_mag, n_usgs, n_emsc, n_matched, n_written, truncated, source_status)
       values (to_timestamp($1 / 1000.0), to_timestamp($2 / 1000.0), $3, $4, $5, $6, $7, $8, $9::jsonb)`,
      [a, b, opts.minMag, info.usgs, info.emsc, info.matched, n, info.truncated, JSON.stringify(info.status)],
    );
    opts.onWindow?.(info);
  }
  return { windows, written };
}
