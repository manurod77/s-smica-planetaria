import { ALERT_COLOR, ALERT_LABEL, HAZARD_LABEL, HAZARD_SOURCE, type Hazard } from '../lib/hazards';

const fmt = (t: number | null) => (t ? new Date(t).toISOString().slice(0, 10) : '—');

/** Ficha del evento seleccionado (fuente y enlace al informe oficial siempre visibles). */
export function HazardCard({ hz, onClose, shift }: { hz: Hazard; onClose: () => void; shift: boolean }) {
  return (
    <div className={`cam-viewer${shift ? ' shift' : ''}`} role="dialog" aria-label={`Evento: ${hz.name}`}>
      <div className="cam-head">
        <div>
          <div className="cam-title">{hz.name}</div>
          <div className="cam-sub">
            {HAZARD_LABEL[hz.type]} · alerta <b style={{ color: ALERT_COLOR[hz.alert] }}>{ALERT_LABEL[hz.alert]}</b>
          </div>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
          ✕
        </button>
      </div>
      <div className="cam-src">
        {fmt(hz.from)} → {fmt(hz.to)}
        {hz.country && ` · ${hz.country}`}
      </div>
      {hz.severity && <div className="cam-src">{hz.severity}</div>}
      <a className="cam-link" href={hz.report} target="_blank" rel="noreferrer">
        Informe en GDACS ↗
      </a>
      <div className="cam-src">
        Fuente: <a href={HAZARD_SOURCE.url} target="_blank" rel="noreferrer">{HAZARD_SOURCE.name}</a>. Nivel de alerta publicado por GDACS, no calculado por esta app.
      </div>
    </div>
  );
}
