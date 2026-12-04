-- OPCIONAL — requiere la extensión PostGIS (disponible en Neon).
-- Agrega una columna geográfica generada y su índice espacial para consultas por radio
-- (ST_DWithin) o polígonos. La API actual NO la necesita: filtra por caja con lat/lon.
-- NO COMPROBADO: el PostgreSQL local de prueba no trae PostGIS.
create extension if not exists postgis;

alter table events
  add column if not exists geom geography(Point, 4326)
  generated always as (st_setsrid(st_makepoint(lon, lat), 4326)::geography) stored;

create index if not exists events_geom_gix on events using gist (geom);
