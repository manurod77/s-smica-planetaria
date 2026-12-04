// Carga histórica desde la terminal:
//   DATABASE_URL=... npx tsx scripts/backfill.ts --from 2020-01-01 --to 2025-01-01 --minMag 4.5 [--window 30]
// Aplica db/schema.sql antes si se pasa --init.
import { readFileSync } from 'node:fs';
import { closeDb, query } from '../server/db';
import { ingestRange } from '../server/ingest';

const arg = (k: string, d?: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i >= 0 ? process.argv[i + 1] : d;
};
const flag = (k: string) => process.argv.includes(`--${k}`);

if (!process.env.DATABASE_URL) {
  console.error('Falta DATABASE_URL');
  process.exit(1);
}
if (flag('init')) {
  // un solo comando por llamada: el driver HTTP de Neon no admite varios en una consulta parametrizada
  const sql = readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8');
  for (const stmt of sql.split(/;\s*\n/).map((s) => s.replace(/^\s*--.*$/gm, '').trim()).filter(Boolean)) await query(stmt);
  console.log('Esquema aplicado.');
  if (!arg('from')) {
    await closeDb();
    process.exit(0);
  }
}
const from = Date.parse(arg('from', '') ?? '');
const to = Date.parse(arg('to', new Date().toISOString().slice(0, 10)) ?? '');
if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) {
  console.error('Uso: --from YYYY-MM-DD --to YYYY-MM-DD [--minMag 4.5] [--window 30] [--init]');
  process.exit(1);
}
const minMag = Number(arg('minMag', '4.5'));
const windowDays = Number(arg('window', '30'));
const res = await ingestRange({
  start: from,
  end: to,
  minMag,
  windowDays,
  onWindow: (w) =>
    console.log(
      `${new Date(w.start).toISOString().slice(0, 10)} → ${new Date(w.end).toISOString().slice(0, 10)}  USGS ${w.usgs}  EMSC ${w.emsc}  unidos ${w.matched}  escritos ${w.written}${w.truncated ? '  [TRUNCADO]' : ''}  ${JSON.stringify(w.status)}`,
    ),
});
console.log(`Total escrito: ${res.written}`);
await closeDb();
