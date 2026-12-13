// The OTP login must never invent a member.
//
// Before: /api/auth/verify-otp built a member out of thin air (name "مشترك معتمد",
// phone 01012345678, facility FAC-01) for any number that passed a code, so a
// stranger got a membership card in a facility that did not exist.
//
// Run:  node scripts/test-verify-otp.mjs
// Optional: APP_BASE_URL, DATABASE_URL (adds the "nothing was written" check).
import { readFileSync } from 'node:fs';

const BASE = process.env.APP_BASE_URL || 'https://sas-dusky.vercel.app';
let failures = 0;

function pass(msg) { console.log('PASS  ' + msg); }
function fail(msg) { console.log('FAIL  ' + msg); failures += 1; }
function skip(msg) { console.log('SKIP  ' + msg); }

async function post(path, payload) {
  const res = await fetch(BASE + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  let body = {};
  try { body = await res.json(); } catch { body = {}; }
  return { status: res.status, body };
}

const phone = '0109' + String(Date.now()).slice(-7); // a number with no membership

let countBefore = null;
if (process.env.DATABASE_URL) {
  const { neon } = await import('@neondatabase/serverless');
  const sql = neon(process.env.DATABASE_URL);
  const rows = await sql.query('select count(*)::int as n from members');
  countBefore = rows[0].n;
} else {
  skip('members count check needs DATABASE_URL');
}

const sent = await post('/api/auth/send-otp', { phone, provider: 'phone' });
sent.status === 200 ? pass('send-otp accepts the request') : fail(`send-otp returned ${sent.status}`);

const wrong = await post('/api/auth/verify-otp', { code: '000000', target: phone, provider: 'phone' });
wrong.status === 401 ? pass('a wrong code is rejected') : fail(`wrong code returned ${wrong.status}`);

if (sent.body.otpCode) {
  const real = await post('/api/auth/verify-otp', { code: sent.body.otpCode, target: phone, provider: 'phone' });
  real.status === 404
    ? pass('a real code for a number with no membership is refused')
    : fail(`expected 404 for an unknown number, got ${real.status}`);
  real.body.token
    ? fail('a session token was issued for a number with no membership')
    : pass('no session token issued');
  /مفيش عضوية مسجلة/.test(real.body.message || '')
    ? pass('the refusal explains that there is no membership')
    : fail('the refusal message is not the expected one');
} else {
  skip('real-code case needs OTP_DEBUG_CODE=true on the server; the code is not readable from outside');
}

if (countBefore !== null) {
  const { neon } = await import('@neondatabase/serverless');
  const sql = neon(process.env.DATABASE_URL);
  const rows = await sql.query('select count(*)::int as n from members');
  const countAfter = rows[0].n;
  countAfter === countBefore
    ? pass(`members count unchanged (${countAfter})`)
    : fail(`members changed ${countBefore} -> ${countAfter}`);
}

// Regression guard: the fabricated identity must not come back.
const src = readFileSync(new URL('../api/index.js', import.meta.url), 'utf8');
!src.includes('01012345678')
  ? pass('no hardcoded placeholder phone in the API')
  : fail('the placeholder phone 01012345678 is back in api/index.js');
!src.includes("facilityName: 'Tatweer Gym Hub'")
  ? pass('no hardcoded facility name in the API')
  : fail("the hardcoded facility name 'Tatweer Gym Hub' is back in api/index.js");
!/\|\|\s*'FAC-01'/.test(src)
  ? pass('no FAC-01 fallback left in the API')
  : fail("a 'FAC-01' fallback is back in api/index.js");

console.log(failures === 0 ? '\nALL CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
