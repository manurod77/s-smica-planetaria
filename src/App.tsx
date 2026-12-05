import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Globe, type FocusTarget } from './components/Globe';
import { BottomBar } from './components/BottomBar';
import { LeftPanel, RightPanel, TopBar, type Analysis, type Layers, type RegionStat } from './components/Panels';
import { PRESETS, minMagForSpan } from './lib/usgs';
import { fetchCatalog, hasSource, type CatalogResult } from './lib/catalog';
import { fetchHistory, probeHistory, type HistoryInfo } from './lib/history';
import { findClusters, type Cluster } from './lib/cluster';
import { metrics } from './lib/compare';
import { ClusterSection, CompareSection, type CompareMode } from './components/Analysis';
import { SST_GRADIENT, SST_RANGE, SST_SOURCE, sstMonthFor } from './lib/sst';
import { CAMERAS, type LiveCamera } from './data/cameras';
import { CameraViewer, CamerasSection } from './components/Cameras';
import { HazardCard } from './components/HazardCard';
import { fetchNino12, type Nino12Row } from './lib/nino12';
import { PointCard } from './components/PointCard';
import { KIND_COLOR, KIND_LABEL, MYSTERIES, VERDICT_LABEL, type MysteryKind } from './data/mysteries';
import { fetchOutbreaks, NUCLEAR_LABEL, NUCLEAR_PLANTS, NUCLEAR_SOURCE, OUTBREAK_SOURCE, type Outbreak } from './lib/crisis';
import { fetchHazards, type Hazard, type HazardType } from './lib/hazards';
import { EnsoSection } from './components/Enso';
import { PHASE_COLOR, PHASE_LABEL, ensoValue, phaseAt, phaseOfValue, phaseSegments, type EnsoIndex, type PhaseFilter } from './lib/enso';
import { getRegion, REGIONS } from './lib/regions';
import { inBBox } from './lib/geo';
import { nearRing } from './lib/tectonics';
import type { ConnectionState, Filters, Quake, SourceKey, TrailMode } from './lib/types';

const REFRESH_MS = 5 * 60 * 1000;
const PLAYBACK_MS = 20_000; // duración de una reproducción completa a 1×
const TRAIL_FRACTION = 0.12;
const DAY = 86_400_000;
const isNarrow = () => window.matchMedia('(max-width: 820px)').matches;
/** En pantallas verticales el ancho limita el encuadre: se aleja la cámara. */
const fit = (d: number) => (window.innerWidth < window.innerHeight ? d * 1.5 : d);
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);

function makeDefaults(): Filters {
  const t = Date.now();
  return {
    preset: '24h',
    customStart: ymd(t - 90 * DAY),
    customEnd: ymd(t),
    magMin: -2,
    magMax: 9,
    depthMin: -10,
    depthMax: 700,
    region: 'global',
    eventType: 'all',
    nearRing: false,
  };
}

function resolveRange(f: Filters): { start: number; end: number } | null {
  if (f.preset !== 'custom') {
    const end = Date.now();
    return { start: end - PRESETS[f.preset].ms, end };
  }
  const s = Date.parse(`${f.customStart}T00:00:00Z`);
  const e = Date.parse(`${f.customEnd}T00:00:00Z`) + DAY;
  if (!Number.isFinite(s) || !Number.isFinite(e)) return null;
  const end = Math.min(e, Date.now());
  return s < end ? { start: s, end } : null;
}

const EMPTY: CatalogResult = {
  items: [],
  start: Date.now() - DAY,
  end: Date.now(),
  minMag: -2,
  truncated: false,
  status: { USGS: 'ok', EMSC: 'ok' },
  stats: { usgs: 0, emsc: 0, matched: 0 },
};

export function App() {
  const [filters, setFilters] = useState<Filters>(makeDefaults);
  const [data, setData] = useState<CatalogResult>(EMPTY);
  const [hasData, setHasData] = useState(false);
  const [sources, setSources] = useState<Record<SourceKey, boolean>>({ USGS: true, EMSC: true });
  const [analysis, setAnalysis] = useState<Analysis>({ on: false, epsKm: 50, epsHours: 48, minPts: 10 });
  const [clusterId, setClusterId] = useState<number | null>(null);
  const [camId, setCamId] = useState<string | null>(null);
  const [hazardsAll, setHazardsAll] = useState<Hazard[]>([]);
  const [hazardStatus, setHazardStatus] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle');
  const [hazardId, setHazardId] = useState<string | null>(null);
  const [outbreaksAll, setOutbreaksAll] = useState<Outbreak[]>([]);
  const [outbreakStatus, setOutbreakStatus] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle');
  const [pointKey, setPointKey] = useState<string | null>(null);
  const [ensoIndex, setEnsoIndex] = useState<EnsoIndex>('roni');
  const [ensoPhase, setEnsoPhase] = useState<PhaseFilter>('all');
  const [compareMode, setCompareMode] = useState<CompareMode>('off');
  const [regionA, setRegionA] = useState('sudamerica');
  const [regionB, setRegionB] = useState('asia');
  const [prev, setPrev] = useState<CatalogResult | null>(null);
  const [prevLoading, setPrevLoading] = useState(false);
  const [state, setState] = useState<ConnectionState>('connecting');
  const [loading, setLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [refreshTick, setRefreshTick] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [leftOpen, setLeftOpen] = useState(() => !isNarrow());
  const [rightOpen, setRightOpen] = useState(() => !isNarrow());
  const [layers, setLayers] = useState<Layers>({
    borders: true,
    graticule: true,
    atmosphere: true,
    autoRotate: false,
    plates: true,
    ring: true,
    enso: false,
    sst: true,
    cameras: true,
    outbreaks: true,
    nuclear: false,
    nino12: true,
    cryptid: false,
    oopart: false,
    place: false,
    energy: false,
    cult: false,
    seismic: true,
    tc: true,
    fl: true,
    dr: false,
    vo: true,
    wf: false,
    depthScale: 0,
  });
  const [focus, setFocus] = useState<FocusTarget>(() => {
    const f = getRegion('global').focus;
    return { ...f, distance: fit(f.distance), token: 0 };
  });
  const [cursor, setCursorState] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [trail, setTrail] = useState<TrailMode>('estela');
  const tokenRef = useRef(0);
  const [zoom, setZoom] = useState<{ dir: 1 | -1; token: number }>({ dir: 1, token: 0 });
  const [navHint, setNavHint] = useState(true);
  useEffect(() => {
    const t = window.setTimeout(() => setNavHint(false), 12000);
    return () => window.clearTimeout(t);
  }, []);
  const [history, setHistory] = useState<HistoryInfo | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    probeHistory(ctrl.signal).then(setHistory);
    return () => ctrl.abort();
  }, []);

  const cursorRef = useRef<number | null>(null);

  const setCursor = useCallback((c: number | null) => {
    cursorRef.current = c;
    setCursorState(c);
  }, []);

  // Al cambiar el periodo se detiene la reproducción y se vuelve a la vista completa.
  useEffect(() => {
    setCursor(null);
    setPlaying(false);
  }, [filters.preset, filters.customStart, filters.customEnd, setCursor]);

  // Consumo de la API pública del USGS: al cambiar el periodo y de forma periódica.
  useEffect(() => {
    const range = resolveRange(filters);
    if (!range) return;
    const ctrl = new AbortController();
    setLoading(true);
    setState((s) => (s === 'online' ? s : 'connecting'));
    // Rango personalizado dentro de la cobertura de la base propia → se usa esa; si falla, se vuelve a las APIs en vivo.
    const inHistory =
      filters.preset === 'custom' && history !== null && range.start >= history.from - DAY && range.end <= history.to + DAY;
    const load = inHistory
      ? fetchHistory(range.start, range.end, minMagForSpan(range.end - range.start), ctrl.signal).catch((err: unknown) => {
          if ((err as { name?: string }).name === 'AbortError') throw err;
          return fetchCatalog(range.start, range.end, ctrl.signal);
        })
      : fetchCatalog(range.start, range.end, ctrl.signal);
    load
      .then((res) => {
        setData(res);
        setHasData(true);
        setState('online');
        const t = Date.now();
        setLastUpdate(t);
        setNow(t);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if ((err as { name?: string }).name === 'AbortError') return;
        setState('error');
        setLoading(false);
      });
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.preset, filters.customStart, filters.customEnd, refreshTick, history]);

  // Comparación temporal: mismo tamaño de rango inmediatamente anterior, con la misma magnitud mínima consultada.
  useEffect(() => {
    if (compareMode !== 'previous' || !hasData) {
      setPrev(null);
      return;
    }
    const ctrl = new AbortController();
    const span = data.end - data.start;
    setPrevLoading(true);
    fetchCatalog(data.start - span, data.start, ctrl.signal, data.minMag)
      .then((r) => {
        setPrev(r);
        setPrevLoading(false);
      })
      .catch((err: unknown) => {
        if ((err as { name?: string }).name === 'AbortError') return;
        setPrev(null);
        setPrevLoading(false);
      });
    return () => ctrl.abort();
  }, [compareMode, hasData, data.start, data.end, data.minMag]);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (!cursorRef.current) setRefreshTick((n) => n + 1);
    }, REFRESH_MS);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  // Reproducción histórica: avanza el cursor temporal (~20 actualizaciones por segundo).
  useEffect(() => {
    if (!playing) return;
    const span = Math.max(1, data.end - data.start);
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const tick = (t: number) => {
      acc += t - last;
      last = t;
      if (acc >= 50) {
        const cur = cursorRef.current ?? data.start;
        const next = cur + (acc / (PLAYBACK_MS / speed)) * span;
        acc = 0;
        if (next >= data.end) {
          setCursor(null);
          setPlaying(false);
          return;
        }
        setCursor(next);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, data.start, data.end, setCursor]);

  const eventTypes = useMemo(() => Array.from(new Set(data.items.map((q) => q.type))).sort(), [data.items]);

  /** Eventos que pasan magnitud, profundidad, tipo y Cinturón de Fuego (sin fase ENSO, recorte regional ni temporal). */
  const passesBase = useCallback(
    (q: Quake) =>
      ((sources.USGS && hasSource(q, 'USGS')) || (sources.EMSC && hasSource(q, 'EMSC'))) &&
      q.mag >= filters.magMin &&
      q.mag <= filters.magMax &&
      q.depth >= filters.depthMin &&
      q.depth <= filters.depthMax &&
      (filters.eventType === 'all' || q.type === filters.eventType) &&
      (!filters.nearRing || nearRing(q.lat, q.lon)),
    [sources, filters.magMin, filters.magMax, filters.depthMin, filters.depthMax, filters.eventType, filters.nearRing],
  );
  /** Igual que passesBase y además la fase ENSO elegida (si hay una). */
  const passes = useCallback(
    (q: Quake) => passesBase(q) && (ensoPhase === 'all' || phaseAt(q.time, ensoIndex) === ensoPhase),
    [passesBase, ensoPhase, ensoIndex],
  );

  const common = useMemo(() => data.items.filter(passes), [data.items, passes]);
  const baseFiltered = useMemo(() => {
    const region = getRegion(filters.region);
    return region.bbox ? common.filter((q) => inBBox(q.lat, q.lon, region.bbox!)) : common;
  }, [common, filters.region]);

  const span = Math.max(1, data.end - data.start);

  const clusters = useMemo<Cluster[]>(
    () => (analysis.on ? findClusters(baseFiltered, analysis.epsKm, analysis.epsHours * 3_600_000, analysis.minPts) : []),
    [analysis.on, analysis.epsKm, analysis.epsHours, analysis.minPts, baseFiltered],
  );
  useEffect(() => setClusterId(null), [clusters]);
  const activeCluster = useMemo(() => clusters.find((c) => c.id === clusterId) ?? null, [clusters, clusterId]);
  const viewBase = activeCluster ? activeCluster.members : baseFiltered;

  const visible = useMemo<Quake[]>(() => {
    if (cursor === null) return viewBase;
    const lo = trail === 'estela' ? cursor - span * TRAIL_FRACTION : -Infinity;
    return viewBase.filter((q) => q.time <= cursor && q.time >= lo);
  }, [viewBase, cursor, trail, span]);

  const clusterMarks = useMemo(
    () =>
      (activeCluster ? [activeCluster] : clusters.slice(0, 15)).map((c) => ({
        id: c.id,
        lat: c.lat,
        lon: c.lon,
        radiusKm: c.radiusKm,
        selected: activeCluster?.id === c.id,
      })),
    [clusters, activeCluster],
  );

  // Comparación: A/B según el modo.
  const regionPass = useCallback(
    (id: string) => {
      const bb = getRegion(id).bbox;
      return (q: Quake) => !bb || inBBox(q.lat, q.lon, bb);
    },
    [],
  );
  /** Instantes de los eventos para el análisis ENSO: todos los filtros salvo la fase. */
  const ensoTimes = useMemo(() => {
    const rp = regionPass(filters.region);
    return data.items.filter((q) => passesBase(q) && rp(q)).map((q) => q.time);
  }, [data.items, passesBase, regionPass, filters.region]);
  const ensoSegs = useMemo(() => phaseSegments(data.start, data.end, ensoIndex), [data.start, data.end, ensoIndex]);

  const compareData = useMemo(() => {
    if (compareMode === 'previous') {
      const rp = regionPass(filters.region);
      const prevItems = prev ? prev.items.filter((q) => passes(q) && rp(q)) : null;
      return {
        a: metrics(baseFiltered, span),
        b: prevItems ? metrics(prevItems, prev!.end - prev!.start) : null,
        labelA: 'periodo actual',
        labelB: 'periodo anterior de igual duración',
      };
    }
    if (compareMode === 'regions') {
      const pa = regionPass(regionA);
      const pb = regionPass(regionB);
      return {
        a: metrics(common.filter(pa), span),
        b: metrics(common.filter(pb), span),
        labelA: getRegion(regionA).label,
        labelB: getRegion(regionB).label,
      };
    }
    return { a: null, b: null, labelA: '', labelB: '' };
  }, [compareMode, prev, passes, regionPass, filters.region, baseFiltered, common, regionA, regionB, span]);

  const regionStats = useMemo<RegionStat[]>(() => {
    const rows: RegionStat[] = [];
    for (const r of REGIONS) {
      if (r.id === 'cinturon') continue;
      let count = 0;
      let max: number | null = null;
      let depthSum = 0;
      for (const q of common) {
        if (r.bbox && !inBBox(q.lat, q.lon, r.bbox)) continue;
        count++;
        depthSum += q.depth;
        if (max === null || q.mag > max) max = q.mag;
      }
      rows.push({ id: r.id, label: r.label, count, maxMag: max, meanDepth: count ? depthSum / count : 0 });
    }
    return rows;
  }, [common]);

  const times = useMemo(() => viewBase.map((q) => q.time), [viewBase]);
  const selected = useMemo(() => visible.find((q) => q.id === selectedId) ?? null, [visible, selectedId]);

  const flyTo = useCallback((lat: number, lon: number, distance: number) => {
    tokenRef.current += 1;
    setFocus({ lat, lon, distance, token: tokenRef.current });
  }, []);

  const onRegion = (id: string) => {
    setFilters((f) => ({ ...f, region: id, nearRing: id === 'cinturon' }));
    const r = getRegion(id);
    flyTo(r.focus.lat, r.focus.lon, fit(r.focus.distance));
  };

  const selectFromGlobe = (q: Quake | null) => {
    setSelectedId(q ? q.id : null);
    if (q && isNarrow()) {
      setRightOpen(true);
      setLeftOpen(false);
    }
  };

  const selectFromList = (q: Quake | null) => {
    setSelectedId(q ? q.id : null);
    if (q) {
      flyTo(q.lat, q.lon, fit(1.7));
      if (isNarrow()) setRightOpen(false);
    }
  };

  const selectCluster = (c: Cluster | null) => {
    setClusterId(c ? c.id : null);
    setSelectedId(null);
    if (c) flyTo(c.lat, c.lon, fit(Math.min(3.2, Math.max(1.5, 1.3 + c.radiusKm / 2500))));
  };

  const onPlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (cursorRef.current === null) setCursor(data.start);
    setPlaying(true);
  };

  const refTime = cursor ?? data.end;
  /** índice ENSO en el instante mostrado (cursor de la línea de tiempo o fin del periodo) */
  const ensoNow = ensoValue(refTime, ensoIndex);
  const sstNow = sstMonthFor(refTime);
  const anyHazard = layers.tc || layers.fl || layers.dr || layers.vo || layers.wf;
  const hazardStarted = useRef(false);
  useEffect(() => {
    if (!anyHazard || hazardStarted.current) return;
    hazardStarted.current = true;
    setHazardStatus('loading');
    fetchHazards()
      .then((h) => {
        setHazardsAll(h);
        setHazardStatus('ok');
      })
      .catch(() => setHazardStatus('error'));
  }, [anyHazard]);
  const outbreakStarted = useRef(false);
  useEffect(() => {
    if (!layers.outbreaks || outbreakStarted.current) return;
    outbreakStarted.current = true;
    setOutbreakStatus('loading');
    fetchOutbreaks()
      .then((o) => {
        setOutbreaksAll(o);
        setOutbreakStatus('ok');
      })
      .catch(() => setOutbreakStatus('error'));
  }, [layers.outbreaks]);
  const [nino12Rows, setNino12Rows] = useState<Nino12Row[] | null>(null);
  const nino12Started = useRef(false);
  useEffect(() => {
    if (!layers.nino12 || nino12Started.current) return;
    nino12Started.current = true;
    fetchNino12().then(setNino12Rows).catch(() => setNino12Rows(null));
  }, [layers.nino12]);
  const mysteryCounts = useMemo(() => {
    const c: Record<MysteryKind, number> = { cryptid: 0, oopart: 0, place: 0, energy: 0, cult: 0 };
    for (const m of MYSTERIES) c[m.kind]++;
    return c;
  }, []);
  const openPoint = (key: string) => {
    const [k, ...r] = key.split(':');
    const id = r.join(':');
    const at =
      k === 'mystery' ? MYSTERIES.find((x) => x.id === id) : k === 'outbreak' ? outbreaksAll.find((x) => x.id === id) : NUCLEAR_PLANTS.find((x) => String(x.id) === id);
    if (at) flyTo(at.lat, at.lon, fit(2.1));
    setCamId(null);
    setHazardId(null);
    setPointKey(key);
    setLeftOpen(false);
    if (isNarrow()) setRightOpen(false);
  };
  const pointCard = (() => {
    if (!pointKey) return null;
    const [kind, ...rest] = pointKey.split(':');
    const id = rest.join(':');
    if (kind === 'outbreak') {
      const o = outbreaksAll.find((x) => x.id === id);
      if (!o) return null;
      return {
        title: o.disease,
        sub: o.country,
        lines: [`Aviso del ${new Date(o.date).toISOString().slice(0, 10)}`, o.title],
        href: o.url,
        hrefLabel: 'Aviso en la OMS',
        source: OUTBREAK_SOURCE,
        note: 'Ubicación aproximada: centro del país nombrado en el aviso.',
      };
    }
    if (kind === 'mystery') {
      const m = MYSTERIES.find((x) => x.id === id);
      if (!m) return null;
      return {
        title: m.name,
        sub: `${KIND_LABEL[m.kind]} · ${m.place}`,
        lines: [...(m.when ? [`Periodo: ${m.when}`] : []), m.text],
        badge: VERDICT_LABEL[m.verdict],
        accent: KIND_COLOR[m.kind],
        wiki: m.url.startsWith('https://en.wikipedia.org/wiki/') ? m.url.split('/wiki/')[1] : undefined,
        href: m.url,
        hrefLabel: 'Leer el artículo en Wikipedia',
        source: { name: 'Wikipedia', url: 'https://www.wikipedia.org' },
        note: m.approx ? 'Ubicación aproximada de una región o de un sitio no puntual.' : 'Lista curada a mano.',
      };
    }
    const p = NUCLEAR_PLANTS.find((x) => String(x.id) === id);
    if (!p) return null;
    return {
      title: p.name,
      sub: `${NUCLEAR_LABEL[p.status]} · ${p.country}`,
      lines: [[p.type, p.mwe ? `${p.mwe} MWe` : null].filter(Boolean).join(' · ') || 'Sin detalle de reactor'],
      href: p.iaea ? `https://pris.iaea.org/PRIS/CountryStatistics/ReactorDetails.aspx?current=${p.iaea}` : NUCLEAR_SOURCE.url,
      hrefLabel: p.iaea ? 'Ficha en IAEA PRIS' : 'Base de datos',
      source: NUCLEAR_SOURCE,
      note: 'Ubicación de la instalación; no indica nivel de riesgo.',
    };
  })();
  const hazardsShown = useMemo(() => {
    const on: Record<HazardType, boolean> = { TC: layers.tc, FL: layers.fl, DR: layers.dr, VO: layers.vo, WF: layers.wf };
    return hazardsAll.filter((h) => on[h.type]);
  }, [hazardsAll, layers.tc, layers.fl, layers.dr, layers.vo, layers.wf]);
  const hazardCounts = useMemo(() => {
    const c: Record<HazardType, number> = { TC: 0, FL: 0, DR: 0, VO: 0, WF: 0 };
    for (const h of hazardsAll) c[h.type]++;
    return c;
  }, [hazardsAll]);
  const hazard = hazardsAll.find((h) => h.id === hazardId) ?? null;
  const openHazard = (id: string) => {
    setCamId(null);
    setPointKey(null);
    setHazardId(id);
    setLeftOpen(false);
    if (isNarrow()) setRightOpen(false);
  };
  const camera = CAMERAS.find((c) => c.id === camId) ?? null;
  const openCamera = (id: string) => {
    setHazardId(null);
    setPointKey(null);
    setCamId(id);
    setLeftOpen(false);
    if (isNarrow()) setRightOpen(false);
  };
  const pickCamera = (c: LiveCamera) => {
    flyTo(c.lat, c.lon, fit(3.2));
    openCamera(c.id);
  };
  const brightWindow = cursor !== null && trail === 'estela' ? span * TRAIL_FRACTION : span;

  return (
    <div className="app">
      <div className="stage">
        <Globe
          clusterMarks={clusterMarks}
          quakes={visible}
          capacity={data.items.length}
          refTime={refTime}
          windowMs={brightWindow}
          selected={selected}
          focus={focus}
          zoom={zoom}
          layers={layers}
          enso={ensoNow}
          sstMonth={sstNow.index}
          outbreaks={outbreaksAll}
          nuclear={NUCLEAR_PLANTS}
          mysteries={MYSTERIES}
          pointKey={pointKey}
          onPoint={openPoint}
          hazards={hazardsShown}
          hazardId={hazardId}
          onHazard={openHazard}
          cams={CAMERAS}
          camId={camId}
          onCamera={openCamera}
          indexLabel={ensoIndex.toUpperCase()}
          onSelect={selectFromGlobe}
        />
      </div>

      <div className="globe-tools" role="group" aria-label="Controles de vista">
        <button type="button" aria-label="Acercar" title="Acercar" onClick={() => setZoom((z) => ({ dir: 1, token: z.token + 1 }))}>
          +
        </button>
        <button type="button" aria-label="Alejar" title="Alejar" onClick={() => setZoom((z) => ({ dir: -1, token: z.token + 1 }))}>
          −
        </button>
        <button type="button" aria-label="Restablecer vista" title="Restablecer vista" onClick={() => onRegion('global')}>
          ⌂
        </button>
        <button
          type="button"
          aria-label="Rotación automática"
          title="Rotación automática"
          className={layers.autoRotate ? 'on' : ''}
          onClick={() => setLayers((l) => ({ ...l, autoRotate: !l.autoRotate }))}
        >
          ⟳
        </button>
      </div>

      {ensoNow !== null && (
        <button
          type="button"
          className="enso-badge"
          onClick={() => {
            flyTo(0, -145, fit(4.3));
            if (isNarrow()) {
              setLeftOpen(false);
              setRightOpen(false);
            }
          }}
          style={{ borderColor: PHASE_COLOR[phaseOfValue(ensoNow)!] }}
        >
          <i style={{ background: PHASE_COLOR[phaseOfValue(ensoNow)!] }} />
          <span>
            {PHASE_LABEL[phaseOfValue(ensoNow)!]} · {ensoNow > 0 ? '+' : ''}
            {ensoNow.toFixed(1)} °C
          </span>
          <small>ver en el globo</small>
        </button>
      )}

      {pointCard && <PointCard {...pointCard} shift={leftOpen} onClose={() => setPointKey(null)} />}
      {hazard && <HazardCard shift={leftOpen} hz={hazard} onClose={() => setHazardId(null)} />}
      {camera && <CameraViewer shift={leftOpen} cam={camera} onClose={() => setCamId(null)} />}

      {layers.sst && (
        <div className="sst-legend" aria-label="Escala de anomalía de temperatura del mar">
          <div className="sst-title">Temperatura del océano · anomalía</div>
          <div className="sst-bar" style={{ background: SST_GRADIENT }} />
          <div className="sst-ticks mono">
            <span>−{SST_RANGE} °C</span>
            <span>0</span>
            <span>+{SST_RANGE} °C</span>
          </div>
          <div className="sst-src">
            {sstNow.label}
            {sstNow.clamped ? ' (último mes con dato)' : ''} · {SST_SOURCE}
          </div>
        </div>
      )}

      {navHint && (
        <div className="nav-hint" onClick={() => setNavHint(false)}>
          Arrastra para girar · usa + / − para acercar · toca un punto para ver el sismo
        </div>
      )}

      <TopBar
        state={state}
        sourceStatus={hasData ? data.status : null}
        lastUpdate={lastUpdate}
        now={now}
        region={filters.region}
        onRegion={onRegion}
        onToggleLeft={() => {
          setLeftOpen((v) => !v);
          if (isNarrow()) setRightOpen(false);
        }}
        onToggleRight={() => {
          setRightOpen((v) => !v);
          if (isNarrow()) setLeftOpen(false);
        }}
        onRetry={() => setRefreshTick((n) => n + 1)}
      />

      <LeftPanel
        open={leftOpen}
        filters={filters}
        setFilters={setFilters}
        layers={layers}
        setLayers={setLayers}
        eventTypes={eventTypes}
        loading={loading}
        fetchInfo={{ minMag: data.minMag, truncated: data.truncated, origin: data.origin ?? 'live' }}
        sources={sources}
        setSources={setSources}
        catalog={hasData ? { status: data.status, stats: data.stats } : null}
        analysis={analysis}
        setAnalysis={setAnalysis}
        hazardInfo={{ status: hazardStatus, counts: hazardCounts }}
        mysteryCounts={mysteryCounts}
        nino12Rows={nino12Rows}
        crisisInfo={{ outbreakStatus, outbreakCount: outbreaksAll.length, nuclearCount: NUCLEAR_PLANTS.length }}
        onClose={() => setLeftOpen(false)}
      />

      <RightPanel
        open={rightOpen}
        quakes={visible}
        selected={selected}
        now={now}
        regionStats={regionStats}
        region={filters.region}
        onRegion={onRegion}
        onSelect={selectFromList}
        onClose={() => setRightOpen(false)}
      >
        <EnsoSection
          index={ensoIndex}
          setIndex={setEnsoIndex}
          phase={ensoPhase}
          setPhase={setEnsoPhase}
          times={ensoTimes}
          start={data.start}
          end={data.end}
          truncated={data.truncated}
          onFocus={() => {
            setLayers((l) => ({ ...l, enso: true }));
            flyTo(0, -145, fit(4.3));
            if (isNarrow()) setRightOpen(false);
          }}
          onAnalyze={() => setFilters((f) => ({ ...f, preset: 'custom', customStart: '2000-01-01', customEnd: ymd(Date.now()), magMin: -2 }))}
        />
        <CamerasSection activeId={camId} onPick={pickCamera} />
        <ClusterSection on={analysis.on} clusters={clusters} selectedId={clusterId} onSelect={selectCluster} now={now} />
        <CompareSection
          mode={compareMode}
          setMode={setCompareMode}
          a={compareData.a}
          b={compareData.b}
          labelA={compareData.labelA}
          labelB={compareData.labelB}
          regionA={regionA}
          regionB={regionB}
          setRegionA={setRegionA}
          setRegionB={setRegionB}
          loading={prevLoading}
        />
      </RightPanel>

      <BottomBar
        start={data.start}
        end={data.end}
        times={times}
        cursor={cursor}
        playing={playing}
        speed={speed}
        trail={trail}
        ensoSegs={ensoSegs}
        ensoLabel={ensoIndex.toUpperCase()}
        shown={visible.length}
        total={data.items.length}
        onCursor={(c) => {
          setPlaying(false);
          setCursor(c);
        }}
        onPlay={onPlay}
        onSpeed={setSpeed}
        onTrail={setTrail}
      />

      {state === 'error' && data.items.length === 0 && (
        <div className="overlay-msg" role="alert">
          <b>No se pudieron obtener datos del USGS ni del EMSC.</b>
          <span>Verifique su conexión e intente nuevamente.</span>
          <button className="ghost-btn" onClick={() => setRefreshTick((n) => n + 1)}>
            Reintentar
          </button>
        </div>
      )}
    </div>
  );
}
