#!/usr/bin/env node
// Guards for the lazy hash migration. No database needed: the sql call and the
// legacy check are fakes, and the test asserts what each guard lets through.
import { resolveLegacyLogin } from '../api/repositories/lazy-hash.js';

let failures = 0;
const check = (name, cond, detail = '') => {
  if (cond) console.log(`  ok   ${name}`);
  else { failures += 1; console.log(`  FAIL ${name} ${detail}`); }
};

const hashPassword = async (p) => `HASH(${p})`;
const makeSql = () => {
  const calls = [];
  const sql = async (text, params) => { calls.push({ text, params }); return [{ code: 'X' }]; };
  sql.calls = calls;
  return sql;
};

console.log('guard: a row that already has a hash never consults the legacy store');
{
  const sql = makeSql();
  let legacyCalled = false;
  const out = await resolveLegacyLogin({
    table: 'members',
    row: { code: 'MEM-1', password_hash: 'HASH(old)', legacy_imported: true },
    password: 'whatever',
    legacyVerify: async () => { legacyCalled = true; return { ok: true }; },
    hashPassword, sql
  });
  check('reason is has_hash', out.reason === 'has_hash', JSON.stringify(out));
  check('legacy store was not consulted', legacyCalled === false);
  check('no write happened', sql.calls.length === 0);
}

console.log('guard: a row created after cutover can never use a legacy credential');
{
  const sql = makeSql();
  let legacyCalled = false;
  const out = await resolveLegacyLogin({
    table: 'members',
    row: { code: 'MEM-2', password_hash: null, legacy_imported: false },
    password: 'correct-from-json-store',
    legacyVerify: async () => { legacyCalled = true; return { ok: true }; },
    hashPassword, sql
  });
  check('reason is not_legacy', out.reason === 'not_legacy', JSON.stringify(out));
  check('legacy store was not consulted', legacyCalled === false);
  check('no write happened', sql.calls.length === 0);
}

console.log('guard: an imported row with a wrong password is refused and stays hashless');
{
  const sql = makeSql();
  const out = await resolveLegacyLogin({
    table: 'trainers',
    row: { code: 'TRN-1', password_hash: null, legacy_imported: true },
    password: 'wrong',
    legacyVerify: async () => ({ ok: false }),
    hashPassword, sql
  });
  check('reason is legacy_rejected', out.reason === 'legacy_rejected', JSON.stringify(out));
  check('no write happened', sql.calls.length === 0);
}

console.log('first login of an imported row writes the hash once');
{
  const sql = makeSql();
  const out = await resolveLegacyLogin({
    table: 'staff_users',
    row: { code: 'STF-01', password_hash: null, legacy_imported: true },
    password: 'right',
    legacyVerify: async () => ({ ok: true }),
    hashPassword, sql
  });
  check('login succeeded', out.ok === true);
  check('reported as migrated', out.migrated === true);
  check('exactly one write', sql.calls.length === 1);
  check('write targets staff_users', /update staff_users/.test(sql.calls[0].text));
  check('write only lands where the hash is still empty', /password_hash is null/.test(sql.calls[0].text));
  check('write records the moment', /hash_migrated_at = now\(\)/.test(sql.calls[0].text));
  check('write stores the new hash', sql.calls[0].params[0] === 'HASH(right)');
  check('write is keyed by the row code', sql.calls[0].params[1] === 'STF-01');
}

console.log('a hash set by another request in between is not overwritten');
{
  const sql = async () => [];   // the update matched no row
  const out = await resolveLegacyLogin({
    table: 'members',
    row: { code: 'MEM-3', password_hash: null, legacy_imported: true },
    password: 'right',
    legacyVerify: async () => ({ ok: true }),
    hashPassword, sql
  });
  check('login still succeeds', out.ok === true);
  check('reported as not migrated', out.migrated === false);
}

console.log('the table name cannot come from outside');
{
  let threw = false;
  try {
    await resolveLegacyLogin({ table: 'members; drop table members', row: {}, password: 'x', legacyVerify: async () => ({ ok: true }), hashPassword, sql: makeSql() });
  } catch { threw = true; }
  check('unknown table throws', threw);
}

console.log(failures === 0 ? '\nall guards hold' : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
