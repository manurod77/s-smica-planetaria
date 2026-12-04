# ÓRBITA APOCALÍPTICA — Fases 1, 2 y 3 (parcial)

Observatorio geoespacial 3D de actividad sísmica global. Datos: USGS Earthquake Hazards Program (API FDSN, GeoJSON).
Herramienta de exploración; no predice terremotos ni emite alertas oficiales.

## Ejecutar

    npm install
    npm run dev        # desarrollo
    npm run build      # tsc + vite build -> dist/
    npm run preview    # servir dist/

## Despliegue en Vercel

1. Subir el repositorio a GitHub.
2. En Vercel: Add New → Project → importar el repositorio. Framework: Vite (detectado; ver `vercel.json`).
3. Deploy. No requiere variables de entorno ni backend: el navegador consulta directamente la API del USGS (con CORS habilitado).

## Codificación visual

| Variable | Canal |
|---|---|
| Magnitud | tamaño del marcador (se reduce al acercar la cámara) |
| Profundidad | color (someros cálidos → profundos fríos) |
| Recencia | brillo del marcador (complementario; no es intensidad sísmica) |

Los halos se dibujan solo para M ≥ 5.

## Estructura

- `src/lib/usgs.ts` consulta y normalización del GeoJSON
- `src/lib/geo.ts` lat/lon ↔ esfera (misma convención UV que `SphereGeometry`)
- `src/lib/earthTexture.ts` textura equirrectangular generada con Natural Earth 110m (paquete `world-atlas`)
- `src/components/Globe.tsx` globo, marcadores instanciados, selección, cámara
- `src/components/Panels.tsx` barra superior, filtros, detalle, estadísticas, lista, leyenda

## Fase 2 (incluida)

- **Línea temporal:** histograma de eventos, cursor arrastrable, reproducción 0.5×–4× (20 s por recorrido a 1×), modos *Acumulado* y *Estela* (12 % del rango).
- **Consulta histórica:** periodo "Rango" con fechas UTC. La magnitud mínima consultada depende de la duración (≤1 d: todas; ≤8 d: ≥1; ≤32 d: ≥2.5; ≤400 d: ≥4.5; mayor: ≥5.5) para no superar los 20 000 eventos del USGS. Si se alcanza el límite se avisa.
- **Profundidad volumétrica:** los marcadores se colocan a su profundidad (exageración vertical 1×–5×; el radio terrestre real es 6371 km) y el globo se vuelve translúcido.
- **Estadísticas regionales:** tabla por región (eventos, M máx., profundidad media); clic en una fila selecciona la región.
- **Capas tectónicas:** límites de placas PB2002 (Bird, 2003; conversión GeoJSON de fraxen/tectonicplates, Open Data Commons Attribution License).
- **Cinturón de Fuego:** *aproximación propia*, no una delimitación oficial. Incluye los límites de subducción en que participa una placa del Pacífico, Nazca, Cocos, Juan de Fuca, Mar de Filipinas, Rivera o Caribe-Cocos, los arcos de Nuevas Hébridas, Salomón, Nueva Bretaña y Sunda, y la transformante Norteamérica–Pacífico. El filtro "≤ 300 km" mide la distancia al vértice más cercano (rejilla de 0.5°), con un error de unos 30 km.

## Fase 3 (incluida, sin base de datos)

- **Múltiples fuentes:** USGS (FDSN) y EMSC (SeismicPortal, FDSN `format=json`) en paralelo; si una falla se sigue con la otra y se indica en la barra superior. Se descartan las magnitudes nulas; la profundidad EMSC se toma de `properties.depth` (la coordenada Z del GeoJSON viene en convención de elevación, negativa).
- **Normalización y duplicados:** un evento coincide si difiere ≤ 30 s, ≤ 100 km y ΔM ≤ 0.8 (`MATCH` en `src/lib/catalog.ts`; criterio propio). Los coincidentes se muestran una vez, con ambos registros y enlaces en el detalle. En 7 días reales: 755 pares; Δt p99 = 4.5 s; ΔM p99 = 0.4. Los campos mostrados provienen de USGS cuando existe.
- **Agrupamientos:** ST-DBSCAN esférico (radio, ventana de tiempo, mínimo de eventos). Cada agrupamiento muestra magnitud mayor, eventos antes/después del mayor, duración, radio y profundidad media, con gráfico magnitud-tiempo y conteo acumulado. Seleccionar uno aísla sus eventos. Como todo DBSCAN, encadena actividad continua en una zona (p. ej. sismicidad profunda de Argentina) en un solo agrupamiento largo; la duración permite distinguirlos de una secuencia.
- **Comparación:** periodo actual vs. el inmediatamente anterior de igual duración (misma magnitud mínima), y región vs. región.

### Pendiente de la Fase 3

- ISC e IRIS (complementarias del documento) no están integradas.

## Base histórica y backend de agregación (Neon + Vercel Functions)

Base PostgreSQL gratuita en **Neon** (plan Free: sin tarjeta; 1 GB por proyecto, escala a cero tras 5 min sin uso, PostGIS disponible; cifras al 2026-12-04 según neon.com/pricing). Se eligió sobre Supabase Free porque este pausa el proyecto tras una semana de inactividad.

**Piezas**

- `db/schema.sql`: tablas `events` (un evento ya unificado USGS+EMSC; `sources` jsonb conserva ambos registros) e `ingest_runs` (bitácora; sirve para saber desde qué magnitud está completo cada rango). `db/postgis.sql` es opcional (columna `geography` + índice GiST); la API no lo necesita.
- `server/` → `api/*.js` (generado con `npm run build:api`, también corre dentro de `npm run build`; los `api/*.js` se versionan). Endpoints:
  - `GET /api/health` — conteo y cobertura; con `?start&end` agrega `minMagIngested` (menor umbral con que las ingestas cubren todo el rango sin huecos; `null` = no cubierto).
  - `GET /api/events?start&end&minMag&maxMag&minDepth&maxDepth&bbox=latMin,latMax,lonMin,lonMax&type&limit` — mismo formato `Quake` del cliente (máx. 30 000; `truncated`). `bbox` con `lonMin > lonMax` cruza el antimeridiano. `start`/`end` en ms epoch o ISO.
  - `GET /api/stats?…&bucket=day|month|year` — serie temporal (conteo, M máx., profundidad media, nº ≥5/≥6/≥7), clases de magnitud y 10 mayores.
  - `GET|POST /api/ingest?days=2&minMag=2.5` (o `start`/`end`, máx. 31 días) — protegido con `Authorization: Bearer <INGEST_SECRET o CRON_SECRET>`.
- Ingesta: reutiliza `fetchCatalog` (mismo criterio de unión). Ventanas con 60 s de margen para no partir parejas; sin duplicados entre ejecuciones (se borra la fila solo-EMSC que un evento USGS absorbe después, y no se inserta un solo-EMSC ya contenido en otra fila).
- Cliente: en el periodo "Rango", si la base cubre por completo el rango se usa `/api/events` (el panel lo indica); si no, o si falla, se consultan las APIs en vivo. Los periodos 24 h / 7 d / 30 d siguen en vivo.

**Puesta en marcha**

1. En neon.com crear un proyecto y copiar la cadena de conexión (`postgresql://…`). Si se usa PostGIS: `psql "$DATABASE_URL" -f db/postgis.sql`.
2. Local: `export DATABASE_URL=…` y `npm run db:init` (aplica el esquema). Carga histórica, por ejemplo: `npm run db:backfill -- --from 2015-01-01 --to 2026-12-01 --minMag 4.5 --window 30`, y luego los últimos meses con `--minMag 2.5`.
3. En Vercel → Settings → Environment Variables: `DATABASE_URL` y `CRON_SECRET` (texto aleatorio largo). `vercel.json` programa `/api/ingest` una vez al día (el plan Hobby permite solo una ejecución diaria y la hora exacta varía hasta 59 min).

**Verificación:** esquema, ingesta (USGS+EMSC reales, 7 días: 651 + 1717 − 565 unidos = 1803 filas), idempotencia con ventanas distintas, endpoints y flujo de navegador, contra PostgreSQL 16 local. **NO COMPROBADO:** Neon real (driver HTTP `@neondatabase/serverless`), PostGIS, despliegue y cron en Vercel, tiempo máximo de la función de ingesta (por eso las cargas históricas grandes van por script).

## Límites conocidos

- Las regiones son rectángulos aproximados, no límites oficiales.
- El catálogo del USGS para años antiguos solo contiene eventos de magnitud moderada a alta; que un periodo antiguo muestre pocos eventos no significa que hubo poca actividad.
- La proximidad al Cinturón de Fuego describe ubicación, no predice sismos.
- La base histórica solo contiene lo que se haya ingerido; por debajo del umbral de magnitud de cada ingesta puede estar incompleta (`minMagIngested`).


## Capa ENSO (El Niño · La Niña)

- Series mensuales **RONI** y **ONI** de NOAA CPC (1950–oct 2026) incluidas en `src/data/enso.json`; fase por umbral de ±0,5 °C. Se actualizan a mano cada mes.
- Franja de fase bajo la línea de tiempo, filtro por fase (afecta globo, lista y línea de tiempo) y, con ≥ 36 meses completos, conteo mensual de sismos contra el índice, mediana por fase y correlación de Spearman según desfase (±24 meses) con banda aproximada al 95 %.
- Es una herramienta exploratoria: no hay un mecanismo causal establecido entre ENSO y los sismos, y la capa no predice sismos.

### Temperatura del océano (mapa de calor)

- Anomalía mensual de temperatura superficial del mar, **NOAA NCEI ERSSTv5** (rejilla de 2°, ene 1982 → oct 2026), obtenida de ERDDAP y guardada en `public/sst/ssta.bin` (Int8, 0,1 °C). Se pinta sobre el océano del globo y cambia con el cursor de la línea de tiempo.
- Verificación: el Niño 3.4 calculado con esta rejilla coincide con el ONI de NOAA (correlación 0,99, 1982–2026).
- Para actualizar: volver a descargar `ssta` de `nceiErsstv5` y regenerar el binario junto con `src/data/sstMeta.json`.
