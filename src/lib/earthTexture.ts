import { CanvasTexture, LinearFilter, SRGBColorSpace } from 'three';
import { feature, mesh } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection, MultiPolygon, Polygon, Position } from 'geojson';
import landTopo from 'world-atlas/land-110m.json';
import countriesTopo from 'world-atlas/countries-110m.json';

export interface EarthTextureOptions {
  borders: boolean;
  graticule: boolean;
}

const W = 4096;
const H = 2048;

const COLORS = {
  coast: 'rgba(170,232,244,0.95)',
  shelf: 'rgba(72,196,222,0.55)',
  border: 'rgba(238,246,238,0.30)',
  graticule: 'rgba(175,210,238,0.14)',
  equator: 'rgba(255,179,71,0.38)',
};

/** Generador pseudoaleatorio determinista (la textura no cambia entre cargas). */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const px = (lon: number) => ((lon + 180) / 360) * W;
const py = (lat: number) => ((90 - lat) / 180) * H;

const OFFSETS = [-W, 0, W];

/**
 * Traza un anillo/línea desenvolviendo la longitud para que no salte ±360°
 * (polígonos que cruzan el antimeridiano, p. ej. Fiji o Rusia) y lo repite con
 * desplazamientos de ±W para que el lienzo recorte lo que sobresale.
 */
function traceRing(ctx: CanvasRenderingContext2D, ring: Position[], close: boolean) {
  const xs: number[] = [];
  const ys: number[] = [];
  let prev = ring[0][0];
  let shift = 0;
  ring.forEach(([lon, lat], i) => {
    if (i > 0) {
      const d = lon + shift - prev;
      if (d > 180) shift -= 360;
      else if (d < -180) shift += 360;
    }
    const lonU = lon + shift;
    prev = lonU;
    xs.push(px(lonU));
    ys.push(py(lat));
  });
  for (const off of OFFSETS) {
    xs.forEach((x, i) => {
      if (i === 0) ctx.moveTo(x + off, ys[i]);
      else ctx.lineTo(x + off, ys[i]);
    });
    if (close) ctx.closePath();
  }
}

function tracePolygon(ctx: CanvasRenderingContext2D, rings: Position[][]) {
  for (const ring of rings) traceRing(ctx, ring, true);
}

/**
 * Textura equirectangular generada en cliente a partir de Natural Earth 1:110m
 * (paquete world-atlas). No requiere descargas externas.
 */
export function buildEarthTexture(opts: EarthTextureOptions): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D no disponible');

  const ocean = ctx.createLinearGradient(0, 0, 0, H);
  ocean.addColorStop(0, '#0a2542');
  ocean.addColorStop(0.5, '#12507f');
  ocean.addColorStop(1, '#0a2542');
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, W, H);
  const rnd = mulberry32(20261204);
  for (let i = 0; i < 700; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const r = 30 + rnd() * 120;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const light = rnd() > 0.5;
    g.addColorStop(0, light ? 'rgba(90,170,220,0.07)' : 'rgba(4,20,45,0.09)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  const land = feature(landTopo as unknown as Topology, (landTopo as unknown as Topology).objects.land as GeometryCollection) as
    | Feature<Polygon | MultiPolygon>
    | FeatureCollection<Polygon | MultiPolygon>;
  const features: Feature<Polygon | MultiPolygon>[] = 'features' in land ? land.features : [land];

  const drawLandPaths = () => {
    ctx.beginPath();
    for (const f of features) {
      const g = f.geometry;
      if (g.type === 'Polygon') tracePolygon(ctx, g.coordinates);
      else for (const poly of g.coordinates) tracePolygon(ctx, poly);
    }
  };

  // 1) plataforma costera: halo claro alrededor de la costa
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.shadowColor = COLORS.shelf;
  ctx.shadowBlur = 34;
  ctx.strokeStyle = 'rgba(90,205,228,0.35)';
  ctx.lineWidth = 7;
  drawLandPaths();
  ctx.stroke();
  ctx.restore();

  // 2) relleno por latitud (hielo, tundra, bosque, desierto, trópico)
  const terrain = ctx.createLinearGradient(0, 0, 0, H);
  [
    [0.0, '#eaf1f4'],
    [0.1, '#d3e0e1'],
    [0.17, '#6f9168'],
    [0.27, '#5d8c58'],
    [0.34, '#b0a468'],
    [0.42, '#8f9a58'],
    [0.5, '#3f8a4f'],
    [0.58, '#4f8f52'],
    [0.66, '#b09a5e'],
    [0.76, '#6a8f5c'],
    [0.82, '#a9bcb2'],
    [0.88, '#e1ebec'],
    [1.0, '#f2f7f8'],
  ].forEach(([t, c]) => terrain.addColorStop(t as number, c as string));
  ctx.fillStyle = terrain;
  drawLandPaths();
  ctx.fill('evenodd');

  // 3) variación de relieve/vegetación recortada a la tierra
  ctx.save();
  drawLandPaths();
  ctx.clip('evenodd');
  for (let i = 0; i < 1800; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const r = 10 + rnd() * 70;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const dark = rnd() > 0.45;
    g.addColorStop(0, dark ? 'rgba(14,38,24,0.13)' : 'rgba(225,235,190,0.11)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.restore();

  // 4) línea de costa
  ctx.strokeStyle = COLORS.coast;
  ctx.lineWidth = 1.7;
  ctx.lineJoin = 'round';
  drawLandPaths();
  ctx.stroke();

  if (opts.borders) {
    const topo = countriesTopo as unknown as Topology;
    const lines = mesh(topo, topo.objects.countries as GeometryCollection, (a, b) => a !== b);
    ctx.strokeStyle = COLORS.border;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (const line of lines.coordinates) traceRing(ctx, line, false);
    ctx.stroke();
  }

  if (opts.graticule) {
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = COLORS.graticule;
    ctx.beginPath();
    for (let lon = -180; lon <= 180; lon += 15) {
      ctx.moveTo(px(lon), 0);
      ctx.lineTo(px(lon), H);
    }
    for (let lat = -75; lat <= 75; lat += 15) {
      if (lat === 0) continue;
      ctx.moveTo(0, py(lat));
      ctx.lineTo(W, py(lat));
    }
    ctx.stroke();
    ctx.strokeStyle = COLORS.equator;
    ctx.beginPath();
    ctx.moveTo(0, py(0));
    ctx.lineTo(W, py(0));
    ctx.stroke();
  }


  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.minFilter = LinearFilter;
  tex.magFilter = LinearFilter;
  tex.generateMipmaps = false;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}
