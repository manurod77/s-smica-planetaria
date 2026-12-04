// Empaqueta server/entries/*.ts → api/*.js (autocontenidos) para Vercel Functions (runtime Node.js).
// El cliente `pg` es solo para pruebas locales y queda externo.
import { build } from 'esbuild';
import { readdirSync } from 'node:fs';

const entries = readdirSync('server/entries').filter((f) => f.endsWith('.ts'));
await build({
  entryPoints: Object.fromEntries(entries.map((f) => [f.replace(/\.ts$/, ''), `server/entries/${f}`])),
  outdir: 'api',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  external: ['pg'],
  banner: { js: '// GENERADO por scripts/build-api.mjs a partir de server/ — no editar a mano.' },
  logLevel: 'info',
});
