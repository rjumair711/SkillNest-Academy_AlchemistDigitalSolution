/** PostgreSQL access through a pooled connection (Supabase connection string). */
import pg from 'pg';
import { config } from './config.js';

// Return NUMERIC and BIGINT as JS numbers (amounts and byte sizes fit comfortably), DATE as 'YYYY-MM-DD'.
pg.types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));
pg.types.setTypeParser(20, (v) => (v === null ? null : Number(v)));
pg.types.setTypeParser(1082, (v) => v);

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  ssl: config.dbSsl ? { rejectUnauthorized: false } : false,
  max: Number(process.env.DATABASE_POOL_SIZE ?? 10),
  idleTimeoutMillis: 30_000,
});
pool.on('error', (err) => console.error('[db] idle client error', err.message));

/** Run a query and return all rows. */
export async function q(text, params = [], client = pool) {
  const res = await client.query(text, params);
  return res.rows;
}
/** Run a query and return the first row or null. */
export async function one(text, params = [], client = pool) {
  const res = await client.query(text, params);
  return res.rows[0] ?? null;
}
/** Run `fn` inside a transaction; commits on success, rolls back on any error. */
export async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const out = await fn(client);
    await client.query('commit');
    return out;
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}
