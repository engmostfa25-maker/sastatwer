// No password hash may leave the API in any response, public or staff.
// Runs a local server against the JSON store fixture and walks the endpoints.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';

const PORT = 3107, BASE = `http://127.0.0.1:${PORT}`;
const env = { ...process.env, STORE_FILE: '/tmp/e2e-store.json', STORE_BACKEND: '', AUTH_SECRET: 'e2e-secret',
  SUPER_ADMIN_PASSWORD: 'E2eSuper!23', PORT: String(PORT) };
const child = spawn(process.execPath, ['scripts/serve-local.mjs'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
child.stderr.on('data', (d) => process.stderr.write(d));
child.stdout.on('data', () => {});
for (let i = 0; i < 100; i += 1) { try { await fetch(BASE + '/api/plans'); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }

let fails = 0;
const SECRET = /^(adminPass|password|password_hash|passwordHash|hash|secret|token|totp|otp)$/i;
const walk = (value, path, hits) => {
  if (value === null || typeof value !== 'object') return;
  for (const [k, v] of Object.entries(value)) {
    if (SECRET.test(k)) hits.push(`${path}.${k}`);
    else walk(v, `${path}.${k}`, hits);
  }
};
const probe = async (label, url, headers) => {
  const r = await fetch(BASE + url, { headers });
  const body = await r.json().catch(() => ({}));
  const hits = [];
  walk(body, '', hits);
  const ok = hits.length === 0;
  if (!ok) fails += 1;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label} (${r.status})${ok ? '' : ' leaked: ' + hits.slice(0, 4).join(', ')}`);
};

const su = await (await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identifier: 'admin', password: 'E2eSuper!23' }) })).json();
const auth = { authorization: 'Bearer ' + su.token, 'content-type': 'application/json' };

console.log('public endpoints');
await probe('GET /api/facilities/nearby', '/api/facilities/nearby');
await probe('GET /api/gyms/nearby', '/api/gyms/nearby');
await probe('GET /api/plans', '/api/plans');

console.log('staff endpoints');
await probe('GET /api/facilities', '/api/facilities', auth);
await probe('GET /api/members', '/api/members', auth);
await probe('GET /api/trainers', '/api/trainers', auth);

console.log('a toggle response is scrubbed too');
const facs = await (await fetch(BASE + '/api/facilities', { headers: auth })).json();
const first = (facs.data || [])[0];
if (first) {
  const t = await fetch(BASE + '/api/facilities/toggle', { method: 'POST', headers: auth, body: JSON.stringify({ id: first.id }) });
  const tj = await t.json().catch(() => ({}));
  const hits = [];
  walk(tj, '', hits);
  const ok = hits.length === 0;
  if (!ok) fails += 1;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} POST /api/facilities/toggle${ok ? '' : ' leaked: ' + hits.join(', ')}`);
  // put it back the way it was
  await fetch(BASE + '/api/facilities/toggle', { method: 'POST', headers: auth, body: JSON.stringify({ id: first.id }) });
}

child.kill();
console.log(fails === 0 ? '\nno secret left any response' : `\n${fails} leaking response(s)`);
process.exit(fails === 0 ? 0 : 1);
