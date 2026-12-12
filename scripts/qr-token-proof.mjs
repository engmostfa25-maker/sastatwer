// The gate token must not appear in staff member listings, and only a facility
// admin or the superadmin may ask for one member's token.
import { spawn } from 'node:child_process';

const PORT = 3108, BASE = `http://127.0.0.1:${PORT}`;
const env = { ...process.env, STORE_FILE: '/tmp/e2e-store.json', STORE_BACKEND: '', AUTH_SECRET: 'e2e-secret',
  SUPER_ADMIN_PASSWORD: 'E2eSuper!23', PORT: String(PORT) };
const child = spawn(process.execPath, ['scripts/serve-local.mjs'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
child.stderr.on('data', (d) => process.stderr.write(d));
child.stdout.on('data', () => {});
for (let i = 0; i < 100; i += 1) { try { await fetch(BASE + '/api/plans'); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }

let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails += 1; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name} ${detail}`); };
const login = async (identifier, password) => (await (await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identifier, password }) })).json());

const su = await login('admin', 'E2eSuper!23');
const coach = await login('big_ramy', 'E2eTrainer!23');
const suAuth = { authorization: 'Bearer ' + su.token };
const coachAuth = { authorization: 'Bearer ' + coach.token };

console.log('the listing no longer carries the token');
const list = await (await fetch(BASE + '/api/members', { headers: suAuth })).json();
const withToken = (list.data || []).filter((m) => Object.prototype.hasOwnProperty.call(m, 'qrToken'));
check('no member row has qrToken', withToken.length === 0, `rows with token: ${withToken.length}`);
check('the listing still has the member rows', (list.data || []).length > 0, `rows ${list.data.length}`);
const first = (list.data || [])[0] || {};

console.log('the card screen can still get one token');
const suQr = await fetch(BASE + '/api/members/' + encodeURIComponent(first.id) + '/qr', { headers: suAuth });
const suQrBody = await suQr.json().catch(() => ({}));
check('superadmin gets the token', suQr.status === 200 && Boolean(suQrBody.qrToken), `status ${suQr.status}`);

console.log('a trainer cannot');
const coachQr = await fetch(BASE + '/api/members/' + encodeURIComponent(first.id) + '/qr', { headers: coachAuth });
check('coach refused', coachQr.status === 403, `status ${coachQr.status}`);
const coachList = await fetch(BASE + '/api/members', { headers: coachAuth });
const coachListBody = await coachList.json().catch(() => ({}));
const coachTokens = (coachListBody.data || []).filter((m) => Object.prototype.hasOwnProperty.call(m, 'qrToken'));
check('coach listing has no token either', coachTokens.length === 0, `rows with token: ${coachTokens.length}`);

child.kill();
console.log(fails === 0 ? '\nqr token checks hold' : `\n${fails} failing check(s)`);
process.exit(fails === 0 ? 0 : 1);
