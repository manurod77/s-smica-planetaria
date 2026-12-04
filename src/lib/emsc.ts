import type { Quake } from './types';
import { USGS_LIMIT, type FetchResult } from './usgs';

/** API FDSN del EMSC (SeismicPortal). Responde con CORS abierto. */
const EMSC = 'https://www.seismicportal.eu/fdsnws/event/1/query';

interface EmscFeature {
  properties: {
    unid: string;
    time: string;
    lastupdate: string;
    flynn_region: string;
    lat: number;
    lon: number;
    depth: number; // km positivos (la coordenada Z del GeoJSON viene en convención de elevación: negativa)
    mag: number | null;
    magtype: string | null;
    evtype: string;
    auth: string;
  };
}

const EVTYPE: Record<string, string> = { ke: 'earthquake', se: 'suspected earthquake', ki: 'induced earthquake' };

function titleCase(s: string): string {
  return s.toLowerCase().replace(/(^|[\s,(-])([a-zà-ÿ])/g, (_, a: string, b: string) => a + b.toUpperCase());
}

export async function fetchEmsc(start: number, end: number, minMag: number, signal?: AbortSignal): Promise<FetchResult> {
  const params = new URLSearchParams({
    format: 'json',
    starttime: new Date(start).toISOString().slice(0, 19),
    endtime: new Date(end).toISOString().slice(0, 19),
    minmag: String(minMag),
    orderby: 'time',
    limit: String(USGS_LIMIT),
  });
  const res = await fetch(`${EMSC}?${params.toString()}`, { signal });
  if (!res.ok) throw new Error(`EMSC respondió ${res.status}`);
  const json = (await res.json()) as { features: EmscFeature[] };
  const items = json.features.flatMap((f): Quake[] => {
    const p = f.properties;
    if (p.mag === null || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) return [];
    const time = Date.parse(p.time);
    const url = `https://www.seismicportal.eu/eventdetails.html?unid=${p.unid}`;
    const magType = p.magtype ?? '—';
    return [
      {
        sources: [{ source: 'EMSC', id: p.unid, mag: p.mag, magType, time, lat: p.lat, lon: p.lon, depth: p.depth, url }],
        id: `emsc:${p.unid}`,
        mag: p.mag,
        magType,
        place: titleCase(p.flynn_region),
        time,
        updated: Date.parse(p.lastupdate),
        lat: p.lat,
        lon: p.lon,
        depth: p.depth,
        url,
        type: EVTYPE[p.evtype] ?? `emsc-${p.evtype}`,
        status: 'reviewed' === p.auth ? 'reviewed' : 'preliminary',
        tsunami: false,
        sig: 0,
        felt: null,
        net: p.auth,
      },
    ];
  });
  return { items, start, end, minMag, truncated: json.features.length >= USGS_LIMIT };
}
