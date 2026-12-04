import type { ReactNode } from 'react';

/** Ficha genérica para brotes y centrales: título, líneas de detalle, enlace al origen y fuente visible. */
export function PointCard({
  title,
  sub,
  lines,
  href,
  hrefLabel,
  source,
  note,
  shift,
  onClose,
}: {
  title: string;
  sub: ReactNode;
  lines: string[];
  href: string;
  hrefLabel: string;
  source: { name: string; url: string };
  note?: string;
  shift: boolean;
  onClose: () => void;
}) {
  return (
    <div className={`cam-viewer${shift ? ' shift' : ''}`} role="dialog" aria-label={title}>
      <div className="cam-head">
        <div>
          <div className="cam-title">{title}</div>
          <div className="cam-sub">{sub}</div>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
          ✕
        </button>
      </div>
      {lines.map((l) => (
        <div className="cam-src" key={l}>
          {l}
        </div>
      ))}
      <a className="cam-link" href={href} target="_blank" rel="noreferrer">
        {hrefLabel} ↗
      </a>
      <div className="cam-src">
        Fuente:{' '}
        <a href={source.url} target="_blank" rel="noreferrer">
          {source.name}
        </a>
        . {note}
      </div>
    </div>
  );
}
