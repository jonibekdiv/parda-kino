// Database qatlami: serverda PostgreSQL (DATABASE_URL), lokal kompyuterda o'rnatishsiz ishlaydigan PGlite.
// Ikkalasida ham bir xil SQL va parametrli so'rovlar ($1, $2) ishlatiladi - SQL Injection'dan himoya shu.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { config } from '../config.js';

let driver;

async function connect() {
  if (config.databaseUrl) {
    const { default: pg } = await import('pg');
    const url = new URL(config.databaseUrl);
    const options = {};
    if (config.databaseCa) {
      // Supabase o'z sertifikat markazidan foydalanadi: CA sertifikati bilan server haqiqiyligi to'liq tekshiriladi
      url.searchParams.delete('sslmode');
      options.ssl = { ca: config.databaseCa.replace(/\\n/g, '\n'), rejectUnauthorized: true };
    }
    if (config.serverless) options.max = 3;
    const pool = new pg.Pool({ connectionString: url.toString(), ...options });
    return {
      query: (text, params) => pool.query(text, params),
      exec: (sql) => pool.query(sql),
      async tx(fn) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const result = await fn((t, p) => client.query(t, p));
          await client.query('COMMIT');
          return result;
        } catch (err) {
          await client.query('ROLLBACK');
          throw err;
        } finally {
          client.release();
        }
      },
      close: () => pool.end(),
    };
  }
  if (config.serverless) throw new Error('DATABASE_URL berilmagan');
  const { PGlite } = await import('@electric-sql/pglite');
  if (!config.isTest) fs.mkdirSync(config.pgliteDir, { recursive: true });
  const db = await PGlite.create(config.isTest ? undefined : config.pgliteDir);
  return {
    query: (text, params) => db.query(text, params),
    exec: (sql) => db.exec(sql),
    tx: (fn) => db.transaction((t) => fn((text, params) => t.query(text, params))),
    close: () => db.close(),
  };
}

export async function initDb() {
  if (driver) return;
  const connection = await connect();
  try {
    await migrate(connection);
  } catch (error) {
    await connection.close();
    throw error;
  }
  driver = connection;
}

// Sxema faqat o'zgarganda qo'llanadi. Serverless'da bir nechta nusxa bir vaqtda ishga tushsa,
// advisory lock ularni navbatga qo'yadi (aks holda "deadlock detected").
async function migrate(db) {
  const schema = fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
  const version = crypto.createHash('sha256').update(schema).digest('hex');
  const applied = await db.query('SELECT version FROM schema_version').then((r) => r.rows[0]?.version, () => null);
  if (applied === version) return;
  await db.exec(`SELECT pg_advisory_xact_lock(727272);
${schema}
CREATE TABLE IF NOT EXISTS schema_version (version TEXT PRIMARY KEY);
ALTER TABLE schema_version ENABLE ROW LEVEL SECURITY;
DELETE FROM schema_version;
INSERT INTO schema_version (version) VALUES ('${version}');`);
}

export const query = (text, params = []) => driver.query(text, params);
export const rows = async (text, params) => (await query(text, params)).rows;
export const one = async (text, params) => (await query(text, params)).rows[0] ?? null;
export const tx = (fn) => driver.tx(fn);
export async function closeDb() {
  await driver?.close();
  driver = undefined;
}
