import type { Quake } from './types';
import { latLonToVec3, vec3ToLatLon } from './geo';
import { Vector3 } from 'three';

/**
 * Agrupamiento espacio-temporal tipo ST-DBSCAN: dos eventos son vecinos si están a
 * ≤ epsKm (distancia sobre la esfera) y a ≤ epsMs de diferencia en tiempo origen.
 * Un núcleo requiere al menos minPts vecinos (contándose a sí mismo).
 * Es un método descriptivo de agrupamiento; no identifica causas ni predice.
 */
export interface Cluster {
  id: number;
  members: Quake[]; // ordenados por tiempo
  mainshock: Quake; // mayor magnitud (en empate, el primero)
  t0: number;
  t1: number;
  lat: number;
  lon: number;
  radiusKm: number;
  mMax: number;
  meanDepth: number;
  before: number; // eventos anteriores al de mayor magnitud
  after: number; // eventos posteriores
}

const R_KM = 6371;
const MAX_EVENTS = 30000;

export function findClusters(quakes: Quake[], epsKm: number, epsMs: number, minPts: number): Cluster[] {
  if (quakes.length === 0 || quakes.length > MAX_EVENTS) return [];
  const ev = [...quakes].sort((a, b) => a.time - b.time);
  const n = ev.length;
  const xyz = new Float64Array(n * 3);
  const v = new Vector3();
  ev.forEach((q, i) => {
    latLonToVec3(q.lat, q.lon, 1, v);
    xyz[i * 3] = v.x;
    xyz[i * 3 + 1] = v.y;
    xyz[i * 3 + 2] = v.z;
  });
  const cosEps = Math.cos(epsKm / R_KM);
  const times = ev.map((q) => q.time);

  const lowerBound = (t: number) => {
    let lo = 0;
    let hi = n;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (times[mid] < t) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };

  const neighbors = (i: number): number[] => {
    const out: number[] = [];
    const x = xyz[i * 3];
    const y = xyz[i * 3 + 1];
    const z = xyz[i * 3 + 2];
    for (let j = lowerBound(times[i] - epsMs); j < n && times[j] <= times[i] + epsMs; j++) {
      if (x * xyz[j * 3] + y * xyz[j * 3 + 1] + z * xyz[j * 3 + 2] >= cosEps) out.push(j);
    }
    return out;
  };

  const UNVISITED = -2;
  const NOISE = -1;
  const label = new Int32Array(n).fill(UNVISITED);
  let nextId = 0;
  for (let i = 0; i < n; i++) {
    if (label[i] !== UNVISITED) continue;
    const nb = neighbors(i);
    if (nb.length < minPts) {
      label[i] = NOISE;
      continue;
    }
    const id = nextId++;
    label[i] = id;
    const queue = nb.filter((j) => j !== i);
    for (let qi = 0; qi < queue.length; qi++) {
      const j = queue[qi];
      if (label[j] === NOISE) label[j] = id; // punto de borde
      if (label[j] !== UNVISITED) continue;
      label[j] = id;
      const nb2 = neighbors(j);
      if (nb2.length >= minPts) for (const k of nb2) if (label[k] === UNVISITED || label[k] === NOISE) queue.push(k);
    }
  }

  const groups = new Map<number, number[]>();
  for (let i = 0; i < n; i++) if (label[i] >= 0) (groups.get(label[i]) ?? groups.set(label[i], []).get(label[i])!).push(i);

  const clusters: Cluster[] = [];
  for (const idxs of groups.values()) {
    const members = idxs.map((i) => ev[i]);
    let main = members[0];
    let sx = 0;
    let sy = 0;
    let sz = 0;
    let depthSum = 0;
    for (const i of idxs) {
      sx += xyz[i * 3];
      sy += xyz[i * 3 + 1];
      sz += xyz[i * 3 + 2];
      depthSum += ev[i].depth;
      if (ev[i].mag > main.mag) main = ev[i];
    }
    const c = new Vector3(sx, sy, sz).normalize();
    const { lat, lon } = vec3ToLatLon(c);
    let radius = 0;
    for (const i of idxs) {
      const dot = Math.min(1, c.x * xyz[i * 3] + c.y * xyz[i * 3 + 1] + c.z * xyz[i * 3 + 2]);
      radius = Math.max(radius, Math.acos(dot) * R_KM);
    }
    clusters.push({
      id: 0,
      members,
      mainshock: main,
      t0: members[0].time,
      t1: members[members.length - 1].time,
      lat,
      lon,
      radiusKm: radius,
      mMax: main.mag,
      meanDepth: depthSum / members.length,
      before: members.filter((q) => q.time < main.time).length,
      after: members.filter((q) => q.time > main.time).length,
    });
  }
  clusters.sort((a, b) => b.members.length - a.members.length || b.mMax - a.mMax);
  clusters.forEach((c, i) => (c.id = i));
  return clusters;
}
