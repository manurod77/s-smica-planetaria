import { useEffect, useState, type ReactNode } from 'react';

interface WikiImg {
  thumb: string;
  big: string;
  page: string;
}
const wikiCache = new Map<string, WikiImg | null>();

/** Foto del artículo de Wikipedia (resumen REST, con CORS abierto). Devuelve null si el artículo no tiene imagen. */
async function fetchWikiImage(title: string): Promise<WikiImg | null> {
  if (wikiCache.has(title)) return wikiCache.get(title) ?? null;
  try {
    const r = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${title}`);
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    const t: string | undefined = j.thumbnail?.source;
    const o: string | undefined = j.originalimage?.source;
    const res: WikiImg | null = t || o ? { thumb: t ?? o!, big: t ? t.replace(/\/\d+px-/, '/800px-') : o!, page: j.content_urls?.desktop?.page ?? `https://en.wikipedia.org/wiki/${title}` } : null;
    wikiCache.set(title, res);
    return res;
  } catch {
    wikiCache.set(title, null);
    return null;
  }
}

function WikiPhoto({ title, accent }: { title: string; accent: string }) {
  const [img, setImg] = useState<WikiImg | null | undefined>(undefined);
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setImg(undefined);
    setSrc(null);
    fetchWikiImage(title).then((x) => {
      if (!live) return;
      setImg(x);
      setSrc(x ? x.big : null);
    });
    return () => {
      live = false;
    };
  }, [title]);

  if (img === undefined) return <div className="pt-photo pt-loading" style={{ borderColor: accent }}>Cargando imagen…</div>;
  if (!img || !src) return <div className="pt-photo pt-none" style={{ borderColor: accent }}>Sin imagen disponible en el artículo</div>;
  return (
    <figure className="pt-photo">
      <img src={src} alt="" loading="lazy" onError={() => (src !== img.thumb ? setSrc(img.thumb) : setImg(null))} />
      <figcaption>
        Imagen: <a href={img.page} target="_blank" rel="noreferrer">Wikipedia / Wikimedia Commons</a> (licencia indicada en el artículo)
      </figcaption>
    </figure>
  );
}

/** Ficha de un punto del globo: acento de color, foto opcional del artículo, texto grande y enlace al origen. */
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
  wiki,
  accent = '#e8a33d',
  badge,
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
  /** título del artículo de Wikipedia (parte de la URL tras /wiki/) para mostrar su foto */
  wiki?: string;
  accent?: string;
  badge?: string;
}) {
  return (
    <div className={`pt-card${shift ? ' shift' : ''}`} style={{ borderTopColor: accent }} role="dialog" aria-label={title}>
      <button type="button" className="pt-close" onClick={onClose} aria-label="Cerrar">
        ✕
      </button>
      {wiki && <WikiPhoto title={wiki} accent={accent} />}
      <div className="pt-body">
        {badge && (
          <span className="pt-badge" style={{ color: accent, borderColor: accent }}>
            {badge}
          </span>
        )}
        <h2 className="pt-title">{title}</h2>
        <div className="pt-sub">{sub}</div>
        {lines.map((l) => (
          <p className="pt-line" key={l}>
            {l}
          </p>
        ))}
        <a className="pt-link" href={href} target="_blank" rel="noreferrer" style={{ borderColor: accent }}>
          {hrefLabel} ↗
        </a>
        <div className="pt-src">
          Fuente:{' '}
          <a href={source.url} target="_blank" rel="noreferrer">
            {source.name}
          </a>
          . {note}
        </div>
      </div>
    </div>
  );
}
