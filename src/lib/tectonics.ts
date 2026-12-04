import raw from '../data/plates.json';
import { latLonToVec3 } from './geo';

/**
 * Límites de placas: PB2002 (Bird, 2003), en la conversión GeoJSON de
 * fraxen/tectonicplates (Open Data Commons Attribution License).
 *  n = nombre del par de placas, t = 1 si es subducción, r = 1 si pertenece a la
 *  aproximación propia del Cinturón de Fuego (ver README).
 */
export interface Boundary {
  n: string;
  t: 0 | 1;
  r: 0 | 1;
  c: [number, number][]; // [lon, lat]
}

export const BOUNDARIES = raw as unknown as Boundary[];

const DEG = Math.PI / 180;
const MAX_STEP_DEG = 1.5;

/** Posiciones (pares de vértices) para THREE.LineSegments, con subdivisión sobre el arco de círculo máximo. */
export function buildLinePositions(filter: (b: Boundary) => boolean, radius: number): Float32Array {
  const out: number[] = [];
  const a = latLonToVec3(0, 0, 1);
  const b = latLonToVec3(0, 0, 1);
  const p = latLonToVec3(0, 0, 1);
  const pushPoint = (v: { x: number; y: number; z: number }) => out.push(v.x * radius, v.y * radius, v.z * radius);
  for (const bd of BOUNDARIES) {
    if (!filter(bd)) continue;
    for (let i = 0; i < bd.c.length - 1; i++) {
      latLonToVec3(bd.c[i][1], bd.c[i][0], 1, a);
      latLonToVec3(bd.c[i + 1][1], bd.c[i + 1][0], 1, b);
      const ang = Math.acos(Math.min(1, Math.max(-1, a.dot(b))));
      const n = Math.max(1, Math.ceil(ang / (MAX_STEP_DEG * DEG)));
      const sin = Math.sin(ang);
      let prev = a.clone();
      for (let k = 1; k <= n; k++) {
        const t = k / n;
        if (sin < 1e-9) p.copy(b);
        else p.copy(a).multiplyScalar(Math.sin((1 - t) * ang) / sin).addScaledVector(b, Math.sin(t * ang) / sin);
        pushPoint(prev);
        pushPoint(p);
        prev = p.clone();
      }
    }
  }
  return new Float32Array(out);
}

/* ── Proximidad al Cinturón de Fuego (índice en rejilla de 5°) ── */

const CELL = 5;
const COLS = 360 / CELL;
export const RING_RADIUS_KM = 300;
let grid: Map<number, [number, number][]> | null = null;

function cellKey(i: number, j: number) {
  return i * COLS + ((j % COLS) + COLS) % COLS;
}

function buildGrid() {
  grid = new Map();
  for (const bd of BOUNDARIES) {
    if (!bd.r) continue;
    for (let i = 0; i < bd.c.length - 1; i++) {
      const [lo1, la1] = bd.c[i];
      const [lo2, la2] = bd.c[i + 1];
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(la2 - la1), Math.abs(lo2 - lo1)) / 0.5));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const la = la1 + (la2 - la1) * t;
        const lo = lo1 + (lo2 - lo1) * t;
        const key = cellKey(Math.floor((la + 90) / CELL), Math.floor((lo + 180) / CELL));
        const arr = grid.get(key);
        if (arr) arr.push([la, lo]);
        else grid.set(key, [[la, lo]]);
      }
    }
  }
}

function haversineKm(la1: number, lo1: number, la2: number, lo2: number): number {
  const dLa = (la2 - la1) * DEG;
  const dLo = (lo2 - lo1) * DEG;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(la1 * DEG) * Math.cos(la2 * DEG) * Math.sin(dLo / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** ¿El epicentro está a ≤ radiusKm de la aproximación del Cinturón de Fuego? */
export function nearRing(lat: number, lon: number, radiusKm = RING_RADIUS_KM): boolean {
  if (!grid) buildGrid();
  const g = grid!;
  const degLat = radiusKm / 111.2;
  const degLon = Math.min(180, degLat / Math.max(0.05, Math.cos(lat * DEG)));
  const i0 = Math.floor((lat - degLat + 90) / CELL);
  const i1 = Math.floor((lat + degLat + 90) / CELL);
  const j0 = Math.floor((lon - degLon + 180) / CELL);
  const j1 = Math.floor((lon + degLon + 180) / CELL);
  for (let i = i0; i <= i1; i++) {
    if (i < 0 || i >= 180 / CELL) continue;
    for (let j = j0; j <= j1; j++) {
      const pts = g.get(cellKey(i, j));
      if (!pts) continue;
      for (const [la, lo] of pts) if (haversineKm(lat, lon, la, lo) <= radiusKm) return true;
    }
  }
  return false;
}
