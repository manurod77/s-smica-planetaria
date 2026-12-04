import type { Quake, SourceKey, SourceStatus } from './types';
import { fetchQuakes, minMagForSpan, type FetchResult } from './usgs';
import { fetchEmsc } from './emsc';

/**
 * Criterios de coincidencia entre catálogos (RAZONADO, ajustables; ver README):
 * mismo evento si difiere ≤ 30 s en tiempo origen, ≤ 100 km en epicentro y ≤ 0.8 en magnitud.
 */
export const MATCH = { dtMs: 30_000, distKm: 100, dMag: 0.8 };

const DEG = Math.PI / 180;
function distKm(la1: number, lo1: number, la2: number, lo2: number): number {
  const dLa = (la2 - la1) * DEG;
  const dLo = (lo2 - lo1) * DEG;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(la1 * DEG) * Math.cos(la2 * DEG) * Math.sin(dLo / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface MergeStats {
  usgs: number;
  emsc: number;
  matched: number;
}

/** Normaliza y fusiona: cada evento coincidente aparece una vez, con ambos registros en `sources`. */
export function mergeCatalogs(usgs: Quake[], emsc: Quake[]): { items: Quake[]; stats: MergeStats } {
  const sorted = [...emsc].sort((a, b) => a.time - b.time);
  const used = new Uint8Array(sorted.length);
  // primer índice con time >= t
  const lowerBound = (t: number) => {
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid].time < t) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };

  let matched = 0;
  const merged: Quake[] = usgs.map((u) => {
    let best = -1;
    let bestScore = Infinity;
    for (let i = lowerBound(u.time - MATCH.dtMs); i < sorted.length && sorted[i].time <= u.time + MATCH.dtMs; i++) {
      if (used[i]) continue;
      const e = sorted[i];
      if (Math.abs(e.mag - u.mag) > MATCH.dMag) continue;
      const d = distKm(u.lat, u.lon, e.lat, e.lon);
      if (d > MATCH.distKm) continue;
      const score = Math.abs(e.time - u.time) / MATCH.dtMs + d / MATCH.distKm;
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    }
    if (best < 0) return u;
    used[best] = 1;
    matched++;
    return { ...u, sources: [...u.sources, ...sorted[best].sources] };
  });
  const onlyEmsc = sorted.filter((_, i) => !used[i]);
  return { items: [...merged, ...onlyEmsc], stats: { usgs: usgs.length, emsc: emsc.length, matched } };
}

export interface CatalogResult extends FetchResult {
  status: Record<SourceKey, SourceStatus>;
  stats: MergeStats;
  /** 'live' = APIs públicas en vivo (por omisión); 'history' = base histórica propia */
  origin?: 'live' | 'history';
}

/** Consulta ambas fuentes en paralelo; si una falla se informa y se continúa con la otra. */
export async function fetchCatalog(start: number, end: number, signal?: AbortSignal, minMagOverride?: number): Promise<CatalogResult> {
  // Modo demostración: instantánea estática (snapshot.json) en vez de las APIs en vivo.
  if (import.meta.env?.VITE_SNAPSHOT) {
    const res = await fetch('./snapshot.json', { signal });
    const all = (await res.json()) as Quake[];
    const minMag = minMagOverride ?? minMagForSpan(end - start);
    const items = all.filter((q) => q.time >= start && q.time < end && q.mag >= minMag);
    const usgs = items.filter((q) => hasSource(q, 'USGS')).length;
    return {
      items, start, end, minMag, truncated: false,
      status: { USGS: 'ok', EMSC: 'ok' },
      stats: { usgs, emsc: items.filter((q) => hasSource(q, 'EMSC')).length, matched: items.filter((q) => q.sources.length > 1).length },
    };
  }
  const minMag = minMagOverride ?? minMagForSpan(end - start);
  const [u, e] = await Promise.allSettled([fetchQuakes(start, end, signal, minMag), fetchEmsc(start, end, minMag, signal)]);
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  if (u.status === 'rejected' && e.status === 'rejected') throw u.reason;
  const usgs = u.status === 'fulfilled' ? u.value : null;
  const emsc = e.status === 'fulfilled' ? e.value : null;
  const { items, stats } = mergeCatalogs(usgs?.items ?? [], emsc?.items ?? []);
  return {
    items,
    start,
    end,
    minMag,
    truncated: Boolean(usgs?.truncated || emsc?.truncated),
    status: { USGS: usgs ? 'ok' : 'error', EMSC: emsc ? 'ok' : 'error' },
    stats,
  };
}

export const hasSource = (q: Quake, s: SourceKey) => q.sources.some((r) => r.source === s);
