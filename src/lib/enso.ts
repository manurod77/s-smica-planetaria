import raw from '../data/enso.json';

/**
 * Capa ENSO (El Niño–Oscilación del Sur).
 * Series mensuales de NOAA CPC incluidas en la app (src/data/enso.json): RONI (índice oficial desde 2026) y ONI (ERSST v6).
 * Valor mensual = promedio móvil de 3 meses centrado en ese mes.
 */

export type EnsoIndex = 'roni' | 'oni';
export type EnsoPhase = 'nino' | 'nina' | 'neutro';
export type PhaseFilter = 'all' | EnsoPhase;

export const ENSO_THRESHOLD = 0.5; // °C
export const PHASE_LABEL: Record<EnsoPhase, string> = { nino: 'El Niño', nina: 'La Niña', neutro: 'Neutro' };
export const PHASE_COLOR: Record<EnsoPhase, string> = { nino: '#ef6b4a', nina: '#4aa3ef', neutro: '#5b6878' };

const START_YEAR = Number(raw.inicio.slice(0, 4));
const SERIES: Record<EnsoIndex, number[]> = { roni: raw.roni.valores, oni: raw.oni.valores };
export const ENSO_META: Record<EnsoIndex, { fuente: string; url: string }> = {
  roni: { fuente: raw.roni.fuente, url: raw.roni.url },
  oni: { fuente: raw.oni.fuente, url: raw.oni.url },
};

/** Índice de mes (0 = enero de 1950) de un instante UTC. */
export function monthIdx(ms: number): number {
  const d = new Date(ms);
  return (d.getUTCFullYear() - START_YEAR) * 12 + d.getUTCMonth();
}
/** Inicio (ms UTC) del mes con índice i. */
export function monthStart(i: number): number {
  return Date.UTC(START_YEAR + Math.floor(i / 12), ((i % 12) + 12) % 12, 1);
}
export const lastMonthIdx = (index: EnsoIndex): number => SERIES[index].length - 1;

export function ensoValue(ms: number, index: EnsoIndex): number | null {
  const i = monthIdx(ms);
  const s = SERIES[index];
  return i >= 0 && i < s.length ? s[i] : null;
}

export function phaseOfValue(v: number | null): EnsoPhase | null {
  if (v === null) return null;
  if (v >= ENSO_THRESHOLD) return 'nino';
  if (v <= -ENSO_THRESHOLD) return 'nina';
  return 'neutro';
}
export const phaseAt = (ms: number, index: EnsoIndex): EnsoPhase | null => phaseOfValue(ensoValue(ms, index));

export interface PhaseSegment {
  from: number;
  to: number;
  phase: EnsoPhase;
  value: number;
}

/** Tramos de fase (por mes) que cubren [start, end]; los meses sin dato se omiten. */
export function phaseSegments(start: number, end: number, index: EnsoIndex): PhaseSegment[] {
  const out: PhaseSegment[] = [];
  const s = SERIES[index];
  for (let i = Math.max(0, monthIdx(start)); i <= monthIdx(end) && i < s.length; i++) {
    const phase = phaseOfValue(s[i])!;
    const from = Math.max(start, monthStart(i));
    const to = Math.min(end, monthStart(i + 1));
    const last = out[out.length - 1];
    if (last && last.phase === phase && last.to === from) {
      last.to = to;
      last.value = s[i];
    } else out.push({ from, to, phase, value: s[i] });
  }
  return out;
}

/* ───────────── Serie mensual y correlación ───────────── */

export interface MonthPoint {
  idx: number;
  t: number;
  count: number;
  enso: number;
  phase: EnsoPhase;
}

/** Conteo mensual de eventos en meses UTC completos dentro de [start, end] y con dato ENSO. */
export function monthlySeries(times: number[], start: number, end: number, index: EnsoIndex): MonthPoint[] {
  const s = SERIES[index];
  const first = monthIdx(start) + (start > monthStart(monthIdx(start)) ? 1 : 0);
  let lastI = monthIdx(end) - 1; // el mes del instante final queda incompleto salvo que end sea 1.º de mes
  if (end >= monthStart(monthIdx(end) + 1)) lastI = monthIdx(end);
  lastI = Math.min(lastI, s.length - 1);
  if (lastI < first || first < 0) return [];
  const counts = new Array(lastI - first + 1).fill(0) as number[];
  for (const t of times) {
    const i = monthIdx(t) - first;
    if (i >= 0 && i < counts.length) counts[i]++;
  }
  return counts.map((count, k) => {
    const idx = first + k;
    return { idx, t: monthStart(idx), count, enso: s[idx], phase: phaseOfValue(s[idx])! };
  });
}

function ranks(v: number[]): number[] {
  const order = v.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
  const r = new Array(v.length).fill(0) as number[];
  for (let i = 0; i < order.length; ) {
    let j = i;
    while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[order[k][1]] = avg;
    i = j + 1;
  }
  return r;
}

export function pearson(a: number[], b: number[]): number | null {
  const n = a.length;
  if (n < 3 || b.length !== n) return null;
  const ma = a.reduce((s, x) => s + x, 0) / n;
  const mb = b.reduce((s, x) => s + x, 0) / n;
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < n; i++) {
    const da = a[i] - ma;
    const db = b[i] - mb;
    sab += da * db;
    saa += da * da;
    sbb += db * db;
  }
  return saa === 0 || sbb === 0 ? null : sab / Math.sqrt(saa * sbb);
}

/** Correlación de Spearman (rangos): robusta a los meses con enjambres de réplicas. */
export function spearman(a: number[], b: number[]): number | null {
  return pearson(ranks(a), ranks(b));
}

export interface LagResult {
  lag: number;
  r: number | null;
  n: number;
  /** semiancho aproximado de la banda al 95 % bajo independencia, con muestra efectiva por autocorrelación */
  band: number;
}

const MIN_PAIRS = 18;

/**
 * Spearman entre el índice ENSO en el mes m y el conteo sísmico en el mes m + lag.
 * lag > 0: la sismicidad va DESPUÉS del índice; lag < 0: la sismicidad va ANTES.
 */
export function lagCorrelations(points: MonthPoint[], maxLag = 24): LagResult[] {
  const x = points.map((p) => p.enso);
  const y = points.map((p) => p.count);
  const out: LagResult[] = [];
  for (let lag = -maxLag; lag <= maxLag; lag++) {
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const j = i + lag;
      if (j >= 0 && j < points.length) {
        xs.push(x[i]);
        ys.push(y[j]);
      }
    }
    if (xs.length < MIN_PAIRS) continue;
    const r = spearman(xs, ys);
    const r1x = pearson(xs.slice(0, -1), xs.slice(1)) ?? 0;
    const r1y = pearson(ranks(ys).slice(0, -1), ranks(ys).slice(1)) ?? 0;
    const f = Math.max(0, Math.min(0.98, r1x * r1y));
    const nEff = Math.max(6, (xs.length * (1 - f)) / (1 + f));
    out.push({ lag, r, n: xs.length, band: 1.96 / Math.sqrt(nEff - 1) });
  }
  return out;
}

export interface PhaseStat {
  phase: EnsoPhase;
  months: number;
  median: number | null;
  mean: number | null;
}

export function phaseStats(points: MonthPoint[]): PhaseStat[] {
  return (['nino', 'nina', 'neutro'] as const).map((phase) => {
    const c = points.filter((p) => p.phase === phase).map((p) => p.count).sort((a, b) => a - b);
    const n = c.length;
    const median = n === 0 ? null : n % 2 ? c[(n - 1) / 2] : (c[n / 2 - 1] + c[n / 2]) / 2;
    return { phase, months: n, median, mean: n ? c.reduce((s, x) => s + x, 0) / n : null };
  });
}

/** Mínimo de meses completos para mostrar correlación. */
export const MIN_MONTHS = 36;
