import { neon } from '@neondatabase/serverless';

export type Row = Record<string, unknown>;

export class DbConfigError extends Error {}

type PgPool = { query: (text: string, params: unknown[]) => Promise<{ rows: Row[] }> };
let pool: PgPool | null = null;

/**
 * Ejecuta una consulta parametrizada ($1, $2, …).
 * - Producción (Neon): driver HTTP @neondatabase/serverless sobre DATABASE_URL.
 * - Pruebas locales: DB_DRIVER=pg usa el cliente `pg` clásico (solo devDependency).
 */
export async function query(text: string, params: unknown[] = []): Promise<Row[]> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new DbConfigError('Falta la variable de entorno DATABASE_URL');
  if (process.env.DB_DRIVER === 'pg') {
    if (!pool) {
      const pg = await import('pg');
      pool = new pg.default.Pool({ connectionString: url, max: 4 }) as unknown as PgPool;
    }
    return (await pool.query(text, params)).rows;
  }
  const sql = neon(url);
  return (await sql.query(text, params as any[])) as Row[];
}

export async function closeDb(): Promise<void> {
  const p = pool as unknown as { end?: () => Promise<void> } | null;
  if (p?.end) await p.end();
  pool = null;
}
