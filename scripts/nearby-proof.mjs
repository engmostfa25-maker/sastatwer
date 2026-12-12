// The public directory and the admin list must be the same facilities.
// Runs the API twice: once with the facilities slice on Postgres, once on the
// JSON store, and compares the directory against the admin endpoint each time.
import { spawn } from 'node:child_process';

const results = [];
const run = async (label, env, port) => {
  const BASE = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['scripts/serve-local.mjs'], {
    env: { ...process.env, SUPER_ADMIN_PASSWORD: 'E2eSuper!23', AUTH_SECRET: 'e2e-secret', ...env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe']
  });
  child.stderr.on('data', (d) => process.stderr.write(d));
  for (let i = 0; i < 150; i += 1) { try { await fetch(BASE + '/api/plans'); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  const nearby = await (await fetch(BASE + '/api/facilities/nearby')).json();
  const login = await (await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identifier: 'admin', password: 'E2eSuper!23' }) })).json();
  const admin = await (await fetch(BASE + '/api/facilities', { headers: { authorization: 'Bearer ' + login.token } })).json();
  child.kill();
  const dir = nearby.data || [];
  const adm = (admin.data || admin.facilities || []);
  const secretKeys = dir.flatMap((r) => Object.keys(r).filter((k) => /pass|hash|secret|token/i.test(k)));
  results.push({
    label,
    directory: dir.length,
    adminList: adm.length,
    idsMatch: JSON.stringify(dir.map((r) => r.id).sort()) === JSON.stringify(adm.map((r) => r.id).sort()),
    ids: dir.map((r) => r.id),
    secretKeys: [...new Set(secretKeys)],
    shapeOk: dir.every((r) => typeof r.distanceKm === 'number' && typeof r.distanceText === 'string' && typeof r.googleMapsUrl === 'string' && r.name),
    sortedByDistance: dir.every((r, i) => i === 0 || dir[i - 1].distanceKm <= r.distanceKm),
    sample: dir[0] && { id: dir[0].id, name: dir[0].name, distanceText: dir[0].distanceText }
  });
};

await run('postgres facilities', { STORE_BACKEND: 'facilities', STORE_FILE: '/tmp/e2e-store.json', DATABASE_URL: process.env.PROOF_DATABASE_URL || '' }, 3111);
await run('json store facilities', { STORE_BACKEND: '', STORE_FILE: '/tmp/e2e-store.json' }, 3112);

console.log(JSON.stringify(results, null, 2));
const bad = results.filter((r) => r.secretKeys.length || !r.shapeOk || !r.sortedByDistance || r.directory !== r.adminList || !r.idsMatch);
process.exit(bad.length ? 1 : 0);
