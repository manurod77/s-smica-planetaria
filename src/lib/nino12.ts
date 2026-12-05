export interface Nino12Row {
  year: number;
  month: number;
  /** temperatura superficial del mar, °C */
  sst: number;
  /** anomalía respecto al promedio, °C */
  anom: number;
}

export const NINO12_SOURCE = { name: 'NOAA Climate Prediction Center (índices mensuales)', url: 'https://www.cpc.ncep.noaa.gov/data/indices/sstoi.indices' };

/** Últimos 13 meses del índice Niño 1+2 (frente a Perú y Ecuador). */
export async function fetchNino12(): Promise<Nino12Row[]> {
  const r = await fetch('/api/nino12');
  if (!r.ok) throw new Error(String(r.status));
  const j = (await r.json()) as { rows?: Nino12Row[] };
  if (!j.rows?.length) throw new Error('sin datos');
  return j.rows;
}
