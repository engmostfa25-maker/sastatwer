// Dues, receipts and the drawer, proven against the test database only.
import { spawn } from 'node:child_process';
import { neon } from '@neondatabase/serverless';
import { testDatabaseUrl } from './test-guard.mjs';

const db = neon(testDatabaseUrl());
const PORT = 3106, BASE = `http://127.0.0.1:${PORT}`;
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails += 1; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name} ${detail}`); };

const reset = async () => {
  await db.query("delete from receipts where member_id = (select id from members where code = 'MEM-2384')");
  await db.query("delete from payments where member_id = (select id from members where code = 'MEM-2384')");
  await db.query("delete from member_dues where member_id = (select id from members where code = 'MEM-2384')");
};
await reset();
const due = (await db.query(`insert into member_dues (facility_id, member_id, kind, description, amount, due_date)
  select f.id, m.id, 'membership', 'اشتراك ديسمبر', 600, '2026-11-24'
  from facilities f, members m where f.code = 'FAC-01' and m.code = 'MEM-2384' returning id`))[0];

const env = { ...process.env, STORE_FILE: '/tmp/e2e-store.json', STORE_BACKEND: 'facilities,trainers,members',
  DATABASE_URL: process.env.TEST_DATABASE_URL, AUTH_SECRET: 'e2e-secret', SUPER_ADMIN_PASSWORD: 'E2eSuper!23', PORT: String(PORT) };
const child = spawn(process.execPath, ['scripts/serve-local.mjs'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
child.stderr.on('data', (d) => process.stderr.write(d));
child.stdout.on('data', () => {});
for (let i = 0; i < 100; i += 1) { try { await fetch(BASE + '/api/plans'); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }

const login = await (await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identifier: 'admin', password: 'E2eSuper!23' }) })).json();
const auth = { authorization: 'Bearer ' + login.token, 'content-type': 'application/json' };

console.log('the dues list');
const dues = await (await fetch(BASE + '/api/dues', { headers: auth })).json();
check('one due listed', dues.count === 1, `count ${dues.count}`);
check('outstanding is 600', dues.totalOutstanding === 600, `total ${dues.totalOutstanding}`);
check('days late computed from the due date', dues.data[0].daysLate > 0, `daysLate ${dues.data[0] && dues.data[0].daysLate}`);

console.log('a full payment issues a numbered receipt');
const pay = await (await fetch(BASE + '/api/payments', { method: 'POST', headers: auth, body: JSON.stringify({ memberId: 'MEM-2384', facilityId: 'FAC-01', amount: 600, method: 'cash', dueId: due.id }) })).json();
check('payment accepted', pay.success === true, pay.message || '');
check('receipt carries a year-numbered serial', Boolean(pay.receipt && /^\d{4}-\d{6}$/.test(pay.receipt.number)), pay.receipt && pay.receipt.number);
check('due marked paid', pay.receipt && pay.receipt.dueStatus === 'paid', pay.receipt && pay.receipt.dueStatus);

console.log('the ledger shows both sides');
const led = await (await fetch(BASE + '/api/members/MEM-2384/ledger', { headers: auth })).json();
check('one receipt in the ledger', led.receipts.length === 1, `receipts ${led.receipts.length}`);
check('balance is zero after full payment', led.balance.outstanding === 0, `outstanding ${led.balance.outstanding}`);
check('total paid is 600', led.balance.totalPaid === 600, `paid ${led.balance.totalPaid}`);

console.log('a partial payment leaves a balance');
const due2 = (await db.query(`insert into member_dues (facility_id, member_id, kind, description, amount, due_date)
  select f.id, m.id, 'pt', 'حصص مدرب', 600, '2026-12-01'
  from facilities f, members m where f.code = 'FAC-01' and m.code = 'MEM-2384' returning id`))[0];
const pay2 = await (await fetch(BASE + '/api/payments', { method: 'POST', headers: auth, body: JSON.stringify({ memberId: 'MEM-2384', facilityId: 'FAC-01', amount: 200, method: 'cash', dueId: due2.id }) })).json();
check('second receipt takes the next number', Boolean(pay2.receipt && pay2.receipt.number !== (pay.receipt && pay.receipt.number)), pay2.receipt && pay2.receipt.number);
check('due is partial', pay2.receipt && pay2.receipt.dueStatus === 'partial', pay2.receipt && pay2.receipt.dueStatus);
const led2 = await (await fetch(BASE + '/api/members/MEM-2384/ledger', { headers: auth })).json();
check('400 still outstanding', led2.balance.outstanding === 400, `outstanding ${led2.balance.outstanding}`);

console.log('a receipt can be read back by its number');
const [yr, num] = String(pay.receipt.number).split('-');
const rec = await (await fetch(BASE + '/api/receipts/' + yr + '/' + Number(num), { headers: auth })).json();
check('receipt found by its number', rec.success === true && rec.receipt.number === pay.receipt.number, rec.message || '');
check('it carries the member and the amount', rec.receipt && rec.receipt.memberCode === 'MEM-2384' && rec.receipt.amount === 600);

console.log('a payment with no amount is refused');
const bad = await fetch(BASE + '/api/payments', { method: 'POST', headers: auth, body: JSON.stringify({ memberId: 'MEM-2384', facilityId: 'FAC-01', amount: 0 }) });
check('zero amount refused', bad.status === 400, `status ${bad.status}`);

child.kill();
await reset();
console.log(fails === 0 ? '\nall ledger checks hold' : `\n${fails} failing check(s)`);
process.exit(fails === 0 ? 0 : 1);
