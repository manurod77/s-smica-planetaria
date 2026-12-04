export type SourceKey = 'USGS' | 'EMSC';

/** Registro original de una fuente; un evento fusionado conserva uno por fuente. */
export interface SourceRec {
  source: SourceKey;
  id: string;
  mag: number;
  magType: string;
  time: number;
  lat: number;
  lon: number;
  depth: number;
  url: string;
}

export interface Quake {
  /** registros originales que respaldan el evento (≥ 1). Los campos de abajo provienen del primero (USGS si existe). */
  sources: SourceRec[];
  id: string;
  mag: number;
  magType: string;
  place: string;
  /** milisegundos desde epoch (UTC) */
  time: number;
  /** última actualización del registro en USGS (ms) */
  updated: number;
  lat: number;
  lon: number;
  /** profundidad del hipocentro en km */
  depth: number;
  url: string;
  type: string;
  status: string;
  tsunami: boolean;
  sig: number;
  felt: number | null;
  net: string;
}

export type PresetKey = '24h' | '7d' | '30d' | 'custom';

export interface Filters {
  preset: PresetKey;
  /** YYYY-MM-DD (UTC), usado cuando preset = 'custom' */
  customStart: string;
  customEnd: string;
  magMin: number;
  magMax: number;
  depthMin: number;
  depthMax: number;
  region: string;
  eventType: string;
  /** solo eventos a ≤ 300 km de la aproximación del Cinturón de Fuego */
  nearRing: boolean;
}

export interface Region {
  id: string;
  label: string;
  /** [latMin, latMax, lonMin, lonMax] ; null = sin recorte por caja */
  bbox: [number, number, number, number] | null;
  focus: { lat: number; lon: number; distance: number };
}

export type SourceStatus = 'ok' | 'error';
export type ConnectionState = 'connecting' | 'online' | 'error';
export type TrailMode = 'acumulado' | 'estela';
