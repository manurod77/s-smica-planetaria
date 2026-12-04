import type { Region } from './types';

/**
 * Regiones de exploración. Los rectángulos son aproximaciones geográficas
 * para filtrar y orientar la cámara; no son límites oficiales.
 * bbox = [latMin, latMax, lonMin, lonMax]
 */
export const REGIONS: Region[] = [
  { id: 'global', label: 'Global', bbox: null, focus: { lat: 10, lon: -75, distance: 4.4 } },
  { id: 'sudamerica', label: 'Sudamérica', bbox: [-56, 13, -82, -34], focus: { lat: -18, lon: -64, distance: 2.0 } },
  { id: 'norte-centro', label: 'Norte y Centroamérica', bbox: [7, 72, -170, -52], focus: { lat: 30, lon: -100, distance: 2.1 } },
  { id: 'europa-africa', label: 'Europa y África', bbox: [-36, 72, -20, 52], focus: { lat: 25, lon: 15, distance: 2.2 } },
  { id: 'asia', label: 'Asia', bbox: [-11, 78, 52, 150], focus: { lat: 33, lon: 95, distance: 2.2 } },
  { id: 'pacifico-oeste', label: 'Pacífico occidental y Oceanía', bbox: [-60, 60, 110, -170], focus: { lat: -5, lon: 150, distance: 2.2 } },
  { id: 'cinturon', label: 'Cinturón de Fuego (≤300 km)', bbox: null, focus: { lat: 5, lon: 175, distance: 5.2 } },
];

export function getRegion(id: string): Region {
  return REGIONS.find((r) => r.id === id) ?? REGIONS[0];
}
