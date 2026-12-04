import type { CatalogResult } from './catalog';
import type { Quake } from './types';

export interface HistoryInfo {
  events: number;
  /** cobertura de la base (ms epoch, UTC) */
  from: number;
  to: number;
}

/** Consulta /api/health; devuelve null si la base no existe, no está configurada o está vacía (p. ej. `vite dev`). */
export async function probeHistory(signal?: AbortSignal): Promise<HistoryInfo | null> {
  try {
    const res = await fetch('/api/health', { signal });
    if (!res.ok) return null;
    const j = (await res.json()) as { ok?: boolean; events?: number; from?: number | null; to?: number | null };
    if (!j.ok || !j.events || j.from == null || j.to == null) return null;
    return { events: j.events, from: j.from, to: j.to };
  } catch {
    return null;
  }
}

/**
 * Eventos desde la base histórica (/api/events), con el mismo formato que `fetchCatalog`.
 * La magnitud mínima efectiva es la mayor entre la pedida y el umbral con el que se ingirió ese rango;
 * si ninguna ingesta toca el rango se lanza un error (el llamador vuelve a las APIs en vivo).
 */
export async function fetchHistory(start: number, end: number, minMagWanted: number, signal?: AbortSignal): Promise<CatalogResult> {
  const hp = new URLSearchParams({ start: String(start), end: String(end) });
  const hr = await fetch(`/api/health?${hp.toString()}`, { signal });
  if (!hr.ok) throw new Error(`Base histórica respondió ${hr.status}`);
  const { minMagIngested } = (await hr.json()) as { minMagIngested?: number | null };
  if (minMagIngested == null) throw new Error('La base histórica no cubre este rango');
  const minMag = Math.max(minMagWanted, minMagIngested);
  const p = new URLSearchParams({ start: String(start), end: String(end), minMag: String(minMag) });
  const res = await fetch(`/api/events?${p.toString()}`, { signal });
  if (!res.ok) throw new Error(`Base histórica respondió ${res.status}`);
  const j = (await res.json()) as { items: Quake[]; truncated: boolean };
  const usgs = j.items.filter((q) => q.sources.some((s) => s.source === 'USGS')).length;
  const emsc = j.items.filter((q) => q.sources.some((s) => s.source === 'EMSC')).length;
  const matched = j.items.filter((q) => q.sources.length > 1).length;
  return {
    items: j.items,
    start,
    end,
    minMag,
    truncated: j.truncated,
    status: { USGS: 'ok', EMSC: 'ok' },
    stats: { usgs, emsc, matched },
    origin: 'history',
  };
}
