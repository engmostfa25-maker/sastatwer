#!/usr/bin/env node
// Database check for the lazy hash migration: the write lands once, the view
// counts it, and a row that already has a hash is never offered the fallback.
// Creates two throwaway rows and deletes them again.
import { neon } from '@neondatabase/serverless';
import { testDatabaseUrl } from './test-guard.mjs';
import { resolveLegacyLogin, getHashMigrationStatus } from '../api/repositories/lazy-hash.js';

const client = neon(testDatabaseUrl());
// same shape as api/db.js: text + params, going through .query
const sql = (text, params) => client.query(text, params);
const hashPassword = async (p) => `FAKEHASH:${p}`;
let failures = 0;
const check = (name, cond, detail = '') => {
  if (cond) console.log(`  ok   ${name}`);
  else { failures += 1; console.log(`  FAIL ${name} ${detail}`); }
};

const before = await getHashMigrationStatus(sql);
const trn = (t) => t.find((r) => r.table_name === 'trainers');
await sql(`delete from trainers where code = 'TRN-ZTEST'`);
await sql(`delete from members where code = 'MEM-ZTEST'`);
await sql(`insert into trainers (code, name, username, password_hash, legacy_imported)
                 values ('TRN-ZTEST', 'اختبار', 'trn_ztest', null, true)`);
const fac = (await sql(`select id from facilities order by code limit 1`))[0];
await sql(`insert into members (code, facility_id, name, username, password_hash, legacy_imported)
                 values ('MEM-ZTEST', $1, 'اختبار', 'mem_ztest', null, false)`, [fac.id]);

const pre = await getHashMigrationStatus(sql);   // with the throwaway rows in place

try {
  console.log('first login of an imported trainer row');
  const row = (await sql(`select code, password_hash, legacy_imported from trainers where code = 'TRN-ZTEST'`))[0];
  const first = await resolveLegacyLogin({
    table: 'trainers', row, password: 'right',
    legacyVerify: async (pw) => ({ ok: pw === 'right' }), hashPassword, sql
  });
  check('login succeeded', first.ok === true, JSON.stringify(first));
  check('reported migrated', first.migrated === true);
  const after = (await sql(`select password_hash, hash_migrated_at from trainers where code = 'TRN-ZTEST'`))[0];
  check('hash written to the row', after.password_hash === 'FAKEHASH:right', after.password_hash);
  check('moment recorded', after.hash_migrated_at !== null);

  const mid = await getHashMigrationStatus(sql);
  check('view migrated count went up by one', trn(mid).migrated === trn(pre).migrated + 1, JSON.stringify([trn(pre), trn(mid)]));
  check('view awaiting count went down by one', trn(mid).awaiting_first_login === trn(pre).awaiting_first_login - 1, JSON.stringify([trn(pre), trn(mid)]));
  check('view total is unchanged by a login', trn(mid).total === trn(pre).total);

  console.log('second attempt on the same row never reaches the legacy store');
  let legacyCalled = false;
  const again = await resolveLegacyLogin({
    table: 'trainers', row: after, password: 'right',
    legacyVerify: async () => { legacyCalled = true; return { ok: true }; }, hashPassword, sql
  });
  check('refused as has_hash', again.reason === 'has_hash', JSON.stringify(again));
  check('legacy store untouched', legacyCalled === false);

  console.log('a row that was not imported cannot use the fallback');
  const memRow = (await sql(`select code, password_hash, legacy_imported from members where code = 'MEM-ZTEST'`))[0];
  const notLegacy = await resolveLegacyLogin({
    table: 'members', row: memRow, password: 'right',
    legacyVerify: async () => ({ ok: true }), hashPassword, sql
  });
  check('refused as not_legacy', notLegacy.reason === 'not_legacy', JSON.stringify(notLegacy));
  const memAfter = (await sql(`select password_hash from members where code = 'MEM-ZTEST'`))[0];
  check('no hash written', memAfter.password_hash === null);
} finally {
  await sql(`delete from trainers where code = 'TRN-ZTEST'`);
  await sql(`delete from members where code = 'MEM-ZTEST'`);
  const end = await getHashMigrationStatus(sql);
  console.log('after cleanup:', JSON.stringify(end));
  const clean = end.find((r) => r.table_name === 'trainers');
  check('test rows gone, counts back to the start', clean.total === trn(before).total && clean.migrated === trn(before).migrated, JSON.stringify(clean));
}
console.log(failures === 0 ? '\nall database checks hold' : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
