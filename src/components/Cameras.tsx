import { Fold } from './Fold';
import { CAMERAS, type LiveCamera } from '../data/cameras';

/** Lista de cámaras en el panel derecho. */
export function CamerasSection({ activeId, onPick }: { activeId: string | null; onPick: (c: LiveCamera) => void }) {
  return (
    <Fold title="Cámaras en vivo" className="cams">
      <ul className="cam-list">
        {CAMERAS.map((c) => (
          <li key={c.id}>
            <button type="button" className={c.id === activeId ? 'on' : ''} onClick={() => onPick(c)}>
              <span>{c.name}</span>
              <small>{c.place}</small>
            </button>
          </li>
        ))}
      </ul>
      <p className="note">Transmisiones públicas de terceros: pueden estar fuera de línea. Ninguna cámara reemplaza los avisos oficiales.</p>
    </Fold>
  );
}

/** Visor flotante sobre el globo. */
export function CameraViewer({ cam, onClose, shift }: { cam: LiveCamera; onClose: () => void; shift: boolean }) {
  return (
    <div className={`cam-viewer${shift ? ' shift' : ''}`} role="dialog" aria-label={`Cámara: ${cam.name}`}>
      <div className="cam-head">
        <div>
          <div className="cam-title">{cam.name}</div>
          <div className="cam-sub">{cam.place}</div>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar cámara">
          ✕
        </button>
      </div>
      {cam.youtubeId ? (
        <div className="cam-frame">
          <iframe
            title={cam.name}
            src={`https://www.youtube-nocookie.com/embed/${cam.youtubeId}?autoplay=1&mute=1&rel=0`}
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      ) : (
        <p className="note">Esta fuente no permite incrustar el video; se abre en su sitio de origen.</p>
      )}
      <a className="cam-link" href={cam.url} target="_blank" rel="noreferrer">
        {cam.linkLabel} ↗
      </a>
      <div className="cam-src">Fuente: {cam.source}</div>
      {cam.note && <div className="cam-src">{cam.note}</div>}
    </div>
  );
}
