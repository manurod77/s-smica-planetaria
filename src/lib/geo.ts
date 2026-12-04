import { Vector3 } from 'three';

export const GLOBE_RADIUS = 1;
const DEG = Math.PI / 180;

/**
 * Convierte latitud/longitud (grados) a un punto sobre la esfera, con la misma
 * convención de UV que THREE.SphereGeometry y una textura equirrectangular
 * cuyo borde izquierdo es lon = -180°.
 *   x = R cos(lat) cos(lon)
 *   y = R sin(lat)
 *   z = -R cos(lat) sin(lon)
 */
export function latLonToVec3(lat: number, lon: number, radius = GLOBE_RADIUS, out = new Vector3()): Vector3 {
  const la = lat * DEG;
  const lo = lon * DEG;
  return out.set(radius * Math.cos(la) * Math.cos(lo), radius * Math.sin(la), -radius * Math.cos(la) * Math.sin(lo));
}

/** Inversa de latLonToVec3 (el vector no necesita estar normalizado). */
export function vec3ToLatLon(v: Vector3): { lat: number; lon: number } {
  const r = v.length();
  const lat = Math.asin(v.y / r) / DEG;
  const lon = Math.atan2(-v.z, v.x) / DEG;
  return { lat, lon };
}

export function inBBox(lat: number, lon: number, bbox: [number, number, number, number]): boolean {
  const [latMin, latMax, lonMin, lonMax] = bbox;
  if (lat < latMin || lat > latMax) return false;
  if (lonMin <= lonMax) return lon >= lonMin && lon <= lonMax;
  // caja que cruza el antimeridiano
  return lon >= lonMin || lon <= lonMax;
}

export function formatLat(lat: number): string {
  return `${Math.abs(lat).toFixed(3)}° ${lat >= 0 ? 'N' : 'S'}`;
}

export function formatLon(lon: number): string {
  return `${Math.abs(lon).toFixed(3)}° ${lon >= 0 ? 'E' : 'O'}`;
}
