#!/usr/bin/env node
// Before/after proof for the STORE_BACKEND switch, run against a local server.
// It clears the test rows' hashes before and after, so pointing it at a real
// database cannot leave a test password behind on a real account.
//   node scripts/e2e-switch.mjs
// Env: DATABASE_URL (for the postgres pass), E2E_STORE (JSON store file).
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';
import { testDatabaseUrl } from './test-guard.mjs';

const TEST_DB = testDatabaseUrl();

const db = neon(TEST_DB);
const resetHashes = async () => {
  if (!db) return;
  await db.query("update staff_users set password_hash = null, hash_migrated_at = null where username = 'asdfg'");
  await db.query("update trainers set password_hash = null, hash_migrated_at = null where username = 'big_ramy'");
};
const hashState = async () => {
  if (!db) return null;
  const a = (await db.query("select password_hash is not null as h from staff_users where username = 'asdfg'"))[0];
  const t = (await db.query("select password_hash is not null as h from trainers where username = 'big_ramy'"))[0];
  return { admin: Boolean(a && a.h), trainer: Boolean(t && t.h) };
};

const STORE = process.env.E2E_STORE || '/tmp/e2e-store.json';
const PORT = Number(process.env.E2E_PORT || 3101);
const BASE = `http://127.0.0.1:${PORT}`;
const SU = { user: 'admin', pass: process.env.SUPER_ADMIN_PASSWORD || 'E2eSuper!23' };
const CREDS = {
  admin: { identifier: 'asdfg', password: 'E2eAdmin!23' },
  trainer: { identifier: 'big_ramy', password: 'E2eTrainer!23' },
  member: { identifier: 'mo_kamal', password: 'E2eMember!23' }
};

const post = async (path, body, token) => {
  const r = await fetch(BASE + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body)
  });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const get = async (path, token) => {
  const r = await fetch(BASE + path, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};

async function start(env) {
  const child = spawn(process.execPath, ['scripts/serve-local.mjs'], {
    env: { ...process.env, ...env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  child.stdout.on('data', () => {});
  child.stderr.on('data', (d) => process.stderr.write(d));
  for (let i = 0; i < 100; i += 1) {
    try { await fetch(BASE + '/api/plans'); return child; } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  throw new Error('server did not start');
}

async function run(label, env) {
  const before = await hashState();
  const child = await start(env);
  const out = { label, checks: [] };
  const add = (name, ok, detail) => out.checks.push({ name, ok, detail });
  try {
    const su = await post('/api/auth/login', { identifier: SU.user, password: SU.pass });
    add('superadmin login', su.status === 200 && su.body.role === 'superadmin', `${su.status} ${su.body.role || su.body.message}`);
    const token = su.body.token;

    const facs = await get('/api/facilities', token);
    const codes = (facs.body.data || []).map((f) => f.id).sort();
    add('facility list', facs.status === 200 && codes.length > 0, `${facs.status} ${codes.join(',') || facs.body.message || ''}`);
    out.facilityCodes = codes;

    for (const [role, creds] of Object.entries(CREDS)) {
      const r = await post('/api/auth/login', creds);
      add(`${role} login`, r.status === 200 && r.body.success === true, `${r.status} ${r.body.role || r.body.message || ''}`);
    }
    if (before && env.STORE_BACKEND) {
      const after = await hashState();
      out.hashBefore = before;
      out.hashAfter = after;
      add('admin hash written by the first login', before.admin === false && after.admin === true, `${before.admin} -> ${after.admin}`);
      add('trainer hash written by the first login', before.trainer === false && after.trainer === true, `${before.trainer} -> ${after.trainer}`);
    }
  } finally {
    child.kill();
    await new Promise((r) => setTimeout(r, 300));
  }
  return out;
}

const store = JSON.parse(readFileSync(STORE, 'utf8'));
const results = [];
results.push(await run('json (before)', { STORE_FILE: STORE, STORE_BACKEND: '', AUTH_SECRET: 'e2e-secret' }));
await resetHashes();
results.push(await run('postgres (after)', { STORE_FILE: STORE, DATABASE_URL: TEST_DB, STORE_BACKEND: process.env.E2E_BACKEND || 'facilities,trainers', AUTH_SECRET: 'e2e-secret' }));

let bad = 0;
for (const r of results) {
  console.log(`\n== ${r.label}`);
  for (const c of r.checks) {
    console.log(`  ${c.ok ? 'ok  ' : 'FAIL'} ${c.name}  (${c.detail})`);
    if (!c.ok) bad += 1;
  }
}
// Leave the database as we found it: a run against a real database must not
// keep the hashes its test logins wrote.
await resetHashes();

writeFileSync('/tmp/e2e-switch-result.json', JSON.stringify(results, null, 1));
console.log(bad === 0 ? '\nboth passes clean' : `\n${bad} failing check(s)`);
process.exit(bad === 0 ? 0 : 1);
