import { Fold } from './Fold';
import { useMemo } from 'react';
import {
  ENSO_META,
  MIN_MONTHS,
  PHASE_COLOR,
  PHASE_LABEL,
  ensoValue,
  lagCorrelations,
  lastMonthIdx,
  monthStart,
  monthlySeries,
  phaseOfValue,
  phaseStats,
  type EnsoIndex,
  type MonthPoint,
  type PhaseFilter,
} from '../lib/enso';

const MONO = 'IBM Plex Mono, monospace';
const MUTED = '#7c8a9b';

function SeriesPlot({ points }: { points: MonthPoint[] }) {
  const W = 280;
  const H = 134;
  const pad = { l: 24, r: 6 };
  const n = points.length;
  const bw = (W - pad.l - pad.r) / n;
  const xAt = (k: number) => pad.l + k * bw;
  const zeroY = 38;
  const idxScale = 32 / 2.5; // ±2,5 °C → ±32 px
  const cTop = 78;
  const cBot = 112;
  const cMax = Math.max(1, ...points.map((p) => p.count));
  const years: { k: number; label: string }[] = [];
  const stepY = n > 12 * 40 ? 10 : n > 12 * 20 ? 5 : n > 12 * 8 ? 2 : 1;
  points.forEach((p, k) => {
    const d = new Date(p.t);
    if (d.getUTCMonth() === 0 && d.getUTCFullYear() % stepY === 0) years.push({ k, label: String(d.getUTCFullYear()) });
  });
  return (
    <svg className="seqplot" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Índice ENSO y conteo mensual de sismos">
      <text x={2} y={zeroY - 22} fontSize="8" fill={MUTED} fontFamily={MONO}>
        +2
      </text>
      <text x={2} y={zeroY + 3} fontSize="8" fill={MUTED} fontFamily={MONO}>
        0
      </text>
      <text x={2} y={zeroY + 28} fontSize="8" fill={MUTED} fontFamily={MONO}>
        −2
      </text>
      {[0.5, -0.5].map((v) => (
        <line key={v} x1={pad.l} x2={W - pad.r} y1={zeroY - v * idxScale} y2={zeroY - v * idxScale} stroke="rgba(130,170,210,0.18)" strokeDasharray="2 3" />
      ))}
      <line x1={pad.l} x2={W - pad.r} y1={zeroY} y2={zeroY} stroke="rgba(130,170,210,0.35)" />
      {points.map((p, k) => {
        const h = Math.abs(p.enso) * idxScale;
        return <rect key={p.idx} x={xAt(k)} width={Math.max(0.6, bw - 0.2)} y={p.enso >= 0 ? zeroY - h : zeroY} height={h} fill={PHASE_COLOR[p.phase]} opacity={p.phase === 'neutro' ? 0.45 : 0.9} />;
      })}
      <text x={2} y={cTop + 4} fontSize="8" fill={MUTED} fontFamily={MONO}>
        {cMax}
      </text>
      <text x={2} y={cBot} fontSize="8" fill={MUTED} fontFamily={MONO}>
        0
      </text>
      <line x1={pad.l} x2={W - pad.r} y1={cBot} y2={cBot} stroke="rgba(130,170,210,0.35)" />
      {points.map((p, k) => {
        const h = (p.count / cMax) * (cBot - cTop);
        return <rect key={p.idx} x={xAt(k)} width={Math.max(0.6, bw - 0.2)} y={cBot - h} height={h} fill="#ffb347" opacity="0.75" />;
      })}
      {years.map((y) => (
        <text key={y.label} x={xAt(y.k)} y={H - 6} fontSize="8" fill={MUTED} fontFamily={MONO} textAnchor="middle">
          {y.label}
        </text>
      ))}
      <text x={pad.l} y={9} fontSize="8" fill={MUTED} fontFamily={MONO}>
        índice (°C)
      </text>
      <text x={pad.l} y={cTop - 4} fontSize="8" fill="#ffb347" fontFamily={MONO}>
        sismos por mes
      </text>
    </svg>
  );
}

function LagPlot({ points }: { points: MonthPoint[] }) {
  const res = useMemo(() => lagCorrelations(points, 24), [points]);
  const W = 280;
  const H = 96;
  const pad = { l: 24, r: 6, t: 14, b: 16 };
  const mid = pad.t + (H - pad.t - pad.b) / 2;
  const half = (H - pad.t - pad.b) / 2;
  const R = 0.6;
  const x = (lag: number) => pad.l + ((lag + 24) / 48) * (W - pad.l - pad.r);
  const bw = (W - pad.l - pad.r) / 49;
  const best = res.reduce<(typeof res)[number] | null>((b, r) => (r.r !== null && (b === null || Math.abs(r.r) > Math.abs(b.r!)) ? r : b), null);
  const at0 = res.find((r) => r.lag === 0);
  const nSig = res.filter((r) => r.r !== null && Math.abs(r.r) > r.band).length;
  const band = at0?.band ?? res[0]?.band ?? 0;
  return (
    <>
      <svg className="seqplot" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Correlación de Spearman entre el índice ENSO y los sismos según el desfase en meses">
        <text x={pad.l} y={9} fontSize="8" fill={MUTED} fontFamily={MONO}>
          correlación (Spearman) según desfase
        </text>
        <rect x={pad.l} width={W - pad.l - pad.r} y={mid - (band / R) * half} height={(2 * band * half) / R} fill="rgba(130,170,210,0.12)" />
        <line x1={pad.l} x2={W - pad.r} y1={mid} y2={mid} stroke="rgba(130,170,210,0.4)" />
        <line x1={x(0) + bw / 2} x2={x(0) + bw / 2} y1={pad.t} y2={H - pad.b} stroke="rgba(130,170,210,0.25)" strokeDasharray="2 3" />
        {res.map((r) => {
          if (r.r === null) return null;
          const h = (Math.min(R, Math.abs(r.r)) / R) * half;
          const sig = Math.abs(r.r) > r.band;
          return <rect key={r.lag} x={x(r.lag)} width={bw - 0.6} y={r.r >= 0 ? mid - h : mid} height={h} fill={sig ? '#ffb347' : '#5b6878'} opacity={sig ? 0.95 : 0.7} />;
        })}
        <text x={2} y={mid + 3} fontSize="8" fill={MUTED} fontFamily={MONO}>
          0
        </text>
        {[-24, -12, 0, 12, 24].map((l) => (
          <text key={l} x={x(l) + bw / 2} y={H - 4} fontSize="8" fill={MUTED} fontFamily={MONO} textAnchor="middle">
            {l > 0 ? `+${l}` : l}
          </text>
        ))}
      </svg>
      <p className="note">
        Eje horizontal: meses de desfase. Positivo = la sismicidad viene después del índice. Franja gris: rango esperable por azar (95 % aprox.). Barras ámbar: lo superan.
      </p>
      <dl className="enso-kv">
        <div>
          <dt>Sin desfase</dt>
          <dd className="mono">{at0?.r != null ? at0.r.toFixed(2) : '—'}</dd>
        </div>
        <div>
          <dt>Mayor valor absoluto</dt>
          <dd className="mono">{best ? `${best.r!.toFixed(2)} (${best.lag > 0 ? '+' : ''}${best.lag} m)` : '—'}</dd>
        </div>
        <div>
          <dt>Desfases sobre el azar</dt>
          <dd className="mono">
            {nSig} de {res.length}
          </dd>
        </div>
      </dl>
      <p className="note">
        Con {res.length} desfases probados, unos pocos superan la franja solo por azar; un valor aislado no es evidencia.
      </p>
    </>
  );
}

interface Props {
  index: EnsoIndex;
  setIndex: (i: EnsoIndex) => void;
  phase: PhaseFilter;
  setPhase: (p: PhaseFilter) => void;
  /** instantes de los eventos que pasan todos los filtros salvo la fase ENSO */
  times: number[];
  start: number;
  end: number;
  truncated: boolean;
  /** carga un periodo largo (2000 → hoy) para poder comparar con ENSO */
  onAnalyze: () => void;
  /** centra el globo en el Pacífico ecuatorial */
  onFocus: () => void;
}

export function EnsoSection({ index, setIndex, phase, setPhase, times, start, end, truncated, onAnalyze, onFocus }: Props) {
  const points = useMemo(() => monthlySeries(times, start, end, index), [times, start, end, index]);
  const stats = useMemo(() => phaseStats(points), [points]);
  const last = lastMonthIdx(index);
  const lastT = monthStart(last);
  const lastV = ensoValue(lastT, index)!;
  const lastPhase = phaseOfValue(lastV)!;
  const ym = new Date(lastT).toISOString().slice(0, 7);
  const enough = points.length >= MIN_MONTHS;

  return (
    <Fold title="El Niño · ENSO" className="enso">
      <div className="enso-now">
        <i style={{ background: PHASE_COLOR[lastPhase] }} />
        <span>
          Último dato ({ym}): <b>{PHASE_LABEL[lastPhase]}</b> · <span className="mono">{lastV > 0 ? '+' : ''}{lastV.toFixed(1)} °C</span>
        </span>
      </div>

      <button className="ghost-btn" onClick={onFocus}>
        Ver Niño 3.4 en el globo
      </button>

      <div className="row-label">Índice</div>
      <div className="seg small" role="group" aria-label="Índice ENSO">
        <button className={index === 'roni' ? 'on' : ''} onClick={() => setIndex('roni')}>
          RONI
        </button>
        <button className={index === 'oni' ? 'on' : ''} onClick={() => setIndex('oni')}>
          ONI
        </button>
      </div>

      <div className="row-label">Mostrar solo sismos ocurridos en fase</div>
      <div className="seg small enso-phase" role="group" aria-label="Filtro por fase ENSO">
        {(['all', 'nino', 'nina', 'neutro'] as const).map((p) => (
          <button key={p} className={phase === p ? 'on' : ''} onClick={() => setPhase(p)}>
            {p === 'all' ? 'Todas' : PHASE_LABEL[p]}
          </button>
        ))}
      </div>
      {phase !== 'all' && <p className="note">Globo, lista y línea de tiempo muestran solo eventos de esa fase. Los meses sin dato del índice quedan fuera.</p>}

      {!enough ? (
        <>
          <p className="note">
            Para comparar con ENSO se necesitan al menos {MIN_MONTHS} meses completos; el periodo actual tiene {points.length}.
          </p>
          <button className="ghost-btn" onClick={onAnalyze}>
            Analizar 2000 → hoy
          </button>
        </>
      ) : (
        <>
          <SeriesPlot points={points} />
          <table className="enso-table">
            <thead>
              <tr>
                <th>Fase</th>
                <th>Meses</th>
                <th>Sismos/mes (mediana)</th>
              </tr>
            </thead>
            <tbody>
              {stats.map((s) => (
                <tr key={s.phase}>
                  <td>
                    <i style={{ background: PHASE_COLOR[s.phase] }} />
                    {PHASE_LABEL[s.phase]}
                  </td>
                  <td className="mono">{s.months}</td>
                  <td className="mono" title={s.mean != null ? `promedio ${s.mean.toFixed(1)}` : undefined}>
                    {s.median != null ? s.median : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <LagPlot points={points} />
          {truncated && <p className="note warn">El catálogo está truncado: los conteos mensuales están subestimados.</p>}
        </>
      )}

      <p className="note caveat">
        <b>Exploratorio, no causal.</b> No hay un mecanismo establecido que vincule ENSO con la ocurrencia de sismos; los estudios que reportan asociaciones son discutidos, y la correlación no implica causalidad. Esta capa no predice sismos.
      </p>
      <p className="note">
        Fase por umbral mensual de ±0,5 °C (no equivale a los episodios oficiales, que exigen persistencia). Conteos con el umbral de magnitud y filtros activos, en meses UTC completos. Fuente:{' '}
        <a href={ENSO_META[index].url} target="_blank" rel="noreferrer">
          {ENSO_META[index].fuente}
        </a>
        . Los últimos valores son estimaciones.
      </p>
    </Fold>
  );
}
