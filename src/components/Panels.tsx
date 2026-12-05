import { Fold } from './Fold';
import { useMemo, useState, type ReactNode } from 'react';
import type { ConnectionState, Filters, PresetKey, Quake, SourceKey, SourceStatus } from '../lib/types';
import type { MergeStats } from '../lib/catalog';
import { PRESETS } from '../lib/usgs';
import { DEPTH_RANGE, MAG_RANGE, depthColor, formatAgo, formatUtc } from '../lib/scales';
import { formatLat, formatLon } from '../lib/geo';
import { REGIONS } from '../lib/regions';
import { HAZARD_LABEL, type HazardType } from '../lib/hazards';
import type { MysteryKind } from '../data/mysteries';
import { ENFEN } from '../data/enfen';
import type { Nino12Row } from '../lib/nino12';

/* ───────────────────────── Barra superior ───────────────────────── */

export function TopBar({
  state,
  sourceStatus,
  lastUpdate,
  now,
  region,
  onRegion,
  onToggleLeft,
  onToggleRight,
  onRetry,
}: {
  state: ConnectionState;
  sourceStatus: Record<SourceKey, SourceStatus> | null;
  lastUpdate: number | null;
  now: number;
  region: string;
  onRegion: (id: string) => void;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onRetry: () => void;
}) {
  const down = sourceStatus ? (Object.keys(sourceStatus) as SourceKey[]).filter((k) => sourceStatus[k] === 'error') : [];
  const label =
    state === 'connecting'
      ? 'Conectando…'
      : state === 'error'
        ? 'Sin conexión con USGS ni EMSC'
        : down.length
          ? `Conectado · sin respuesta de ${down.join(', ')}`
          : 'Conectado · USGS + EMSC';
  return (
    <header className="topbar">
      <button className="icon-btn" onClick={onToggleLeft} aria-label="Mostrar u ocultar filtros y capas" title="Filtros y capas">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M4 6h16M7 12h10M10 18h4" />
        </svg>
      </button>
      <div className="brand">
        <svg className="brand-mark" width="26" height="26" viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <ellipse cx="16" cy="16" rx="13" ry="5.2" transform="rotate(-24 16 16)" stroke="currentColor" strokeWidth="1.4" opacity="0.7" />
          <circle cx="16" cy="16" r="7.2" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="16" cy="16" r="2.2" fill="currentColor" />
        </svg>
        <div className="brand-text">
          <span className="brand-name">ÓRBITA APOCALÍPTICA</span>
          <span className="brand-sub">Observatorio de crisis planetarias</span>
        </div>
      </div>
      <div className="topbar-spacer" />
      <div className={`conn conn-${state}`} role="status">
        <span className="dot" />
        <span className="conn-label">{label}</span>
        {state === 'error' && (
          <button className="link-btn" onClick={onRetry}>
            Reintentar
          </button>
        )}
      </div>
      <div className="updated mono hide-mobile">
        {lastUpdate ? (
          <>
            Actualizado {formatUtc(lastUpdate).slice(11)} <span className="muted">({formatAgo(lastUpdate, now)})</span>
          </>
        ) : (
          '—'
        )}
      </div>
      <label className="select-wrap">
        <span className="sr-only">Región</span>
        <select value={region} onChange={(e) => onRegion(e.target.value)}>
          {REGIONS.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </select>
      </label>
      <button className="icon-btn" onClick={onToggleRight} aria-label="Mostrar u ocultar eventos y detalle" title="Eventos y detalle">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M4 6h16M4 12h16M4 18h10" />
        </svg>
      </button>
    </header>
  );
}

/* ───────────────────────── Panel izquierdo ───────────────────────── */

export interface Analysis {
  on: boolean;
  epsKm: number;
  epsHours: number;
  minPts: number;
}

export interface Layers {
  borders: boolean;
  graticule: boolean;
  atmosphere: boolean;
  autoRotate: boolean;
  plates: boolean;
  ring: boolean;
  /** región Niño 3.4 coloreada por la fase ENSO */
  enso: boolean;
  /** región Niño 1+2 frente a Perú */
  nino12: boolean;
  /** mapa de calor de la anomalía de temperatura del mar */
  sst: boolean;
  /** marcadores de cámaras públicas en vivo */
  cameras: boolean;
  outbreaks: boolean;
  nuclear: boolean;
  cryptid: boolean;
  oopart: boolean;
  place: boolean;
  energy: boolean;
  cult: boolean;
  /** actividad sísmica */
  seismic: boolean;
  /** desastres naturales activos (GDACS), uno por tipo */
  tc: boolean;
  fl: boolean;
  dr: boolean;
  vo: boolean;
  wf: boolean;
  /** exageración vertical de profundidad; 0 = apagado */
  depthScale: number;
}

function Range({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="range">
      <span className="range-head">
        <span>{label}</span>
        <span className="mono">
          {value}
          {unit ?? ''}
        </span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

export function LeftPanel({
  open,
  filters,
  setFilters,
  layers,
  setLayers,
  eventTypes,
  loading,
  fetchInfo,
  sources,
  setSources,
  catalog,
  analysis,
  setAnalysis,
  hazardInfo,
  crisisInfo,
  mysteryCounts,
  nino12Rows,
  onClose,
}: {
  open: boolean;
  filters: Filters;
  setFilters: (f: Filters) => void;
  layers: Layers;
  setLayers: (l: Layers) => void;
  eventTypes: string[];
  loading: boolean;
  fetchInfo: { minMag: number; truncated: boolean; origin: 'live' | 'history' };
  sources: Record<SourceKey, boolean>;
  setSources: (s: Record<SourceKey, boolean>) => void;
  catalog: { status: Record<SourceKey, SourceStatus>; stats: MergeStats } | null;
  analysis: Analysis;
  setAnalysis: (a: Analysis) => void;
  mysteryCounts: Record<MysteryKind, number>;
  nino12Rows: Nino12Row[] | null;
  crisisInfo: { outbreakStatus: 'idle' | 'loading' | 'ok' | 'error'; outbreakCount: number; nuclearCount: number };
  hazardInfo: { status: 'idle' | 'loading' | 'ok' | 'error'; counts: Record<HazardType, number> };
  onClose: () => void;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => setFilters({ ...filters, [k]: v });
  const lay = <K extends keyof Layers>(k: K, v: Layers[K]) => setLayers({ ...layers, [k]: v });

  return (
    <aside className={`panel panel-left ${open ? 'open' : ''}`} aria-label="Filtros y capas">
      <div className="panel-head">
        <span>Filtros y capas</span>
        <button className="link-btn" onClick={onClose}>
          Cerrar
        </button>
      </div>

      <Fold title={<>Periodo {loading && <span className="spinner" aria-label="Cargando" />}</>} defaultOpen>
        <div className="seg">
          {(['24h', '7d', '30d', 'custom'] as PresetKey[]).map((k) => (
            <button key={k} className={filters.preset === k ? 'on' : ''} onClick={() => set('preset', k)}>
              {k === 'custom' ? 'Rango' : PRESETS[k].label}
            </button>
          ))}
        </div>
        {filters.preset === 'custom' && (
          <div className="dates">
            <label>
              <span>Desde</span>
              <input type="date" max={today} value={filters.customStart} onChange={(e) => set('customStart', e.target.value)} />
            </label>
            <label>
              <span>Hasta</span>
              <input type="date" max={today} value={filters.customEnd} onChange={(e) => set('customEnd', e.target.value)} />
            </label>
          </div>
        )}
        <p className="hint">
          {fetchInfo.origin === 'history'
            ? `Datos de la base histórica propia (USGS + EMSC ya unificados), magnitud ≥ ${fetchInfo.minMag}.`
            : `Consulta con magnitud ≥ ${fetchInfo.minMag} (límite de 20 000 eventos por consulta del USGS).`}
        </p>
        {fetchInfo.truncated && <p className="note">Se alcanzó el límite: faltan los eventos más antiguos. Acorte el rango.</p>}
      </Fold>

      <Fold title="Fuentes">
        {(['USGS', 'EMSC'] as SourceKey[]).map((k) => (
          <label key={k} className="check">
            <input type="checkbox" checked={sources[k]} onChange={(e) => setSources({ ...sources, [k]: e.target.checked })} />
            <span>
              {k}
              {catalog && (
                <span className="muted mono">
                  {' '}
                  · {(k === 'USGS' ? catalog.stats.usgs : catalog.stats.emsc).toLocaleString('es')}
                  {catalog.status[k] === 'error' ? ' · sin respuesta' : ''}
                </span>
              )}
            </span>
          </label>
        ))}
        {catalog && (
          <p className="hint">
            {catalog.stats.matched.toLocaleString('es')} eventos coinciden en ambos catálogos y se muestran una sola vez (≤ 30 s, ≤ 100 km,
            ΔM ≤ 0.8). Los campos mostrados provienen de USGS cuando existe.
          </p>
        )}
      </Fold>

      <Fold title="Análisis espacial">
        <label className="check">
          <input type="checkbox" checked={analysis.on} onChange={(e) => setAnalysis({ ...analysis, on: e.target.checked })} />
          <span>Detectar agrupamientos</span>
        </label>
        {analysis.on && (
          <>
            <Range label="Radio" value={analysis.epsKm} min={20} max={300} step={10} unit=" km" onChange={(v) => setAnalysis({ ...analysis, epsKm: v })} />
            <Range label="Ventana de tiempo" value={analysis.epsHours} min={6} max={240} step={6} unit=" h" onChange={(v) => setAnalysis({ ...analysis, epsHours: v })} />
            <Range label="Mínimo de eventos" value={analysis.minPts} min={3} max={30} step={1} onChange={(v) => setAnalysis({ ...analysis, minPts: v })} />
            <p className="hint">Método descriptivo de agrupamiento espacio-temporal. No identifica causas ni anticipa eventos.</p>
          </>
        )}
      </Fold>

      <Fold title="Magnitud">
        <Range
          label="Mínima"
          value={filters.magMin}
          min={MAG_RANGE[0]}
          max={MAG_RANGE[1]}
          step={0.5}
          onChange={(v) => setFilters({ ...filters, magMin: v, magMax: Math.max(v, filters.magMax) })}
        />
        <Range
          label="Máxima"
          value={filters.magMax}
          min={MAG_RANGE[0]}
          max={MAG_RANGE[1]}
          step={0.5}
          onChange={(v) => setFilters({ ...filters, magMax: v, magMin: Math.min(v, filters.magMin) })}
        />
      </Fold>

      <Fold title="Profundidad">
        <Range
          label="Mínima"
          value={filters.depthMin}
          min={DEPTH_RANGE[0]}
          max={DEPTH_RANGE[1]}
          step={10}
          unit=" km"
          onChange={(v) => setFilters({ ...filters, depthMin: v, depthMax: Math.max(v, filters.depthMax) })}
        />
        <Range
          label="Máxima"
          value={filters.depthMax}
          min={DEPTH_RANGE[0]}
          max={DEPTH_RANGE[1]}
          step={10}
          unit=" km"
          onChange={(v) => setFilters({ ...filters, depthMax: v, depthMin: Math.min(v, filters.depthMin) })}
        />
      </Fold>

      <Fold title="Tipo de evento">
        <label className="select-wrap block">
          <span className="sr-only">Tipo de evento</span>
          <select value={filters.eventType} onChange={(e) => set('eventType', e.target.value)}>
            <option value="all">Todos</option>
            {eventTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </Fold>

      <Fold title="Cinturón de Fuego">
        <label className="check">
          <input type="checkbox" checked={filters.nearRing} onChange={(e) => set('nearRing', e.target.checked)} />
          <span>Solo eventos a ≤ 300 km</span>
        </label>
        <p className="hint">Aproximación propia basada en límites de placas PB2002; no es una delimitación oficial.</p>
      </Fold>

      <Fold title="Geofísica" defaultOpen>
        <label className="check">
          <input type="checkbox" checked={layers.seismic} onChange={(e) => lay('seismic', e.target.checked)} />
          <span>Actividad sísmica</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={layers.plates} onChange={(e) => lay('plates', e.target.checked)} />
          <span>Límites de placas</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={layers.ring} onChange={(e) => lay('ring', e.target.checked)} />
          <span>Cinturón de Fuego</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={layers.depthScale > 0} onChange={(e) => lay('depthScale', e.target.checked ? 2 : 0)} />
          <span>Profundidad volumétrica</span>
        </label>
        {layers.depthScale > 0 && (
          <Range label="Exageración vertical" value={layers.depthScale} min={1} max={5} step={0.5} unit="×" onChange={(v) => lay('depthScale', v)} />
        )}
      </Fold>

      <Fold title={<>Clima y desastres {hazardInfo.status === 'loading' && <span className="spinner" aria-label="Cargando" />}</>} defaultOpen>
        <label className="check">
          <input type="checkbox" checked={layers.sst} onChange={(e) => lay('sst', e.target.checked)} />
          <span>Temperatura del océano (anomalía)</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={layers.enso} onChange={(e) => lay('enso', e.target.checked)} />
          <span>Recuadro Niño 3.4</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={layers.nino12} onChange={(e) => lay('nino12', e.target.checked)} />
          <span>El Niño Costero (región Niño 1+2, Perú)</span>
        </label>
        {layers.nino12 && (
          <div className="hint">
            <strong>{ENFEN.estado}</strong> · {ENFEN.comunicado} ({ENFEN.fecha}). {ENFEN.resumen}
            {nino12Rows && nino12Rows.length > 0 && (() => {
              const r = nino12Rows[nino12Rows.length - 1];
              return (
                <>
                  <br />
                  Niño 1+2, {String(r.month).padStart(2, '0')}/{r.year}: {r.sst.toFixed(1)} °C, anomalía {r.anom > 0 ? '+' : ''}
                  {r.anom.toFixed(2)} °C (NOAA).
                </>
              );
            })()}
            <br />
            <a href={ENFEN.noticiaUrl} target="_blank" rel="noreferrer">Comunicado (El Peruano)</a> ·{' '}
            <a href={ENFEN.coleccionUrl} target="_blank" rel="noreferrer">Todos los comunicados</a> ·{' '}
            <a href={ENFEN.avisosUrl} target="_blank" rel="noreferrer">Avisos SENAMHI</a>
            <br />
            Las inundaciones locales (p. ej. Piura) aún no se mapean: INDECI las publica como reportes, sin datos abiertos verificados.
          </div>
        )}
        <label className="check">
          <input type="checkbox" checked={layers.tc} onChange={(e) => lay('tc', e.target.checked)} />
          <span>{HAZARD_LABEL.TC}s <small className="muted">({hazardInfo.counts.TC})</small></span>
        </label>
        <label className="check">
          <input type="checkbox" checked={layers.fl} onChange={(e) => lay('fl', e.target.checked)} />
          <span>{HAZARD_LABEL.FL}s <small className="muted">({hazardInfo.counts.FL})</small></span>
        </label>
        <label className="check">
          <input type="checkbox" checked={layers.vo} onChange={(e) => lay('vo', e.target.checked)} />
          <span>{HAZARD_LABEL.VO}s <small className="muted">({hazardInfo.counts.VO})</small></span>
        </label>
        <label className="check">
          <input type="checkbox" checked={layers.dr} onChange={(e) => lay('dr', e.target.checked)} />
          <span>{HAZARD_LABEL.DR}s <small className="muted">({hazardInfo.counts.DR})</small></span>
        </label>
        <label className="check">
          <input type="checkbox" checked={layers.wf} onChange={(e) => lay('wf', e.target.checked)} />
          <span>{HAZARD_LABEL.WF}s <small className="muted">({hazardInfo.counts.WF})</small></span>
        </label>
        {hazardInfo.status === 'error' && <p className="hint">No se pudo consultar GDACS. Reintenta al recargar.</p>}
        <p className="hint">Eventos de los últimos 30 días con el nivel de alerta publicado por GDACS (ONU / UE).</p>
      </Fold>

      <Fold title="Crisis humana" defaultOpen>
        <label className="check">
          <input type="checkbox" checked={layers.outbreaks} onChange={(e) => lay('outbreaks', e.target.checked)} />
          <span>Brotes y pandemias <small className="muted">({crisisInfo.outbreakCount})</small></span>
        </label>
        {crisisInfo.outbreakStatus === 'error' && <p className="hint">No se pudo consultar a la OMS.</p>}
        <p className="hint">Avisos de la OMS de los últimos 180 días. La OMS no da coordenadas: el marcador va en el centro del país que nombra el aviso (aproximación propia).</p>
        <label className="check">
          <input type="checkbox" checked={layers.nuclear} onChange={(e) => lay('nuclear', e.target.checked)} />
          <span>Centrales nucleares <small className="muted">({crisisInfo.nuclearCount})</small></span>
        </label>
        <p className="hint">Ubicación de reactores civiles (en operación, en construcción, suspendidos). Muestra instalaciones, no un nivel de riesgo.</p>
      </Fold>

      <Fold title="Misterios y folclore">
        <label className="check">
          <input type="checkbox" checked={layers.cryptid} onChange={(e) => lay('cryptid', e.target.checked)} />
          <span>Criptidos <small className="muted">({mysteryCounts.cryptid})</small></span>
        </label>
        <label className="check">
          <input type="checkbox" checked={layers.oopart} onChange={(e) => lay('oopart', e.target.checked)} />
          <span>Objetos fuera de lugar <small className="muted">({mysteryCounts.oopart})</small></span>
        </label>
        <label className="check">
          <input type="checkbox" checked={layers.place} onChange={(e) => lay('place', e.target.checked)} />
          <span>Lugares misteriosos y anomalías <small className="muted">({mysteryCounts.place})</small></span>
        </label>
        <label className="check">
          <input type="checkbox" checked={layers.energy} onChange={(e) => lay('energy', e.target.checked)} />
          <span>Lugares energéticos y portales <small className="muted">({mysteryCounts.energy})</small></span>
        </label>
        <label className="check">
          <input type="checkbox" checked={layers.cult} onChange={(e) => lay('cult', e.target.checked)} />
          <span>Sectas y cultos (hechos históricos) <small className="muted">({mysteryCounts.cult})</small></span>
        </label>
        <p className="hint">Lista curada a mano, no un registro en vivo. Cada ficha indica si es un fenómeno medido, un hecho histórico, folclore sin verificar o algo explicado. No se dibujan radios de acción: no hay una medida con fuente. Las sectas se muestran solo como hechos históricos documentados.</p>
      </Fold>

      <Fold title="Observación">
        <label className="check">
          <input type="checkbox" checked={layers.cameras} onChange={(e) => lay('cameras', e.target.checked)} />
          <span>Cámaras en vivo (volcanes)</span>
        </label>
      </Fold>

      <Fold title="Mapa">
        <label className="check">
          <input type="checkbox" checked={layers.borders} onChange={(e) => lay('borders', e.target.checked)} />
          <span>Fronteras</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={layers.graticule} onChange={(e) => lay('graticule', e.target.checked)} />
          <span>Retícula geográfica</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={layers.atmosphere} onChange={(e) => lay('atmosphere', e.target.checked)} />
          <span>Atmósfera</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={layers.autoRotate} onChange={(e) => lay('autoRotate', e.target.checked)} />
          <span>Rotación automática</span>
        </label>
      </Fold>

      <button
        className="ghost-btn"
        onClick={() =>
          setFilters({
            ...filters,
            magMin: MAG_RANGE[0],
            magMax: MAG_RANGE[1],
            depthMin: DEPTH_RANGE[0],
            depthMax: DEPTH_RANGE[1],
            eventType: 'all',
            nearRing: false,
          })
        }
      >
        Restablecer filtros
      </button>
    </aside>
  );
}

/* ───────────────────────── Panel derecho ───────────────────────── */

function Detail({ q, onClose }: { q: Quake; onClose: () => void }) {
  const c = depthColor(q.depth);
  const rows: [string, ReactNode][] = [
    ['Magnitud', <><b className="big">{q.mag.toFixed(1)}</b> <span className="muted">{q.magType}</span></>],
    ['Ubicación', q.place],
    ['Profundidad', <><span className="swatch" style={{ background: `#${c.getHexString()}` }} />{q.depth.toFixed(1)} km</>],
    ['Fecha y hora', formatUtc(q.time)],
    ['Coordenadas', `${formatLat(q.lat)} · ${formatLon(q.lon)}`],
    ['Estado', q.status === 'reviewed' ? 'Revisado' : q.status === 'automatic' ? 'Automático (preliminar)' : q.status],
    ['Tipo', q.type],
    ['Red', q.net],
    ['Registro actualizado', formatUtc(q.updated)],
  ];
  return (
    <div className="detail">
      <div className="detail-head">
        <h3>Evento seleccionado</h3>
        <button className="link-btn" onClick={onClose}>
          Quitar
        </button>
      </div>
      <dl>
        {rows.map(([k, v]) => (
          <div key={k} className="dl-row">
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="srcs">
        {q.sources.map((r) => (
          <a key={r.source + r.id} href={r.url} target="_blank" rel="noopener noreferrer">
            <b>{r.source}</b>
            <span className="mono">
              M{r.mag.toFixed(1)} {r.magType} · {r.depth.toFixed(0)} km
            </span>
          </a>
        ))}
      </div>
      {q.tsunami && <p className="note">El USGS marca este evento con indicador de tsunami. Consulte los avisos oficiales.</p>}
      <a className="ext-link" href={q.url} target="_blank" rel="noopener noreferrer">
        Ver registro científico original ({q.sources[0].source}) ↗
      </a>
    </div>
  );
}

function Stats({ quakes }: { quakes: Quake[] }) {
  const s = useMemo(() => {
    const n = quakes.length;
    let max: Quake | null = null;
    let depthSum = 0;
    let m5 = 0;
    let m6 = 0;
    const bins = new Array(9).fill(0) as number[];
    for (const q of quakes) {
      if (!max || q.mag > max.mag) max = q;
      depthSum += q.depth;
      if (q.mag >= 5) m5++;
      if (q.mag >= 6) m6++;
      bins[Math.min(8, Math.max(0, Math.floor(q.mag)))]++;
    }
    return { n, max, meanDepth: n ? depthSum / n : 0, m5, m6, bins, peak: Math.max(1, ...bins) };
  }, [quakes]);

  return (
    <Fold title="Estadísticas del periodo">
      <div className="stats">
        <div>
          <span className="stat-v mono">{s.n.toLocaleString('es')}</span>
          <span className="stat-k">eventos</span>
        </div>
        <div>
          <span className="stat-v mono">{s.max ? s.max.mag.toFixed(1) : '—'}</span>
          <span className="stat-k">mayor magnitud</span>
        </div>
        <div>
          <span className="stat-v mono">{s.n ? s.meanDepth.toFixed(0) : '—'}</span>
          <span className="stat-k">prof. media (km)</span>
        </div>
        <div>
          <span className="stat-v mono">
            {s.m5}
            <span className="muted"> / {s.m6}</span>
          </span>
          <span className="stat-k">M≥5 / M≥6</span>
        </div>
      </div>
      <div className="hist" aria-label="Distribución por magnitud">
        {s.bins.map((v, i) => (
          <div key={i} className="hist-col" title={`M${i}–${i + 1}: ${v}`}>
            <div className="hist-bar" style={{ height: `${(v / s.peak) * 100}%` }} />
            <span>{i}</span>
          </div>
        ))}
      </div>
    </Fold>
  );
}

export interface RegionStat {
  id: string;
  label: string;
  count: number;
  maxMag: number | null;
  meanDepth: number;
}

function RegionStats({ rows, active, onRegion }: { rows: RegionStat[]; active: string; onRegion: (id: string) => void }) {
  return (
    <Fold title="Por región">
      <table className="rtable">
        <thead>
          <tr>
            <th>Región</th>
            <th>N</th>
            <th>M máx</th>
            <th>Prof.</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={active === r.id ? 'sel' : ''} onClick={() => onRegion(r.id)}>
              <td>{r.label}</td>
              <td className="mono">{r.count.toLocaleString('es')}</td>
              <td className="mono">{r.maxMag === null ? '—' : r.maxMag.toFixed(1)}</td>
              <td className="mono">{r.count ? r.meanDepth.toFixed(0) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="hint">Cajas aproximadas que pueden solaparse. Respeta los filtros de periodo, magnitud, profundidad y tipo.</p>
    </Fold>
  );
}

export function RightPanel({
  open,
  quakes,
  selected,
  now,
  regionStats,
  region,
  onRegion,
  onSelect,
  onClose,
  children,
}: {
  children?: ReactNode;
  open: boolean;
  quakes: Quake[];
  selected: Quake | null;
  now: number;
  regionStats: RegionStat[];
  region: string;
  onRegion: (id: string) => void;
  onSelect: (q: Quake | null) => void;
  onClose: () => void;
}) {
  const [sort, setSort] = useState<'time' | 'mag'>('time');
  const list = useMemo(() => {
    const arr = [...quakes];
    arr.sort((a, b) => (sort === 'time' ? b.time - a.time : b.mag - a.mag));
    return arr.slice(0, 60);
  }, [quakes, sort]);

  return (
    <aside className={`panel panel-right ${open ? 'open' : ''}`} aria-label="Eventos y detalle">
      <div className="panel-head">
        <span>Eventos</span>
        <button className="link-btn" onClick={onClose}>
          Cerrar
        </button>
      </div>

      {selected && <Detail q={selected} onClose={() => onSelect(null)} />}

      <Stats quakes={quakes} />

      <RegionStats rows={regionStats} active={region} onRegion={onRegion} />

      {children}

      <section className="grow">
        <div className="list-head">
          <h3>Eventos</h3>
          <div className="seg small">
            <button className={sort === 'time' ? 'on' : ''} onClick={() => setSort('time')}>
              Recientes
            </button>
            <button className={sort === 'mag' ? 'on' : ''} onClick={() => setSort('mag')}>
              Mayor M
            </button>
          </div>
        </div>
        <ul className="events">
          {list.length === 0 && <li className="empty">Sin eventos con los filtros actuales.</li>}
          {list.map((q) => (
            <li key={q.id}>
              <button className={`event ${selected?.id === q.id ? 'sel' : ''}`} onClick={() => onSelect(q)}>
                <span className="ev-mag mono" style={{ color: `#${depthColor(q.depth).getHexString()}` }}>
                  {q.mag.toFixed(1)}
                </span>
                <span className="ev-body">
                  <span className="ev-place">{q.place}</span>
                  <span className="ev-meta mono">
                    {q.depth.toFixed(0)} km · {formatAgo(q.time, now)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <p className="disclaimer">
        Fuentes: USGS Earthquake Hazards Program y EMSC (SeismicPortal). Los datos preliminares pueden ser revisados por las agencias sismológicas.
        ÓRBITA APOCALÍPTICA es una herramienta de exploración: no predice eventos ni emite alertas oficiales.
        Límites de placas: Bird (2003), modelo PB2002, vía fraxen/tectonicplates (ODC-By).
      </p>
    </aside>
  );
}
