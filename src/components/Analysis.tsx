import { useMemo, useState, type ReactElement } from 'react';
import type { Cluster } from '../lib/cluster';
import type { Metrics } from '../lib/compare';
import { REGIONS } from '../lib/regions';
import { depthColor, formatAgo, formatUtc } from '../lib/scales';

/* ───────────── Agrupamientos y secuencias ───────────── */

function fmtDuration(ms: number): string {
  const h = ms / 3_600_000;
  if (h < 1) return `${Math.max(1, Math.round(ms / 60000))} min`;
  if (h < 48) return `${h.toFixed(1)} h`;
  return `${(h / 24).toFixed(1)} d`;
}

export function SequencePlot({ cluster }: { cluster: Cluster }) {
  const W = 280;
  const H = 128;
  const pad = { l: 26, r: 8, t: 8, b: 18 };
  const { members, t0, t1 } = cluster;
  const span = Math.max(1, t1 - t0);
  const mags = members.map((q) => q.mag);
  const mLo = Math.floor(Math.min(...mags));
  const mHi = Math.ceil(Math.max(...mags));
  const x = (t: number) => pad.l + ((t - t0) / span) * (W - pad.l - pad.r);
  const y = (m: number) => pad.t + (1 - (m - mLo) / Math.max(1, mHi - mLo)) * (H - pad.t - pad.b);
  const cumY = (k: number) => pad.t + (1 - k / members.length) * (H - pad.t - pad.b);
  const path = members.map((q, i) => `${i === 0 ? 'M' : 'L'}${x(q.time).toFixed(1)},${cumY(i + 1).toFixed(1)}`).join(' ');
  const main = cluster.mainshock;
  return (
    <svg className="seqplot" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Magnitud en el tiempo y conteo acumulado">
      {Array.from({ length: mHi - mLo + 1 }, (_, i) => mLo + i).map((m) => (
        <g key={m}>
          <line x1={pad.l} x2={W - pad.r} y1={y(m)} y2={y(m)} stroke="rgba(130,170,210,0.14)" />
          <text x={pad.l - 5} y={y(m) + 3} textAnchor="end" fontSize="8" fill="#7c8a9b" fontFamily="IBM Plex Mono, monospace">
            {m}
          </text>
        </g>
      ))}
      <path d={path} fill="none" stroke="rgba(255,179,71,0.55)" strokeWidth="1" strokeDasharray="3 2" />
      {members.map((q) => (
        <circle key={q.id} cx={x(q.time)} cy={y(q.mag)} r={1.4 + Math.max(0, q.mag - mLo) * 0.5} fill={`#${depthColor(q.depth).getHexString()}`} opacity="0.9" />
      ))}
      <circle cx={x(main.time)} cy={y(main.mag)} r={6} fill="none" stroke="#fff" strokeWidth="1.2" />
      <text x={pad.l} y={H - 4} fontSize="8" fill="#7c8a9b" fontFamily="IBM Plex Mono, monospace">
        {formatUtc(t0).slice(5, 16)}
      </text>
      <text x={W - pad.r} y={H - 4} textAnchor="end" fontSize="8" fill="#7c8a9b" fontFamily="IBM Plex Mono, monospace">
        {formatUtc(t1).slice(5, 16)}
      </text>
    </svg>
  );
}

export function ClusterSection({
  on,
  clusters,
  selectedId,
  onSelect,
  now,
}: {
  on: boolean;
  clusters: Cluster[];
  selectedId: number | null;
  onSelect: (c: Cluster | null) => void;
  now: number;
}) {
  const [sort, setSort] = useState<'mag' | 'count'>('mag');
  const sorted = useMemo(
    () => [...clusters].sort((a, b) => (sort === 'mag' ? b.mMax - a.mMax || b.members.length - a.members.length : b.members.length - a.members.length)),
    [clusters, sort],
  );
  const sel = clusters.find((c) => c.id === selectedId) ?? null;
  if (!on) return null;
  return (
    <section>
      <h3>Agrupamientos</h3>
      {sel && (
        <div className="cluster-detail">
          <div className="detail-head">
            <b>Agrupamiento · M{sel.mMax.toFixed(1)}</b>
            <button className="link-btn" onClick={() => onSelect(null)}>
              Ver todos
            </button>
          </div>
          <SequencePlot cluster={sel} />
          <dl>
            {(
              [
                ['Eventos', sel.members.length.toLocaleString('es')],
                ['Mayor magnitud', `M${sel.mMax.toFixed(1)} · ${sel.mainshock.place}`],
                ['Antes / después del mayor', `${sel.before} / ${sel.after}`],
                ['Duración', fmtDuration(sel.t1 - sel.t0)],
                ['Radio desde el centroide', `${sel.radiusKm.toFixed(0)} km`],
                ['Profundidad media', `${sel.meanDepth.toFixed(0)} km`],
              ] as [string, string][]
            ).map(([k, v]) => (
              <div key={k} className="dl-row">
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <p className="hint">Puntos: magnitud vs. tiempo (color = profundidad). Línea punteada: conteo acumulado.</p>
        </div>
      )}
      {!sel && clusters.length === 0 && <p className="hint">Sin agrupamientos con los parámetros actuales. Reduzca el mínimo de eventos o amplíe los radios.</p>}
      {!sel && clusters.length > 0 && (
        <div className="list-head">
          <span className="muted mono">{clusters.length} agrupamientos</span>
          <div className="seg small">
            <button className={sort === 'mag' ? 'on' : ''} onClick={() => setSort('mag')}>
              Mayor M
            </button>
            <button className={sort === 'count' ? 'on' : ''} onClick={() => setSort('count')}>
              Más eventos
            </button>
          </div>
        </div>
      )}
      {!sel && (
        <ul className="events clusters-list">
          {sorted.slice(0, 40).map((c) => (
            <li key={c.id}>
              <button className="event" onClick={() => onSelect(c)}>
                <span className="ev-mag mono" style={{ color: `#${depthColor(c.meanDepth).getHexString()}` }}>
                  {c.mMax.toFixed(1)}
                </span>
                <span className="ev-body">
                  <span className="ev-place">{c.mainshock.place}</span>
                  <span className="ev-meta mono">
                    {c.members.length} ev · {fmtDuration(c.t1 - c.t0)} · {formatAgo(c.t1, now)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ───────────── Comparación temporal y territorial ───────────── */

export type CompareMode = 'off' | 'previous' | 'regions';

function Delta({ a, b, pct = true }: { a: number | null; b: number | null; pct?: boolean }) {
  if (a === null || b === null) return <span className="muted">—</span>;
  const d = a - b;
  if (pct && b > 0) {
    const p = (d / b) * 100;
    return <span className="mono">{p >= 0 ? '+' : ''}{p.toFixed(0)} %</span>;
  }
  return <span className="mono">{d >= 0 ? '+' : ''}{d.toFixed(1)}</span>;
}

const f1 = (v: number | null) => (v === null ? '—' : v.toFixed(1));
const f0 = (v: number | null) => (v === null ? '—' : v.toFixed(0));

export function CompareSection({
  mode,
  setMode,
  a,
  b,
  labelA,
  labelB,
  regionA,
  regionB,
  setRegionA,
  setRegionB,
  loading,
}: {
  mode: CompareMode;
  setMode: (m: CompareMode) => void;
  a: Metrics | null;
  b: Metrics | null;
  labelA: string;
  labelB: string;
  regionA: string;
  regionB: string;
  setRegionA: (id: string) => void;
  setRegionB: (id: string) => void;
  loading: boolean;
}) {
  const regionOptions = useMemo(() => REGIONS.filter((r) => r.id !== 'cinturon'), []);
  const rows: [string, string, string, ReactNodeLike][] =
    a && b
      ? [
          ['Eventos', a.count.toLocaleString('es'), b.count.toLocaleString('es'), <Delta a={a.count} b={b.count} />],
          ['Eventos / día', f1(a.perDay), f1(b.perDay), <Delta a={a.perDay} b={b.perDay} />],
          ['M máxima', f1(a.mMax), f1(b.mMax), <Delta a={a.mMax} b={b.mMax} pct={false} />],
          ['M ≥ 5', String(a.m5), String(b.m5), <Delta a={a.m5} b={b.m5} />],
          ['M media', f1(a.meanMag), f1(b.meanMag), <Delta a={a.meanMag} b={b.meanMag} pct={false} />],
          ['Prof. media (km)', f0(a.meanDepth), f0(b.meanDepth), <Delta a={a.meanDepth} b={b.meanDepth} pct={false} />],
        ]
      : [];
  return (
    <section>
      <h3>Comparación {loading && <span className="spinner" aria-label="Cargando" />}</h3>
      <div className="seg small">
        <button className={mode === 'off' ? 'on' : ''} onClick={() => setMode('off')}>
          Apagada
        </button>
        <button className={mode === 'previous' ? 'on' : ''} onClick={() => setMode('previous')}>
          Periodo anterior
        </button>
        <button className={mode === 'regions' ? 'on' : ''} onClick={() => setMode('regions')}>
          Región vs región
        </button>
      </div>
      {mode === 'regions' && (
        <div className="dates">
          <label className="select-wrap">
            <span className="sr-only">Región A</span>
            <select value={regionA} onChange={(e) => setRegionA(e.target.value)}>
              {regionOptions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
          <label className="select-wrap">
            <span className="sr-only">Región B</span>
            <select value={regionB} onChange={(e) => setRegionB(e.target.value)}>
              {regionOptions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {mode !== 'off' && (
        <>
          {rows.length === 0 ? (
            <p className="hint">{loading ? 'Consultando el periodo anterior…' : 'Sin datos para comparar.'}</p>
          ) : (
            <table className="rtable">
              <thead>
                <tr>
                  <th />
                  <th title={labelA}>A</th>
                  <th title={labelB}>B</th>
                  <th>A vs B</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([k, va, vb, d]) => (
                  <tr key={k} className="static">
                    <td>{k}</td>
                    <td className="mono">{va}</td>
                    <td className="mono">{vb}</td>
                    <td>{d}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="hint">
            A: {labelA}. B: {labelB}. Aplica los filtros activos. Las diferencias entre catálogos y periodos pueden deberse a la
            completitud y a la revisión de los datos, no solo a la actividad.
          </p>
        </>
      )}
    </section>
  );
}

type ReactNodeLike = ReactElement;
