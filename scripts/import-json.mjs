#!/usr/bin/env node
/**
 * Import the legacy JSON store into Postgres.
 *
 *   node scripts/import-json.mjs --file tatweer_data.json            # dry run (default)
 *   node scripts/import-json.mjs --file tatweer_data.json --apply    # writes
 *
 * Dry run prints a reconciliation report and touches no database.
 * Apply upserts on the legacy `code` columns, so it is safe to re-run:
 * a second run updates the same rows instead of creating new ones.
 *
 * Env: DATABASE_URL (only needed with --apply).
 */
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const get = (name, fallback = null) => {
  const i = args.indexOf(name);
  return i === -1 ? fallback : args[i + 1];
};
const file = get('--file');
const apply = args.includes('--apply');
if (!file) {
  console.error('usage: node scripts/import-json.mjs --file <tatweer_data.json> [--apply]');
  process.exit(2);
}

const raw = JSON.parse(readFileSync(file, 'utf8'));
const list = (k) => (Array.isArray(raw[k]) ? raw[k] : []);
const facilities = list('facilities');
const members = list('members');
const trainers = list('trainers');
const classes = list('classes');
const expenses = list('expenses');
const products = list('products');
const orders = list('orders');
const checkins = list('checkins');
const bookings = list('bookings');
const leads = list('leads');

const code = (row, fallback) => String(row.id || row.code || fallback || '').trim();
const isHash = (v) => typeof v === 'string' && /^\$2[aby]\$/.test(v);
const num = (v, d = 0) => (v === undefined || v === null || v === '' || Number.isNaN(Number(v)) ? d : Number(v));
const dateOnly = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);

// ---- facilities ----
const facilityRows = [];
const facilityCodeToCode = new Map();
for (const f of facilities) {
  const c = code(f, `FAC-${facilityRows.length + 1}`);
  facilityCodeToCode.set(c, c);
  facilityRows.push({
    code: c,
    name: String(f.name || 'صالة بدون اسم').trim(),
    city: f.city ?? null,
    address: f.address ?? null,
    phone: f.phone ?? null,
    manager_name: f.managerName ?? f.manager ?? null,
    plan: f.plan ?? null,
    status: f.status === 'suspended' ? 'suspended' : 'active',
    monthly_fee: num(f.monthlyFee ?? f.price),
    lat: f.lat ?? null,
    lng: f.lng ?? null
  });
}

// ---- members ----
const memberRows = [];
const seenByPhone = new Map();   // `${facilityCode}|${phone}` -> first member code
const seenByUsername = new Map();
const problems = [];
for (const m of members) {
  const c = code(m, `MEM-${memberRows.length + 1}`);
  const facilityCode = String(m.facilityId || m.facilityCode || '').trim();
  if (facilityCode && !facilityCodeToCode.has(facilityCode)) {
    problems.push(`member ${c}: unknown facility ${facilityCode}`);
  }
  const phone = String(m.phone || '').trim();
  const key = `${facilityCode}|${phone}`;
  let duplicateOf = null;
  if (phone && seenByPhone.has(key)) duplicateOf = seenByPhone.get(key);
  else if (phone) seenByPhone.set(key, c);

  let username = String(m.username || phone || '').toLowerCase().trim();
  if (!username) username = c.toLowerCase();
  if (seenByUsername.has(username)) {
    problems.push(`member ${c}: username "${username}" already used by ${seenByUsername.get(username)}`);
    username = `${username}-${c.toLowerCase()}`;
  }
  seenByUsername.set(username, c);

  const hash = isHash(m.password) ? m.password : null;
  if (!hash) problems.push(`member ${c}: no bcrypt hash in the source, row will require a password reset`);

  memberRows.push({
    code: c,
    facility_code: facilityCode || null,
    name: String(m.name || 'عضو').trim(),
    phone: phone || null,
    username,
    password_hash: hash,
    must_reset_password: !hash,
    role: m.role === 'admin' ? 'admin' : 'member',
    plan: m.plan ?? null,
    price: num(m.price),
    status: ['active', 'expired', 'frozen'].includes(m.status) ? m.status : 'active',
    start_date: dateOnly(m.startDate),
    end_date: dateOnly(m.endDate),
    days_left: num(m.daysLeft),
    pt_sessions_left: num(m.ptSessionsLeft),
    trainer_name: m.trainer ?? null,
    qr_token: m.qrToken ?? null,
    inbody: m.inbody ?? null,
    inbody_history: Array.isArray(m.inbodyHistory) ? m.inbodyHistory : [],
    duplicate_flag: Boolean(duplicateOf),
    duplicate_of_code: duplicateOf,
    duplicate_note: duplicateOf ? `same phone as ${duplicateOf} in the same facility` : null
  });
}

// ---- report ----
const dupes = memberRows.filter((r) => r.duplicate_flag);
const line = (label, n) => console.log(`  ${label.padEnd(28)} ${n}`);
console.log(`source: ${file}`);
console.log(`mode:   ${apply ? 'APPLY (writes)' : 'DRY RUN (no writes)'}`);
console.log('\ncollections in the source file');
line('facilities', facilities.length);
line('members', members.length);
line('trainers', trainers.length);
line('classes', classes.length);
line('expenses', expenses.length);
line('products', products.length);
line('orders', orders.length);
line('check-ins', checkins.length);
line('bookings', bookings.length);
line('leads', leads.length);

console.log('\nrows this script would write');
line('facilities', facilityRows.length);
line('members', memberRows.length);
line('members flagged duplicate', dupes.length);
line('members needing a reset', memberRows.filter((r) => r.must_reset_password).length);
if (dupes.length) {
  console.log('\nduplicate member rows (kept as separate rows, flagged):');
  for (const d of dupes) console.log(`  ${d.code} -> same phone as ${d.duplicate_of_code} (${d.facility_code})`);
}
if (problems.length) {
  console.log('\nnotes:');
  for (const p of problems) console.log(`  - ${p}`);
}

if (!apply) {
  console.log('\ndry run: nothing was written. Re-run with --apply to write these rows.');
  process.exit(0);
}

// ---- apply ----
const url = process.env.DATABASE_URL;
if (!url) {
  console.error('\nDATABASE_URL is not set; cannot apply.');
  process.exit(2);
}
const { neon } = await import('@neondatabase/serverless');
const sql = neon(url);

let facWritten = 0;
for (const f of facilityRows) {
  await sql`
    insert into facilities (code, name, city, address, phone, manager_name, plan, status, monthly_fee, lat, lng)
    values (${f.code}, ${f.name}, ${f.city}, ${f.address}, ${f.phone}, ${f.manager_name}, ${f.plan}, ${f.status}, ${f.monthly_fee}, ${f.lat}, ${f.lng})
    on conflict (code) do update set
      name = excluded.name, city = excluded.city, address = excluded.address, phone = excluded.phone,
      manager_name = excluded.manager_name, plan = excluded.plan, status = excluded.status,
      monthly_fee = excluded.monthly_fee, lat = excluded.lat, lng = excluded.lng, updated_at = now()`;
  facWritten += 1;
}

const facId = new Map();
for (const r of await sql`select id, code from facilities`) facId.set(r.code, r.id);
const memId = new Map();
for (const r of await sql`select id, code from members`) memId.set(r.code, r.id);

let memWritten = 0;
for (const m of memberRows) {
  const fid = m.facility_code ? facId.get(m.facility_code) : null;
  if (!fid) {
    console.log(`  skip ${m.code}: no facility row for ${m.facility_code}`);
    continue;
  }
  const dupOf = m.duplicate_of_code ? memId.get(m.duplicate_of_code) ?? null : null;
  await sql`
    insert into members (code, facility_id, name, phone, username, password_hash, must_reset_password, role,
                         plan, price, status, start_date, end_date, days_left, pt_sessions_left, trainer_name,
                         qr_token, inbody, inbody_history, duplicate_flag, duplicate_of, duplicate_note)
    values (${m.code}, ${fid}, ${m.name}, ${m.phone}, ${m.username},
            ${m.password_hash ?? 'x'}, ${m.must_reset_password}, ${m.role}, ${m.plan}, ${m.price}, ${m.status},
            ${m.start_date}, ${m.end_date}, ${m.days_left}, ${m.pt_sessions_left}, ${m.trainer_name},
            ${m.qr_token}, ${JSON.stringify(m.inbody)}, ${JSON.stringify(m.inbody_history)},
            ${m.duplicate_flag}, ${dupOf}, ${m.duplicate_note})
    on conflict (code) do update set
      facility_id = excluded.facility_id, name = excluded.name, phone = excluded.phone,
      username = excluded.username, password_hash = excluded.password_hash,
      must_reset_password = excluded.must_reset_password, plan = excluded.plan, price = excluded.price,
      status = excluded.status, start_date = excluded.start_date, end_date = excluded.end_date,
      days_left = excluded.days_left, pt_sessions_left = excluded.pt_sessions_left,
      trainer_name = excluded.trainer_name, qr_token = excluded.qr_token, inbody = excluded.inbody,
      inbody_history = excluded.inbody_history, duplicate_flag = excluded.duplicate_flag,
      duplicate_of = excluded.duplicate_of, duplicate_note = excluded.duplicate_note, updated_at = now()`;
  memWritten += 1;
}

const [{ count: facCount }] = await sql`select count(*)::int as count from facilities`;
const [{ count: memCount }] = await sql`select count(*)::int as count from members`;
const [{ count: dupCount }] = await sql`select count(*)::int as count from members where duplicate_flag`;
console.log(`\nwritten: ${facWritten} facilities, ${memWritten} members`);
console.log(`database now holds: ${facCount} facilities, ${memCount} members, ${dupCount} flagged duplicate`);
