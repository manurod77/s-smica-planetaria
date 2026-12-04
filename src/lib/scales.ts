import { Color } from 'three';

/**
 * Codificación visual (tres variables distintas, tres canales distintos):
 *  - Magnitud  -> tamaño del marcador
 *  - Profundidad -> color (tonos cálidos someros, fríos profundos)
 *  - Recencia  -> brillo del marcador (codificación complementaria; NO es intensidad sísmica)
 */

export const MAG_RANGE: [number, number] = [-2, 9];
export const DEPTH_RANGE: [number, number] = [-10, 700];

export function magRadius(mag: number): number {
  return 0.0035 * Math.pow(1.38, Math.max(mag, 0));
}

const DEPTH_STOPS: { d: number; c: Color }[] = [
  { d: 0, c: new Color('#ffd166') },
  { d: 35, c: new Color('#ff8a3d') },
  { d: 70, c: new Color('#ef476f') },
  { d: 150, c: new Color('#b5179e') },
  { d: 300, c: new Color('#5b6cff') },
  { d: 700, c: new Color('#2ec4ff') },
];

export function depthColor(depthKm: number, out = new Color()): Color {
  const d = Math.min(Math.max(depthKm, 0), 700);
  for (let i = 0; i < DEPTH_STOPS.length - 1; i++) {
    const a = DEPTH_STOPS[i];
    const b = DEPTH_STOPS[i + 1];
    if (d <= b.d) {
      const t = (d - a.d) / (b.d - a.d);
      return out.copy(a.c).lerp(b.c, t);
    }
  }
  return out.copy(DEPTH_STOPS[DEPTH_STOPS.length - 1].c);
}

export const DEPTH_LEGEND = [
  { label: '0–35', depth: 10 },
  { label: '35–70', depth: 50 },
  { label: '70–150', depth: 100 },
  { label: '150–300', depth: 220 },
  { label: '>300', depth: 500 },
];

/** Factor de brillo 0.35–1 según antigüedad dentro de la ventana mostrada. */
export function recencyBrightness(time: number, now: number, windowMs: number): number {
  const age = Math.min(Math.max(now - time, 0), windowMs);
  return 1 - 0.65 * (age / windowMs);
}

export function formatUtc(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} UTC`;
}

export function formatAgo(ms: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return `hace ${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 48) return `hace ${h} h`;
  return `hace ${Math.round(h / 24)} d`;
}
