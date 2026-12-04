import type { PresetKey, Quake } from './types';

/** API oficial FDSN del USGS Earthquake Hazards Program. */
const FDSN = 'https://earthquake.usgs.gov/fdsnws/event/1/query';
export const USGS_LIMIT = 20000;
const DAY = 24 * 3600 * 1000;

export const PRESETS: Record<Exclude<PresetKey, 'custom'>, { label: string; ms: number }> = {
  '24h': { label: '24 horas', ms: DAY },
  '7d': { label: '7 días', ms: 7 * DAY },
  '30d': { label: '30 días', ms: 30 * DAY },
};

/**
 * Magnitud mínima consultada según la duración del rango, para no superar el
 * límite de 20 000 eventos por consulta del USGS.
 */
export function minMagForSpan(ms: number): number {
  if (ms <= 1.01 * DAY) return -2;
  if (ms <= 8 * DAY) return 1;
  if (ms <= 32 * DAY) return 2.5;
  if (ms <= 400 * DAY) return 4.5;
  return 5.5;
}

export interface FetchResult {
  items: Quake[];
  start: number;
  end: number;
  minMag: number;
  truncated: boolean;
}

interface UsgsFeature {
  id: string;
  properties: {
    mag: number | null;
    magType: string | null;
    place: string | null;
    time: number;
    updated: number;
    url: string;
    type: string;
    status: string;
    tsunami: number;
    sig: number | null;
    felt: number | null;
    net: string;
  };
  geometry: { coordinates: [number, number, number] };
}

export async function fetchQuakes(
  start: number,
  end: number,
  signal?: AbortSignal,
  minMagOverride?: number,
): Promise<FetchResult> {
  const minMag = minMagOverride ?? minMagForSpan(end - start);
  const params = new URLSearchParams({
    format: 'geojson',
    starttime: new Date(start).toISOString(),
    endtime: new Date(end).toISOString(),
    minmagnitude: String(minMag),
    orderby: 'time',
    limit: String(USGS_LIMIT),
  });
  const res = await fetch(`${FDSN}?${params.toString()}`, { signal });
  if (!res.ok) throw new Error(`USGS respondió ${res.status}`);
  const json = (await res.json()) as { features: UsgsFeature[] };
  const items = json.features.flatMap((f): Quake[] => {
    const p = f.properties;
    const [lon, lat, depth] = f.geometry.coordinates;
    if (p.mag === null || !Number.isFinite(lat) || !Number.isFinite(lon)) return [];
    return [
      {
        sources: [
          {
            source: 'USGS',
            id: f.id,
            mag: p.mag,
            magType: p.magType ?? '—',
            time: p.time,
            lat,
            lon,
            depth: Number.isFinite(depth) ? depth : 0,
            url: p.url,
          },
        ],
        id: f.id,
        mag: p.mag,
        magType: p.magType ?? '—',
        place: p.place ?? 'Ubicación no especificada',
        time: p.time,
        updated: p.updated,
        lat,
        lon,
        depth: Number.isFinite(depth) ? depth : 0,
        url: p.url,
        type: p.type,
        status: p.status,
        tsunami: p.tsunami === 1,
        sig: p.sig ?? 0,
        felt: p.felt,
        net: p.net,
      },
    ];
  });
  return { items, start, end, minMag, truncated: json.features.length >= USGS_LIMIT };
}
