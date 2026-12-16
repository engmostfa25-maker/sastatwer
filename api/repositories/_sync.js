// The server half of the offline sync layer.
//
// A client that works offline keeps a local outbox and re-sends an operation
// until the server confirms it. The server has to make that safe, so every
// money-moving or state-changing write carries an idempotency key generated on
// the device. The key is claimed in the database BEFORE the write happens, with
// a primary key on (facility, scope, key), so two copies of the same request
// racing each other cannot both execute: one inserts, the other sees the row
// already there and gets the stored answer back.
//
// Scope separates the key spaces ("payment", "pos_checkout", "expense", ...), so
// a device that restarts its key counter does not collide across operations.
import { sql } from '../db.js';

const cleanKey = (key) => String(key || '').trim().slice(0, 128);

async function facilityIdOf(facilityCode) {
  if (!facilityCode || facilityCode === 'ALL') return null;
  const rows = await sql(`select id from facilities where code = $1`, [facilityCode]);
  return rows[0] ? rows[0].id : null;
}

// Returns one of:
//   { fresh: true }                     -> you own the operation, do the write
//   { fresh: false, result }            -> this key already completed; replay result
//   { inProgress: true }                -> the same key is mid-flight right now
//   { unsupported: true, reason }       -> no key supplied (or bad facility), proceed unguarded
export async function claimIdempotency({ facilityCode, scope, key, deviceId = null }) {
  const k = cleanKey(key);
  if (!k) return { unsupported: true, reason: 'no_key' };
  const facilityId = await facilityIdOf(facilityCode);
  if (!facilityId) return { unsupported: true, reason: 'no_facility' };
  const inserted = await sql(
    `insert into idempotency_keys (facility_id, scope, key, device_id)
     values ($1, $2, $3, $4)
     on conflict (facility_id, scope, key) do nothing
     returning key`,
    [facilityId, scope, k, deviceId ? String(deviceId).slice(0, 80) : null]
  );
  if (inserted.length) return { fresh: true, facilityId };
  const rows = await sql(
    `select result, updated_at from idempotency_keys where facility_id = $1 and scope = $2 and key = $3`,
    [facilityId, scope, k]
  );
  const row = rows[0];
  if (!row || row.result === null || row.result === undefined) return { inProgress: true, facilityId };
  return { fresh: false, facilityId, result: row.result };
}

// Store the answer so a re-send gets the exact same body back.
export async function finishIdempotency({ facilityId, scope, key, result }) {
  const k = cleanKey(key);
  if (!facilityId || !k) return;
  await sql(
    `update idempotency_keys set result = $4::jsonb, updated_at = now()
     where facility_id = $1 and scope = $2 and key = $3`,
    [facilityId, scope, k, JSON.stringify(result)]
  );
}

// The write failed, so release the key and let the client retry it cleanly.
export async function releaseIdempotency({ facilityId, scope, key }) {
  const k = cleanKey(key);
  if (!facilityId || !k) return;
  await sql(`delete from idempotency_keys where facility_id = $1 and scope = $2 and key = $3`, [facilityId, scope, k]);
}

// Pull the key/device off a request body in the one shape every route uses.
export function clientKey(body) {
  const b = body || {};
  return {
    key: b.idempotencyKey || b.idempotency_key || b.clientKey || b.client_key || null,
    deviceId: b.deviceId || b.device_id || null
  };
}
