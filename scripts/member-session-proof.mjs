// End-to-end proof of the member session epoch across the JSON -> Postgres cutover.
// Runs a local server with the members slice on Postgres (TEST_DATABASE_URL only).
import { spawn } from 'node:child_process';
import { neon } from '@neondatabase/serverless';
import { testDatabaseUrl } from './test-guard.mjs';

const db = neon(testDatabaseUrl());
const PORT = 3105, BASE = `http://127.0.0.1:${PORT}`;
const env = { ...process.env, STORE_FILE: '/tmp/e2e-store.json', STORE_BACKEND: 'facilities,trainers,members',
  DATABASE_URL: process.env.TEST_DATABASE_URL, AUTH_SECRET: 'e2e-secret', SUPER_ADMIN_PASSWORD: 'E2eSuper!23', PORT: String(PORT) };

let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails += 1; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name} ${detail}`); };
const login = async () => (await (await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identifier: 'mo_kamal', password: 'E2eMember!23' }) })).json());
const profile = async (token) => { const r = await fetch(BASE + '/api/member/profile', { headers: { authorization: 'Bearer ' + token } }); return { status: r.status, body: await r.json().catch(() => ({})) }; };

// start from a row whose password only exists in the JSON store
await db.query("update members set password_hash = null, hash_migrated_at = null, session_epoch = 1 where code = 'MEM-2384'");

const child = spawn(process.execPath, ['scripts/serve-local.mjs'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
child.stderr.on('data', (d) => process.stderr.write(d));
child.stdout.on('data', () => {});
for (let i = 0; i < 100; i += 1) { try { await fetch(BASE + '/api/plans'); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }

console.log('first login on a row with no hash (legacy JSON credential)');
const a = await login();
check('login succeeds', a.success === true && Boolean(a.token), `status role=${a.role}`);
const p1 = await profile(a.token);
check('first request with that token', p1.status === 200, `status ${p1.status}`);
const p2 = await profile(a.token);
check('second request with the same token', p2.status === 200, `status ${p2.status}`);
const row = (await db.query("select password_hash is not null as h, hash_migrated_at is not null as m from members where code = 'MEM-2384'"))[0];
check('hash written to the row on that login', row.h === true && row.m === true, `hash=${row.h} migrated=${row.m}`);

console.log('login again, now against the stored hash');
const b = await login();
check('login succeeds', b.success === true && Boolean(b.token));
const p3 = await profile(b.token);
check('request with the new token', p3.status === 200, `status ${p3.status}`);

console.log('a password rotation must still revoke older sessions');
await db.query("update members set session_epoch = session_epoch + 1 where code = 'MEM-2384'");
const p4 = await profile(b.token);
check('old token refused after the epoch bump', p4.status === 401, `status ${p4.status} code ${p4.body.code || ''}`);

child.kill();
await db.query("update members set password_hash = null, hash_migrated_at = null, session_epoch = 1 where code = 'MEM-2384'");
console.log(fails === 0 ? '\nall member-session checks hold' : `\n${fails} failing check(s)`);
process.exit(fails === 0 ? 0 : 1);
