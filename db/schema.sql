-- Órbita Sísmica — esquema de la base histórica (PostgreSQL 14+; probado en 16).
-- Idempotente: puede ejecutarse varias veces.

create table if not exists events (
  id          bigserial primary key,
  -- id del registro principal: id de USGS si existe; si no, 'emsc:<unid>'
  event_key   text not null unique,
  time        timestamptz not null,
  lat         double precision not null check (lat between -90 and 90),
  lon         double precision not null check (lon between -180 and 180),
  depth_km    double precision not null,
  mag         double precision not null,
  mag_type    text not null default '',
  place       text not null default '',
  type        text not null default 'earthquake',
  status      text not null default '',
  tsunami     boolean not null default false,
  sig         integer not null default 0,
  felt        integer,
  net         text not null default '',
  url         text not null default '',
  updated     timestamptz,
  -- registros originales por fuente: [{source,id,mag,magType,time,lat,lon,depth,url}, …]
  sources     jsonb not null,
  ingested_at timestamptz not null default now()
);

create index if not exists events_time_idx     on events (time desc);
create index if not exists events_mag_time_idx on events (mag, time desc);
create index if not exists events_lat_lon_idx  on events (lat, lon);
-- búsqueda de "¿ya existe un evento que contenga el registro EMSC X?"
create index if not exists events_sources_gin  on events using gin (sources jsonb_path_ops);

-- Bitácora de ingestas (una fila por ventana procesada).
create table if not exists ingest_runs (
  id         bigserial primary key,
  started_at timestamptz not null default now(),
  win_start  timestamptz not null,
  win_end    timestamptz not null,
  min_mag    double precision not null,
  n_usgs     integer not null default 0,
  n_emsc     integer not null default 0,
  n_matched  integer not null default 0,
  n_written  integer not null default 0,
  truncated  boolean not null default false,
  source_status jsonb not null default '{}'::jsonb
);
create index if not exists ingest_runs_started_idx on ingest_runs (started_at desc);
