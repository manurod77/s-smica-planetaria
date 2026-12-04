/**
 * Capas de crisis humana basadas en fuentes publicadas:
 *  - Brotes: avisos de la OMS (Disease Outbreak News). La OMS no publica coordenadas: el marcador va en el centro del país
 *    que nombra el título del aviso (aproximación propia).
 *  - Centrales nucleares: GeoNuclearData (ODbL 1.0), derivada del IAEA PRIS y de la WNA. Son instalaciones, no una medida de riesgo.
 */
import countries from '../data/countries.json';
import nuclear from '../data/nuclear.json';

const CENTROIDS = countries as unknown as Record<string, [number, number]>;
const DAY = 24 * 3600 * 1000;

/** Nombre usado por la OMS → nombre en Natural Earth. */
const ALIAS: Record<string, string> = {
  'united states of america': 'United States of America',
  'democratic republic of the congo': 'Dem. Rep. Congo',
  'republic of the congo': 'Congo',
  'syrian arab republic': 'Syria',
  'the russian federation': 'Russia',
  'russian federation': 'Russia',
  'kingdom of saudi arabia': 'Saudi Arabia',
  'united republic of tanzania': 'Tanzania',
  'viet nam': 'Vietnam',
  "lao people's democratic republic": 'Laos',
  'republic of korea': 'South Korea',
  "democratic people's republic of korea": 'North Korea',
  'republic of moldova': 'Moldova',
  'iran (islamic republic of)': 'Iran',
  'türkiye': 'Turkey',
  'united kingdom of great britain and northern ireland': 'United Kingdom',
  'the united kingdom': 'United Kingdom',
  'bolivia (plurinational state of)': 'Bolivia',
  'venezuela (bolivarian republic of)': 'Venezuela',
  "côte d'ivoire": "Côte d'Ivoire",
  'czech republic': 'Czechia',
  'bosnia and herzegovina': 'Bosnia and Herz.',
  'south sudan': 'S. Sudan',
  'central african republic': 'Central African Rep.',
  'dominican republic': 'Dominican Rep.',
  'equatorial guinea': 'Eq. Guinea',
};

export interface Outbreak {
  id: string;
  disease: string;
  country: string;
  lat: number;
  lon: number;
  date: number;
  url: string;
  title: string;
}

function resolveCountry(raw: string): string | null {
  const k = raw.trim().replace(/\.$/, '').toLowerCase();
  if (ALIAS[k]) return ALIAS[k];
  const hit = Object.keys(CENTROIDS).find((n) => n.toLowerCase() === k);
  return hit ?? null;
}

/** Separa "Enfermedad – País, País y País" y devuelve enfermedad y países reconocidos. */
export function parseTitle(title: string): { disease: string; countries: string[] } | null {
  const byDash = title.split(/\s*[-–—]\s+|[-–—](?=\s*[A-Z])/);
  let disease: string;
  let tail: string;
  if (byDash.length >= 2) {
    disease = byDash[0].trim().replace(/,$/, '');
    tail = byDash.slice(1).join(' – ');
  } else {
    const i = title.indexOf(',');
    if (i < 0) return null;
    disease = title.slice(0, i).trim();
    tail = title.slice(i + 1);
  }
  const parts = tail
    .replace(/\s&\s|\sand\s/g, ',')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  const found: string[] = [];
  for (const part of parts) {
    const c = resolveCountry(part);
    if (c && !found.includes(c)) found.push(c);
  }
  return found.length ? { disease, countries: found } : null;
}

/** Un marcador por enfermedad y país (el aviso más reciente), de los últimos `days` días. Se omiten avisos globales o sin país. */
export function parseOutbreaks(json: any, days = 180, now = Date.now()): Outbreak[] {
  const out = new Map<string, Outbreak>();
  for (const it of json?.value ?? []) {
    const title = String(it?.Title ?? '');
    const date = Date.parse(it?.PublicationDate);
    if (!Number.isFinite(date) || now - date > days * DAY) continue;
    const p = parseTitle(title);
    if (!p) continue;
    for (const c of p.countries) {
      const [lat, lon] = CENTROIDS[c];
      const key = `${p.disease.toLowerCase()}|${c}`;
      const prev = out.get(key);
      if (prev && prev.date >= date) continue;
      out.set(key, {
        id: `DON-${it.DonId || key}-${c}`,
        disease: p.disease,
        country: c,
        lat,
        lon,
        date,
        url: `https://www.who.int/emergencies/disease-outbreak-news/item${it.ItemDefaultUrl ?? ''}`,
        title,
      });
    }
  }
  return [...out.values()].sort((a, b) => b.date - a.date);
}

export async function fetchOutbreaks(signal?: AbortSignal): Promise<Outbreak[]> {
  const res = await fetch('/api/outbreaks', { signal });
  if (!res.ok) throw new Error(`outbreaks ${res.status}`);
  return parseOutbreaks(await res.json());
}

export type NuclearStatus = 'Operational' | 'Under Construction' | 'Suspended Operation';
export interface NuclearPlant {
  id: number;
  name: string;
  lat: number;
  lon: number;
  country: string;
  status: NuclearStatus;
  type: string | null;
  mwe: number | null;
  iaea: number | null;
}
export const NUCLEAR_PLANTS = nuclear as NuclearPlant[];
export const NUCLEAR_LABEL: Record<NuclearStatus, string> = {
  Operational: 'En operación',
  'Under Construction': 'En construcción',
  'Suspended Operation': 'Operación suspendida',
};
export const NUCLEAR_COLOR: Record<NuclearStatus, string> = { Operational: '#e8d44d', 'Under Construction': '#4fc3f7', 'Suspended Operation': '#9a9a9a' };
export const OUTBREAK_COLOR = '#c77dff';
export const NUCLEAR_SOURCE = { name: 'GeoNuclearData (IAEA PRIS / WNA), ODbL 1.0', url: 'https://github.com/cristianst85/GeoNuclearData' };
export const OUTBREAK_SOURCE = { name: 'OMS · Disease Outbreak News', url: 'https://www.who.int/emergencies/disease-outbreak-news' };
