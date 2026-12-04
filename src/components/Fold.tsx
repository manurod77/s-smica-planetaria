import { useState, type ReactNode } from 'react';

/** Sección desplegable del panel: el título es un botón que abre y cierra el contenido. */
export function Fold({ title, defaultOpen = false, className, children }: { title: ReactNode; defaultOpen?: boolean; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`fold${open ? ' open' : ''}${className ? ` ${className}` : ''}`}>
      <h3>
        <button type="button" className="fold-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span className="fold-title">{title}</span>
          <i aria-hidden="true">▸</i>
        </button>
      </h3>
      {open && <div className="fold-body">{children}</div>}
    </section>
  );
}
