// Genera src/data/countries.json (centroides por país, Natural Earth vía world-atlas) y
// src/data/nuclear.json (centrales, GeoNuclearData: ODbL 1.0, https://github.com/cristianst85/GeoNuclearData).
import { readFileSync, writeFileSync } from 'node:fs';
import { feature } from 'topojson-client';

const topo = JSON.parse(readFileSync('node_modules/world-atlas/countries-110m.json', 'utf8'));
const fc = feature(topo, topo.objects.countries);

function ringArea(r) {
  let a = 0;
  for (let i = 0, n = r.length; i < n; i++) {
    const [x1, y1] = r[i];
    const [x2, y2] = r[(i + 1) % n];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}
function ringCentroid(r) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, n = r.length; i < n; i++) {
    const [x1, y1] = r[i];
    const [x2, y2] = r[(i + 1) % n];
    const f = x1 * y2 - x2 * y1;
    a += f; cx += (x1 + x2) * f; cy += (y1 + y2) * f;
  }
  a /= 2;
  return a ? [cx / (6 * a), cy / (6 * a)] : r[0];
}
const out = {};
for (const f of fc.features) {
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  let best = null, bestA = -1;
  for (const p of polys) {
    const a = Math.abs(ringArea(p[0]));
    if (a > bestA) { bestA = a; best = p[0]; }
  }
  let [lon, lat] = ringCentroid(best);
  if (lon > 180) lon -= 360;
  if (lon < -180) lon += 360;
  out[f.properties.name] = [Math.round(lat * 100) / 100, Math.round(lon * 100) / 100];
}
// Países que cruzan el antimeridiano: el centroide calculado no sirve, se fijan a mano.
const FIX = { Russia: [61.5, 99], Fiji: [-17.7, 178.0], Antarctica: [-82, 0] };
for (const [k, v] of Object.entries(FIX)) if (out[k]) out[k] = v;
writeFileSync('src/data/countries.json', JSON.stringify(out));
console.log('países', Object.keys(out).length);

const src = process.argv[2] ?? '/tmp/npp.json';
const plants = JSON.parse(readFileSync(src, 'utf8'))
  .filter((p) => ['Operational', 'Under Construction', 'Suspended Operation'].includes(p.Status))
  .map((p) => ({ id: p.Id, name: p.Name, lat: p.Latitude, lon: p.Longitude, country: p.Country, status: p.Status, type: p.ReactorType, mwe: p.Capacity, iaea: p.IAEAId }));
writeFileSync('src/data/nuclear.json', JSON.stringify(plants));
console.log('centrales', plants.length);
