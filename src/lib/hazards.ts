/**
 * Desastres naturales activos — fuente: GDACS (ONU / Comisión Europea), vía /api/hazards.
 * Se muestra el nivel de alerta que publica GDACS; la app no calcula riesgo propio.
 */
export type HazardType = 'TC' | 'FL' | 'DR' | 'VO' | 'WF';
export type HazardAlert = 'Green' | 'Orange' | 'Red';

export interface Hazard {
  id: string;
  type: HazardType;
  name: string;
  lat: number;
  lon: number;
  alert: HazardAlert;
  from: number | null;
  to: number | null;
  country: string;
  severity: string;
  report: string;
}

export const HAZARD_LABEL: Record<HazardType, string> = {
  TC: 'Ciclón tropical',
  FL: 'Inundación',
  DR: 'Sequía',
  VO: 'Volcán',
  WF: 'Incendio forestal',
};
export const HAZARD_GLYPH: Record<HazardType, string> = { TC: 'C', FL: 'I', DR: 'S', VO: 'V', WF: 'F' };
export const ALERT_COLOR: Record<HazardAlert, string> = { Green: '#4ec28a', Orange: '#f29b3a', Red: '#e5484d' };
export const ALERT_LABEL: Record<HazardAlert, string> = { Green: 'verde', Orange: 'naranja', Red: 'roja' };
export const HAZARD_SOURCE = { name: 'GDACS (ONU / Comisión Europea)', url: 'https://www.gdacs.org' };

const TYPES = new Set<string>(['TC', 'FL', 'DR', 'VO', 'WF']);
const ALERTS = new Set<string>(['Green', 'Orange', 'Red']);

function firstPoint(g: any): [number, number] | null {
  let c = g?.coordinates;
  while (Array.isArray(c) && Array.isArray(c[0])) c = c[0];
  return Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]) ? [c[0], c[1]] : null;
}

function ms(v: unknown): number | null {
  const t = typeof v === 'string' ? Date.parse(v) : NaN;
  return Number.isFinite(t) ? t : null;
}

/** Convierte el GeoJSON de GDACS; descarta lo que no traiga tipo, alerta y posición válidos. */
export function parseGdacs(json: any): Hazard[] {
  const out = new Map<string, Hazard>();
  for (const f of json?.features ?? []) {
    const p = f?.properties ?? {};
    const type = String(p.eventtype ?? '');
    const alert = String(p.alertlevel ?? '');
    const pt = firstPoint(f?.geometry);
    if (!TYPES.has(type) || !ALERTS.has(alert) || !pt) continue;
    const id = `${type}-${p.eventid}`;
    const sev = p.severitydata?.severitytext ?? '';
    const prev = out.get(id);
    const to = ms(p.todate);
    if (prev && (prev.to ?? 0) >= (to ?? 0)) continue;
    out.set(id, {
      id,
      type: type as HazardType,
      name: String(p.name || p.eventname || HAZARD_LABEL[type as HazardType]),
      lon: pt[0],
      lat: pt[1],
      alert: alert as HazardAlert,
      from: ms(p.fromdate),
      to,
      country: String(p.country ?? ''),
      severity: String(sev),
      report: String(p.url?.report ?? `https://www.gdacs.org/report.aspx?eventid=${p.eventid}&eventtype=${type}`),
    });
  }
  return [...out.values()];
}

export async function fetchHazards(signal?: AbortSignal): Promise<Hazard[]> {
  const res = await fetch('/api/hazards?days=30', { signal });
  if (!res.ok) throw new Error(`hazards ${res.status}`);
  return parseGdacs(await res.json());
}
