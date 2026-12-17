// Postgres access for the migration. Neon serverless driver over HTTP,
// so it works inside Vercel functions without a connection pool.
// Nothing here runs until a caller asks for it: the JSON store stays the
// default until a slice is enabled in STORE_BACKEND.

import { neon } from '@neondatabase/serverless';

let sqlClient = null;

// A local Postgres for the proofs that must not touch production. PGlite is a
// real Postgres compiled to WebAssembly, started in-process by scripts/*-proof.mjs
// with PGLITE_DIR set; production still goes through Neon over HTTP below.
let pgLite = null;

async function pgLiteClient() {
  if (!pgLite) {
    pgLite = (async () => {
      const { PGlite } = await import('@electric-sql/pglite');
      const db = new PGlite(process.env.PGLITE_DIR || 'memory://');
      await db.waitReady;
      return db;
    })();
  }
  return pgLite;
}

export function dbConfigured() {
  return Boolean(process.env.DATABASE_URL) || Boolean(process.env.PGLITE_DIR);
}

function client() {
  if (!dbConfigured()) throw new Error('DATABASE_URL is not set');
  if (!sqlClient) {
    sqlClient = neon(process.env.DATABASE_URL);
  }
  return sqlClient;
}

// Parameterised query: await sql('select * from members where code = $1', [code])
export async function sql(text, params = []) {
  if (process.env.PGLITE_DIR) {
    const db = await pgLiteClient();
    const result = await db.query(text, params);
    return result.rows;
  }
  // The Neon HTTP driver only accepts tagged templates for sql`` itself;
  // a conventional ($1, $2) call has to go through .query().
  return client().query(text, params);
}

// A whole .sql file, statements and all. The Neon driver takes one statement per
// call; a local PGlite database can run a script, which is what applying a
// migration to a fresh database needs.
export async function sqlScript(text) {
  if (process.env.PGLITE_DIR) {
    const db = await pgLiteClient();
    await db.exec(text);
    return [];
  }
  return sql(text);
}

// For the migration script and anything that needs a real transaction.
// The HTTP driver has no interactive transactions, so this uses a single
// batch of statements through a pooled connection when available.
export async function withTransaction(fn) {
  const { Pool } = await import('@neondatabase/serverless');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const conn = await pool.connect();
  try {
    await conn.query('begin');
    const out = await fn(conn);
    await conn.query('commit');
    return out;
  } catch (e) {
    try { await conn.query('rollback'); } catch (_) { /* connection already gone */ }
    throw e;
  } finally {
    conn.release();
    await pool.end();
  }
}

// Which entities are served from Postgres right now.
// STORE_BACKEND="members,auth,facilities" enables just those.
export function backendEnabled(entity) {
  const raw = process.env.STORE_BACKEND || '';
  if (raw.trim() === 'all') return true;
  return raw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .includes(String(entity).toLowerCase());
}

// Maps a members row to the exact JSON shape /api/members returns today.
export function memberToContract(row) {
  if (!row) return null;
  return {
    id: row.code,
    username: row.username,
    name: row.name,
    phone: row.phone || '',
    role: row.role || 'member',
    plan: row.plan || '',
    price: Number(row.price || 0),
    status: row.status,
    facilityId: row.facility_code || null,
    facilityName: row.facility_name || '',
    startDate: row.start_date ? isoDate(row.start_date) : null,
    endDate: row.end_date ? isoDate(row.end_date) : null,
    daysLeft: Number(row.days_left || 0),
    ptSessionsLeft: Number(row.pt_sessions_left || 0),
    trainer: row.trainer_name || '',
    inbody: row.inbody || null,
    inbodyHistory: row.inbody_history || [],
    qrToken: row.qr_token || null,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
    passwordRotatedAt: row.password_rotated_at ? new Date(row.password_rotated_at).toISOString() : null,
    sessionEpoch: Number(row.session_epoch || 1)
  };
}

// A date on a Cairo calendar, not a UTC instant. A date-only column comes back
// from the driver as local midnight, so slicing its ISO string (which is UTC)
// moved the day back by one for anything east of Greenwich: a rent voucher for
// 1 December read as 30 November.
export function isoDate(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
