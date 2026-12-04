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
  ocean: '#060b13',
  land: '#0f1a28',
  coast: '#4a7194',
  border: '#1f3249',
  graticule: 'rgba(120,160,200,0.10)',
  equator: 'rgba(255,179,71,0.22)',
};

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

  ctx.fillStyle = COLORS.ocean;
  ctx.fillRect(0, 0, W, H);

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

  const land = feature(landTopo as unknown as Topology, (landTopo as unknown as Topology).objects.land as GeometryCollection) as
    | Feature<Polygon | MultiPolygon>
    | FeatureCollection<Polygon | MultiPolygon>;
  const features: Feature<Polygon | MultiPolygon>[] = 'features' in land ? land.features : [land];

  ctx.fillStyle = COLORS.land;
  ctx.strokeStyle = COLORS.coast;
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  for (const f of features) {
    const g = f.geometry;
    ctx.beginPath();
    if (g.type === 'Polygon') tracePolygon(ctx, g.coordinates);
    else for (const poly of g.coordinates) tracePolygon(ctx, poly);
    ctx.fill('evenodd');
    ctx.stroke();
  }

  if (opts.borders) {
    const topo = countriesTopo as unknown as Topology;
    const lines = mesh(topo, topo.objects.countries as GeometryCollection, (a, b) => a !== b);
    ctx.strokeStyle = COLORS.border;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (const line of lines.coordinates) traceRing(ctx, line, false);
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
