import { useMemo } from 'react';
import type { TrailMode } from '../lib/types';
import { PHASE_COLOR, PHASE_LABEL, type PhaseSegment } from '../lib/enso';
import { DEPTH_LEGEND, depthColor, formatUtc } from '../lib/scales';

const BINS = 96;

export const SPEEDS = [0.5, 1, 2, 4] as const;

interface Props {
  start: number;
  end: number;
  /** tiempos de los eventos que pasan los filtros (sin recorte temporal) */
  times: number[];
  cursor: number | null;
  playing: boolean;
  speed: number;
  trail: TrailMode;
  /** tramos de fase ENSO que cubren el periodo */
  ensoSegs: PhaseSegment[];
  ensoLabel: string;
  shown: number;
  total: number;
  onCursor: (c: number | null) => void;
  onPlay: () => void;
  onSpeed: (s: number) => void;
  onTrail: (t: TrailMode) => void;
}

function formatShort(ms: number, spanMs: number): string {
  const s = formatUtc(ms);
  return spanMs > 3 * 86400000 ? s.slice(0, 10) : s.slice(5, 16) + ' UTC';
}

export function BottomBar({ start, end, times, cursor, playing, speed, trail, ensoSegs, ensoLabel, shown, total, onCursor, onPlay, onSpeed, onTrail }: Props) {
  const span = Math.max(1, end - start);
  const bins = useMemo(() => {
    const arr = new Array(BINS).fill(0) as number[];
    for (const t of times) {
      const i = Math.min(BINS - 1, Math.max(0, Math.floor(((t - start) / span) * BINS)));
      arr[i]++;
    }
    return arr;
  }, [times, start, span]);
  const peak = Math.max(1, ...bins);
  const frac = cursor === null ? 1 : (cursor - start) / span;

  return (
    <footer className="bottombar">
      <div className="timeline">
        <div className="tl-head">
        <div className="tl-controls">
          <button className="play-btn" onClick={onPlay} aria-label={playing ? 'Pausar' : 'Reproducir'}>
            {playing ? (
              <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor"><rect x="2" y="1" width="3.6" height="12" /><rect x="8.4" y="1" width="3.6" height="12" /></svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor"><path d="M3 1l10 6-10 6z" /></svg>
            )}
          </button>
          <div className="seg small" role="group" aria-label="Velocidad">
            {SPEEDS.map((s) => (
              <button key={s} className={speed === s ? 'on' : ''} onClick={() => onSpeed(s)}>
                {s}×
              </button>
            ))}
          </div>
          <div className="seg small hide-mobile" role="group" aria-label="Modo de reproducción">
            <button className={trail === 'acumulado' ? 'on' : ''} onClick={() => onTrail('acumulado')}>
              Acumulado
            </button>
            <button className={trail === 'estela' ? 'on' : ''} onClick={() => onTrail('estela')}>
              Estela
            </button>
          </div>
          {cursor !== null && (
            <button className="link-btn" onClick={() => onCursor(null)}>
              Ver todo
            </button>
          )}
        </div>
        <div className="legend-count mono">
          {shown.toLocaleString('es')} / {total.toLocaleString('es')}
          <span className="muted"> eventos</span>
        </div>
        </div>
        <div className="tl-track">
          <div className="tl-hist" aria-hidden="true">
            {bins.map((v, i) => (
              <div key={i} className={`tl-bar ${(i + 0.5) / BINS <= frac ? 'past' : ''}`} style={{ height: `${Math.max(3, Math.sqrt(v / peak) * 100)}%` }} />
            ))}
          </div>
          <input
            className="tl-slider"
            type="range"
            min={0}
            max={1000}
            step={1}
            value={Math.round(frac * 1000)}
            aria-label="Posición en el tiempo"
            onChange={(e) => {
              const f = Number(e.target.value) / 1000;
              onCursor(f >= 0.999 ? null : start + f * span);
            }}
          />
          <div className="tl-enso" aria-label={`Fase ENSO (${ensoLabel})`}>
            {ensoSegs.map((g) => (
              <i
                key={g.from}
                style={{ left: `${((g.from - start) / span) * 100}%`, width: `${((g.to - g.from) / span) * 100}%`, background: PHASE_COLOR[g.phase] }}
                title={`${PHASE_LABEL[g.phase]} · ${ensoLabel} ${g.value > 0 ? '+' : ''}${g.value.toFixed(1)} °C`}
              />
            ))}
          </div>
          <div className="tl-axis mono">
            <span>{formatShort(start, span)}</span>
            <span className="tl-now">{cursor === null ? 'Todo el periodo' : formatShort(cursor, span)}</span>
            <span>{formatShort(end, span)}</span>
          </div>
        </div>
      </div>
      <div className="legend-row">
        <div className="legend">
          <span className="legend-title">Profundidad (km)</span>
          {DEPTH_LEGEND.map((l) => (
            <span key={l.label} className="legend-item">
              <i style={{ background: `#${depthColor(l.depth).getHexString()}` }} />
              {l.label}
            </span>
          ))}
        </div>
        <div className="legend hide-mobile">
          <span className="legend-title">Tamaño</span>
          <span className="muted">magnitud</span>
          <span className="legend-title">Brillo</span>
          <span className="muted">recencia</span>
        </div>
        <div className="legend hide-mobile">
          <span className="legend-title">ENSO</span>
          {(['nino', 'nina', 'neutro'] as const).map((p) => (
            <span key={p} className="legend-item">
              <i style={{ background: PHASE_COLOR[p] }} />
              {PHASE_LABEL[p]}
            </span>
          ))}
        </div>
      </div>
    </footer>
  );
}
