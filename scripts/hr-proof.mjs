// HR proven end to end on a database built from this repository's migrations
// only: staff attendance, the payroll and its deductions, the rent that bills
// itself, and the net profit the reports screen reads.
//
// It runs a real Postgres (PGlite, Postgres compiled to WebAssembly) in this
// process, applies migrations/*.sql to an empty database, starts the real API
// handler over HTTP, and drives it the way the console does. Nothing here can
// reach production: DATABASE_URL is never read on this path.
//
//   node scripts/hr-proof.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.PGLITE_DIR = 'memory://';
process.env.AUTH_SECRET = 'hr-proof-secret';
process.env.SUPER_ADMIN_PASSWORD = 'HrProof!23';
process.env.STORE_BACKEND = 'all';
delete process.env.DATABASE_URL;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { sql, sqlScript } = await import('../api/db.js');
const { default: handler } = await import('../api/index.js');

let fails = 0;
const check = (name, ok, detail = '') => {
  if (!ok) fails += 1;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? '  ' + detail : ''}`);
};

// ---- the database this repository can build on its own ----
const files = fs.readdirSync(path.join(root, 'migrations')).filter((f) => f.endsWith('.sql')).sort();
// PGlite has no contrib modules; gen_random_uuid() is built in from Postgres 13,
// which is the only thing the pgcrypto extension was there for.
const strip = (text) => text.replace(/create\s+extension[^;]*;/gi, '');
// 003 mints a share token with gen_random_bytes() from pgcrypto. This stands in
// for it here so the receipt migration applies; production has the real one.
await sqlScript(`create or replace function gen_random_bytes(n integer) returns bytea
  language sql volatile as $$
    select decode(string_agg(lpad(to_hex((random() * 255)::int), 2, '0'), ''), 'hex')
    from generate_series(1, n)
  $$`);
for (const f of files) {
  const body = strip(fs.readFileSync(path.join(root, 'migrations', f), 'utf8'));
  try {
    await sqlScript(body);
  } catch (e) {
    console.log(`  FAIL migration ${f}: ${e.message}`);
    process.exit(1);
  }
}
console.log(`migrations applied: ${files.length} (${files.join(', ')})`);

// The HR migration twice: a database that already has the tables must not break
// when it is applied again. (001 is not written to be re-runnable; 007 is.)
await sqlScript(strip(fs.readFileSync(path.join(root, 'migrations', '007_hr.sql'), 'utf8')));
console.log('007_hr.sql re-applied without error');

// ---- the API, over HTTP, exactly as the console calls it ----
const PORT = Number(process.env.PORT || 3110);
const BASE = `http://127.0.0.1:${PORT}`;
const server = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString('utf8');
  if (raw) { try { req.body = JSON.parse(raw); } catch { req.body = raw; } }
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (obj) => { if (!res.headersSent) res.setHeader('content-type', 'application/json; charset=utf-8'); res.end(JSON.stringify(obj)); return res; };
  res.send = (v) => { res.end(typeof v === 'string' ? v : JSON.stringify(v)); return res; };
  try { await handler(req, res); } catch (e) {
    if (!res.headersSent) res.statusCode = 500;
    res.end(JSON.stringify({ success: false, message: String(e && e.message || e) }));
  }
});
await new Promise((r) => server.listen(PORT, r));

const call = async (method, url, body, token) => {
  const res = await fetch(BASE + url, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  let json = null;
  try { json = await res.json(); } catch { json = null; }
  return { status: res.status, body: json };
};

// ---- seed: one gym, one employee with the three rates the payroll needs ----
const FAC = 'FAC-01';
await sql(
  `insert into facilities (code, name, status, phone)
   values ($1, 'صالة الاختبار', 'active', '01000000000')
   on conflict (code) do nothing`,
  [FAC]
);

const login = await call('POST', '/api/auth/login', { identifier: 'admin', password: process.env.SUPER_ADMIN_PASSWORD });
const platformToken = login.body && login.body.token;
check('superadmin signs in', Boolean(platformToken), login.body && login.body.message || '');

// The owner's own session is aggregate-only by design; a gym's staff and money
// are reached the way the console does it, by entering that gym.
const switched = await call('POST', '/api/admin/switch-facility', { facilityId: FAC }, platformToken);
const token = switched.body && switched.body.token;
check('the owner enters the gym as its manager', Boolean(token) && switched.body.facilityId === FAC, switched.body && switched.body.message || '');

console.log('\nthe employee file carries the deduction rates');
const made = await call('POST', '/api/employees', {
  facilityId: FAC,
  name: 'موظف الاختبار',
  phone: '01111111111',
  role: 'كاشير',
  salary: 6000,
  workDaysPerWeek: 6,
  absenceDeductionPerDay: 200,
  lateDeductionPerHour: 50,
  shiftStart: '09:00',
  shiftEnd: '17:00',
  createAccount: false
}, token);
check('employee created', made.status === 200 && made.body && made.body.success === true, made.body && made.body.message);
const employee = made.body && made.body.data;
check('rates stored', employee && employee.workDaysPerWeek === 6 && employee.absenceDeductionPerDay === 200 && employee.lateDeductionPerHour === 50,
  employee && JSON.stringify({ days: employee.workDaysPerWeek, absence: employee.absenceDeductionPerDay, late: employee.lateDeductionPerHour }));
check('shift start stored', employee && String(employee.shiftStart || '').slice(0, 5) === '09:00', employee && String(employee.shiftStart));

// A shift start on file is what makes lateness a number instead of «غير متاح».
const empCode = employee && employee.id;

console.log('\nattendance: a punch records the arrival and the lateness');
// 09:40 Cairo on the 3rd of this month is 40 minutes late against a 09:00 shift.
const month = new Date().toISOString().slice(0, 7);
const day = `${month}-03`;
const punchIn = await call('POST', '/api/attendance', {
  facilityId: FAC, employeeId: empCode, action: 'in', at: `${day}T09:40:00+02:00`, idempotencyKey: 'hr-proof-punch-1'
}, token);
check('punch in accepted', punchIn.status === 200 && punchIn.body && punchIn.body.success === true, punchIn.body && punchIn.body.message);
const rec = punchIn.body && punchIn.body.attendance;
check('lateness computed from the shift start', rec && rec.lateMinutes === 40, rec && `lateMinutes ${rec.lateMinutes}`);
check('the punch belongs to the gym day', rec && rec.day === day, rec && `day ${rec.day}`);

// The same punch again, from the offline queue: same answer, no second row.
const again = await call('POST', '/api/attendance', {
  facilityId: FAC, employeeId: empCode, action: 'in', at: `${day}T09:40:00+02:00`, idempotencyKey: 'hr-proof-punch-1'
}, token);
const rows = await sql(`select count(*)::int as n from employee_attendance where day = $1::date`, [day]);
check('the retried punch does not write a second row', rows[0].n === 1, `rows ${rows[0].n}`);
check('the retried punch answers the same thing', again.body && again.body.success === true);

const punchOut = await call('POST', '/api/attendance', {
  facilityId: FAC, employeeId: empCode, action: 'out', at: `${day}T17:10:00+02:00`
}, token);
check('punch out accepted', punchOut.status === 200 && punchOut.body && punchOut.body.attendance && punchOut.body.attendance.checkOut, punchOut.body && punchOut.body.message);

const sheet = await call('GET', `/api/attendance?facilityId=${FAC}&day=${day}`, null, token);
check('the day sheet lists the punch', sheet.body && sheet.body.count === 1 && sheet.body.data[0].employeeId === empCode, sheet.body && `count ${sheet.body.count}`);

const summary = await call('GET', `/api/attendance/summary?facilityId=${FAC}&from=${month}-01&to=${month}-28`, null, token);
const sRow = summary.body && summary.body.data && summary.body.data.find((r) => r.employeeId === empCode);
check('the month summary counts one day present', sRow && sRow.daysPresent === 1, sRow && `daysPresent ${sRow.daysPresent}`);
check('the month summary carries 40 late minutes', sRow && sRow.lateMinutes === 40, sRow && `lateMinutes ${sRow.lateMinutes}`);

console.log('\npayroll: base minus the late deduction minus the absence deduction');
const built = await call('POST', '/api/payroll/runs', { facilityId: FAC, month }, token);
check('a run is built', (built.status === 200 || built.status === 201) && built.body && built.body.success === true, built.body && built.body.message);
const run = built.body && built.body.run;
const line = run && run.lines && run.lines[0];
check('one line for the employee', Boolean(line), run && `lines ${run.lines && run.lines.length}`);
check('base salary 6000', line && line.baseSalary === 6000, line && `base ${line.baseSalary}`);
check('40 late minutes at 50/hour is 33.33', line && Math.abs(line.deduction - line.absenceDeduction - 33.33) < 0.01,
  line && `deduction ${line.deduction} absence ${line.absenceDeduction}`);
check('absence is priced from the days expected so far', line && line.absenceDeduction > 0 && line.absenceUnknown === false,
  line && `absenceDays ${line.absenceDays} absenceDeduction ${line.absenceDeduction}`);
check('net = base - deduction', line && Math.abs(line.net - (line.baseSalary - line.deduction)) < 0.01, line && `net ${line.net}`);
check('the run totals add up', run && Math.abs(run.totalNet - (run.totalBase - run.totalDeductions + run.totalBonus)) < 0.01,
  run && `base ${run.totalBase} deductions ${run.totalDeductions} net ${run.totalNet}`);

const draft = await call('GET', `/api/reports/net-profit?facilityId=${FAC}&from=${month}-01&to=${month}-28`, null, token);
check('a draft run is not subtracted from profit', draft.body && draft.body.payroll === 0,
  draft.body && `payroll ${draft.body.payroll}`);

const approved = await call('POST', `/api/payroll/runs/${run.id}/status`, { facilityId: FAC, status: 'approved' }, token);
check('the run is approved', approved.status === 200 && approved.body && approved.body.success === true, approved.body && approved.body.message);

console.log('\nrent: typed once, posts one voucher a month, never twice');
const rent = await call('POST', '/api/recurring-expenses', {
  facilityId: FAC, title: 'إيجار الصالة', category: 'إيجار وتأمينات', amount: 15000, dayOfMonth: 1
}, token);
check('the rent is saved', (rent.status === 200 || rent.status === 201) && rent.body && rent.body.success === true, rent.body && rent.body.message);

const firstCreated = rent.body && rent.body.generated;
check('the generator posts this month\'s voucher', Array.isArray(firstCreated) && firstCreated.length === 1, JSON.stringify(firstCreated));
check('the voucher is the rent amount', firstCreated && firstCreated[0] && firstCreated[0].amount === 15000, firstCreated && `amount ${firstCreated[0] && firstCreated[0].amount}`);
const voucherDay = firstCreated && firstCreated[0] && firstCreated[0].spentOn;
check('the voucher is dated the 1st of the month', voucherDay === `${month}-01`, `spentOn ${voucherDay}`);

const secondRun = await call('GET', `/api/recurring-expenses?facilityId=${FAC}`, null, token);
const secondCreated = secondRun.body && secondRun.body.generated;
check('running the generator again posts nothing', Array.isArray(secondCreated) && secondCreated.length === 0, JSON.stringify(secondCreated));
const rentRows = await sql(`select count(*)::int as n, coalesce(sum(amount),0) as total from expenses where recurring_template_id is not null`);
check('exactly one rent voucher exists', rentRows[0].n === 1 && Number(rentRows[0].total) === 15000, `rows ${rentRows[0].n} total ${rentRows[0].total}`);

// The cron entry point the schedule calls, with the secret, for every active gym.
const cron = await call('GET', '/api/cron/recurring-expenses', null, null);
check('the cron refuses a call without the secret', cron.status === 401, `status ${cron.status}`);

console.log('\nnet profit: revenue - expenses - payroll, each part shown');
// Money collected through the real ledger path, so the revenue side is not a stub.
const receipt = await sql(
  `with pay as (
     insert into payments (facility_id, kind, amount, method, paid_at)
     select f.id, 'other', 20000, 'cash', now() from facilities f where f.code = $1 returning id, facility_id
   )
   insert into receipts (facility_id, payment_id, number, year, amount, method, issued_at)
   select pay.facility_id, pay.id, 1, extract(year from now())::int, 20000, 'cash', now() from pay
   returning id`, [FAC]
).catch((e) => ({ error: e }));
check('a receipt can be written', !receipt.error, receipt.error ? receipt.error.message : '');

const profit = await call('GET', `/api/reports/net-profit?facilityId=${FAC}&from=${month}-01&to=${month}-28`, null, token);
const p = profit.body;
check('the report answers', profit.status === 200 && Boolean(p), profit.body && profit.body.message);
check('revenue is the money collected', p && p.revenue.total === 20000, p && `revenue ${p.revenue.total}`);
check('expenses include the rent voucher', p && p.expenses === 15000, p && `expenses ${p.expenses}`);
check('payroll is the approved run', p && Math.abs(p.payroll - run.totalNet) < 0.01, p && `payroll ${p.payroll} run ${run.totalNet}`);
check('net = revenue - expenses - payroll', p && Math.abs(p.net - (p.revenue.total - p.expenses - p.payroll)) < 0.01,
  p && `${p.revenue.total} - ${p.expenses} - ${p.payroll} = ${p.net}`);

console.log(`\n${fails === 0 ? 'all HR checks passed' : `${fails} check(s) failed`}`);
server.close();
process.exit(fails === 0 ? 0 : 1);
