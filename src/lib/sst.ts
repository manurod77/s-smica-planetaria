import { CanvasTexture, LinearFilter, SRGBColorSpace } from 'three';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import landTopo from 'world-atlas/land-110m.json';
import meta from '../data/sstMeta.json';

/**
 * Anomalía mensual de temperatura superficial del mar, NOAA ERSSTv5 (rejilla de 2°, ene 1982 → oct 2026).
 * Archivo public/sst/ssta.bin: Int8 [mes][lat][lon], unidades de 0,1 °C; -128 = sin dato (tierra/hielo).
 * Anomalía respecto de la climatología de NOAA.
 */
export const SST_SOURCE = 'NOAA NCEI ERSSTv5 (ERDDAP)';
export const SST_RANGE = 3; // °C a cada lado en la escala de color

const MISSING = -128;
let cache: Promise<Int8Array> | null = null;

export function loadSst(): Promise<Int8Array> {
  if (!cache) {
    const base = (import.meta.env?.BASE_URL as string | undefined) ?? '/';
    cache = fetch(`${base}sst/ssta.bin`)
      .then((r) => {
        if (!r.ok) throw new Error(`sst ${r.status}`);
        return r.arrayBuffer();
      })
      .then((b) => new Int8Array(b))
      .catch((e) => {
        cache = null;
        throw e;
      });
  }
  return cache;
}

/** Índice de mes dentro de la grilla para un instante UTC, acotado a los meses con dato. */
export function sstMonthFor(ms: number): { index: number; clamped: boolean; label: string } {
  const d = new Date(ms);
  const raw = (d.getUTCFullYear() - meta.startYear) * 12 + d.getUTCMonth() - meta.startMonth;
  const index = Math.min(meta.months - 1, Math.max(0, raw));
  const abs = meta.startYear * 12 + meta.startMonth + index;
  return { index, clamped: index !== raw, label: `${Math.floor(abs / 12)}-${String((abs % 12) + 1).padStart(2, '0')}` };
}

const STOPS: [number, [number, number, number]][] = [
  [-3, [29, 63, 168]],
  [-1.5, [59, 139, 224]],
  [-0.5, [156, 199, 240]],
  [0, [242, 242, 242]],
  [0.5, [246, 197, 138]],
  [1.5, [239, 107, 74]],
  [3, [161, 17, 31]],
];

export function sstColor(a: number): [number, number, number] {
  const v = Math.max(-3, Math.min(3, a));
  for (let i = 1; i < STOPS.length; i++) {
    if (v <= STOPS[i][0]) {
      const [x0, c0] = STOPS[i - 1];
      const [x1, c1] = STOPS[i];
      const t = (v - x0) / (x1 - x0);
      return [c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t, c0[2] + (c1[2] - c0[2]) * t];
    }
  }
  return STOPS[STOPS.length - 1][1];
}

/** CSS de la barra de color de la leyenda. */
export const SST_GRADIENT = `linear-gradient(90deg, ${STOPS.map(([x, c]) => `rgb(${c.join(',')}) ${(((x + 3) / 6) * 100).toFixed(0)}%`).join(', ')})`;

const W = 360;
const H = 180;

let landMask: HTMLCanvasElement | null = null;
/** Máscara de tierra (mismo tamaño que la textura) para no pintar anomalías sobre los continentes. */
function getLandMask(): HTMLCanvasElement {
  if (landMask) return landMask;
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const ctx = c.getContext('2d')!;
  const topo = landTopo as unknown as Topology;
  const land = feature(topo, topo.objects.land as GeometryCollection) as Feature<Polygon | MultiPolygon> | FeatureCollection<Polygon | MultiPolygon>;
  const feats = 'features' in land ? land.features : [land];
  // Los anillos que cruzan el antimeridiano (Fiyi, Chukotka, Antártida) se desenvuelven en longitud
  // y se dibujan también desplazados ±360°, para no dejar una raya horizontal sobre todo el mapa.
  const ring = (r: number[][]) => {
    let prev = r[0][0];
    let off = 0;
    const pts = r.map(([lon, lat]) => {
      if (lon - prev > 180) off -= 360;
      else if (lon - prev < -180) off += 360;
      prev = lon;
      return [lon + off, lat] as const;
    });
    for (const shift of [-360, 0, 360]) {
      pts.forEach(([lon, lat], i) => {
        const x = ((lon + shift + 180) / 360) * W;
        const y = ((90 - lat) / 180) * H;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
    }
  };
  ctx.beginPath();
  for (const f of feats) {
    const g = f.geometry;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    for (const poly of polys) for (const r of poly) ring(r);
  }
  ctx.fillStyle = '#000';
  ctx.fill('evenodd');
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  landMask = c;
  return c;
}

/** Rasteriza un mes a una textura equirrectangular de 1° (borde izquierdo = -180°), con interpolación bilineal. */
export function buildSstTexture(grid: Int8Array, monthIndex: number, prev?: CanvasTexture): CanvasTexture {
  const { nLat, nLon, lat0, step, scale } = meta;
  const base = monthIndex * nLat * nLon;
  const at = (i: number, j: number) => grid[base + i * nLon + ((j % nLon) + nLon) % nLon];
  const canvas = prev ? (prev.image as HTMLCanvasElement) : Object.assign(document.createElement('canvas'), { width: W, height: H });
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    const lat = 90 - (y + 0.5);
    const fi = Math.min(nLat - 1, Math.max(0, (lat - lat0) / step));
    const i0 = Math.floor(fi);
    const i1 = Math.min(nLat - 1, i0 + 1);
    const ti = fi - i0;
    for (let x = 0; x < W; x++) {
      const lon = -180 + (x + 0.5);
      const fj = (((lon + 360) % 360) / step) % nLon;
      const j0 = Math.floor(fj);
      const tj = fj - j0;
      let sum = 0;
      let wsum = 0;
      const add = (v: number, w: number) => {
        if (v !== MISSING && w > 0) {
          sum += v * w;
          wsum += w;
        }
      };
      add(at(i0, j0), (1 - ti) * (1 - tj));
      add(at(i0, j0 + 1), (1 - ti) * tj);
      add(at(i1, j0), ti * (1 - tj));
      add(at(i1, j0 + 1), ti * tj);
      const o = (y * W + x) * 4;
      if (wsum < 0.5) {
        img.data[o + 3] = 0;
        continue;
      }
      const a = (sum / wsum) * scale;
      const [r, g, b] = sstColor(a);
      img.data[o] = r;
      img.data[o + 1] = g;
      img.data[o + 2] = b;
      img.data[o + 3] = Math.round(255 * Math.min(0.88, 0.3 + 0.6 * Math.min(1, Math.abs(a) / 1.5)) * Math.min(1, Math.abs(a) / 0.15 + 0.35));
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.putImageData(img, 0, 0);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.drawImage(getLandMask(), 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  const tex = prev ?? new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.minFilter = tex.magFilter = LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}
