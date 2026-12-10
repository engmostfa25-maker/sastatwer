// Lazy hash migration: one login, one hash.
//
// A row the importer brought over has no password hash. On login we check the
// password against the legacy JSON store (read only) and, on success, write the
// bcrypt hash into Postgres with hash_migrated_at. Nothing is reset and nobody
// is told anything; the JSON dependency shrinks with each login.
//
// The guards are the point of this file:
//   - a row that already has a hash never reaches the legacy check, so this can
//     never become a second chance for a wrong password;
//   - only rows marked legacy_imported can use it, so a JSON-store credential
//     can never authenticate an account created after cutover;
//   - the update only lands where password_hash is still null.

const TABLES = new Set(['members', 'trainers', 'staff_users']);

export async function resolveLegacyLogin({ table, row, password, legacyVerify, hashPassword, sql }) {
  if (!TABLES.has(table)) throw new Error(`resolveLegacyLogin: unknown table ${table}`);
  if (!row) return { ok: false, reason: 'not_found' };

  // Guard 1 and 2: an existing hash means the legacy store is never consulted.
  if (row.password_hash) return { ok: false, reason: 'has_hash' };

  // Guard 3: only imported rows may fall back.
  if (!row.legacy_imported) return { ok: false, reason: 'not_legacy' };

  const legacy = await legacyVerify(String(password || '').trim());
  if (!legacy || !legacy.ok) return { ok: false, reason: 'legacy_rejected' };

  const hash = await hashPassword(String(password).trim());
  const updated = await sql(
    `update ${table}
        set password_hash = $1, hash_migrated_at = now(), updated_at = now()
      where code = $2 and password_hash is null
      returning code`,
    [hash, row.code]
  );

  return { ok: true, migrated: updated.length > 0, hash };
}

// How many rows still wait for their first login, per table.
export async function getHashMigrationStatus(sql) {
  return sql('select table_name, total, awaiting_first_login, migrated from hash_migration_status order by table_name');
}
