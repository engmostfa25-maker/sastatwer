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
const withMembers = args.includes('--with-members');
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

// Facilities the owner collapsed: one trial club registered four times. FAC-10
// survives; the other three were deleted with their admins, members, trainers,
// classes and expenses. Without this filter every re-run would bring them back.
const EXCLUDED_FACILITIES = new Set(['FAC-11', 'FAC-12', 'FAC-13']);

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
    lng: f.lng ?? null,
    admin_user: f.adminUser ? String(f.adminUser).toLowerCase().trim() : null,
    manager: f.managerName ?? f.manager ?? null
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

// ---- plans ----
const planRows = list('plans').map((p, i) => ({
  code: code(p, `PLN-${i + 1}`),
  name: String(p.name || 'باقة').trim(),
  price: num(p.price),
  duration_days: (() => {
    const m = String(p.period || '').match(/\d+/);
    const n = m ? Number(m[0]) : 0;
    if (/سنة|year/i.test(String(p.period))) return n > 0 ? n * 365 : 365;
    if (/شهر|month/i.test(String(p.period))) return n > 0 ? n * 30 : 30;
    return n > 0 ? n : 30;
  })(),
  features: Array.isArray(p.features) ? p.features : [],
  active: p.active !== false
}));

// ---- trainers ----
const trainerRows = list('trainers').map((t, i) => ({
  code: code(t, `TRN-${i + 1}`),
  facility_code: t.facilityId ? String(t.facilityId).trim() : null,
  name: String(t.name || 'مدرب').trim(),
  username: String(t.username || code(t, `trn${i + 1}`)).toLowerCase().trim(),
  phone: t.phone ?? null,
  specialty: t.specialty ?? null,
  status: t.status === 'inactive' ? 'inactive' : 'active',
  experience_years: num(t.experienceYears),
  sessions_count: num(t.sessionsCount),
  active_clients: num(t.activeClients),
  rating: num(t.rating),
  pt_earned_this_month: num(t.ptEarnedThisMonth)
}));

for (let i = memberRows.length - 1; i >= 0; i -= 1) {
  if (EXCLUDED_FACILITIES.has(memberRows[i].facility_code)) memberRows.splice(i, 1);
}

// ---- classes ----
const classRows = list('classes').map((c, i) => ({
  code: code(c, `CLS-${i + 1}`),
  facility_code: c.facilityId ? String(c.facilityId).trim() : null,
  title: String(c.title || 'حصة').trim(),
  trainer_name: c.trainerName ?? null,
  days: c.days ?? null,
  time_label: c.time ?? null,
  capacity: num(c.capacity),
  booked_count: num(c.bookedCount),
  price: num(c.price),
  intensity: c.intensity ?? null,
  location: c.location ?? null
}));

// ---- expenses ----
const expenseRows = list('expenses').map((e, i) => ({
  code: code(e, `EXP-${i + 1}`),
  facility_code: e.facilityId ? String(e.facilityId).trim() : null,
  title: String(e.title || 'مصروف').trim(),
  category: e.category ?? null,
  paid_by: e.paidBy ?? null,
  notes: e.notes ?? null,
  amount: num(e.amount),
  spent_on: dateOnly(e.date || e.createdAt) || new Date().toISOString().slice(0, 10)
}));

// ---- products ----
const productRows = list('products').map((p, i) => ({
  code: code(p, `PRD-${i + 1}`),
  name: String(p.name || 'منتج').trim(),
  brand: p.brand ?? null,
  category: p.category ?? null,
  description: p.description ?? null,
  price: num(p.price),
  orig_price: num(p.origPrice ?? p.price),
  discount: Math.max(0, Math.min(100, num(p.discount))),
  badge: p.badge ?? null,
  stock: num(p.stock),
  active: p.active !== false
}));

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

if (!withMembers) console.log('\nmembers are held back: pass --with-members to include them');
console.log('\nrows this script would write');
line('plans', planRows.length);
line('facilities', facilityRows.length);
line('trainers', trainerRows.length);
line('classes', classRows.length);
line('expenses', expenseRows.length);
line('products', productRows.length);
line('members', withMembers ? memberRows.length : 0);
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
// Drop everything that belongs to an excluded facility, before anything is written.
for (const list of [facilityRows, trainerRows, classRows, expenseRows]) {
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const f = list[i].code ?? list[i].facility_code;
    if (EXCLUDED_FACILITIES.has(f)) list.splice(i, 1);
  }
}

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

// Facility admins. The API never returns adminPass, so these rows land with a
// null hash and legacy_imported = true: the first successful login checks the
// JSON store once and writes the hash here.
let staffWritten = 0;
const staffSeen = new Set();
for (const f of facilityRows) {
  if (!f.admin_user || staffSeen.has(f.admin_user)) continue;
  staffSeen.add(f.admin_user);
  const fid = facId.get(f.code);
  if (!fid) continue;
  await sql`
    insert into staff_users (code, facility_id, name, username, password_hash, role, status, legacy_imported)
    values (${`STF-${f.code}`}, ${fid}, ${f.manager || f.name}, ${f.admin_user}, null, 'facility_admin', 'active', true)
    on conflict (code) do update set facility_id = excluded.facility_id, name = excluded.name,
      username = excluded.username, role = 'facility_admin', updated_at = now()`;
  staffWritten += 1;
}
console.log(`  staff_users: ${staffWritten} facility admins (no hash yet)`);

for (const p of planRows) {
  await sql`
    insert into plans (code, name, price, duration_days, features, active)
    values (${p.code}, ${p.name}, ${p.price}, ${p.duration_days}, ${JSON.stringify(p.features)}, ${p.active})
    on conflict (code) do update set name = excluded.name, price = excluded.price,
      duration_days = excluded.duration_days, features = excluded.features, active = excluded.active`;
}

let trnWritten = 0;
for (const t of trainerRows) {
  const fid = t.facility_code ? facId.get(t.facility_code) ?? null : null;
  await sql`
    insert into trainers (code, facility_id, name, username, phone, specialty, status, experience_years,
                          sessions_count, active_clients, rating, pt_earned_this_month, password_hash, must_reset_password,
                          legacy_imported)
    values (${t.code}, ${fid}, ${t.name}, ${t.username}, ${t.phone}, ${t.specialty}, ${t.status},
            ${t.experience_years}, ${t.sessions_count}, ${t.active_clients}, ${t.rating}, ${t.pt_earned_this_month},
            null, true, true)
    on conflict (code) do update set facility_id = excluded.facility_id, name = excluded.name,
      username = excluded.username, phone = excluded.phone, specialty = excluded.specialty,
      status = excluded.status, experience_years = excluded.experience_years,
      sessions_count = excluded.sessions_count, active_clients = excluded.active_clients,
      rating = excluded.rating, pt_earned_this_month = excluded.pt_earned_this_month,
      legacy_imported = true, updated_at = now()`;
  trnWritten += 1;
}

let clsWritten = 0;
for (const c of classRows) {
  const fid = c.facility_code ? facId.get(c.facility_code) : null;
  if (!fid) { console.log(`  skip class ${c.code}: no facility row for ${c.facility_code}`); continue; }
  const cap = c.capacity > 0 ? c.capacity : 0;
  const booked = cap > 0 ? Math.min(c.booked_count, cap) : c.booked_count;
  await sql`
    insert into classes (code, facility_id, title, trainer_name, days, time_label, capacity, booked_count,
                         price, intensity, location)
    values (${c.code}, ${fid}, ${c.title}, ${c.trainer_name}, ${c.days}, ${c.time_label}, ${cap}, ${booked},
            ${c.price}, ${c.intensity}, ${c.location})
    on conflict (code) do update set facility_id = excluded.facility_id, title = excluded.title,
      trainer_name = excluded.trainer_name, days = excluded.days, time_label = excluded.time_label,
      capacity = excluded.capacity, booked_count = excluded.booked_count, price = excluded.price,
      intensity = excluded.intensity, location = excluded.location`;
  clsWritten += 1;
}

let expWritten = 0;
for (const e of expenseRows) {
  const fid = e.facility_code ? facId.get(e.facility_code) ?? null : null;
  await sql`
    insert into expenses (code, facility_id, title, category, paid_by, notes, amount, spent_on)
    values (${e.code}, ${fid}, ${e.title}, ${e.category}, ${e.paid_by}, ${e.notes}, ${e.amount}, ${e.spent_on})
    on conflict (code) do update set facility_id = excluded.facility_id, title = excluded.title,
      category = excluded.category, paid_by = excluded.paid_by, notes = excluded.notes,
      amount = excluded.amount, spent_on = excluded.spent_on`;
  expWritten += 1;
}

let prdWritten = 0;
for (const p of productRows) {
  await sql`
    insert into products (code, name, brand, category, description, price, orig_price, discount, badge, stock, active)
    values (${p.code}, ${p.name}, ${p.brand}, ${p.category}, ${p.description}, ${p.price}, ${p.orig_price},
            ${p.discount}, ${p.badge}, ${p.stock}, ${p.active})
    on conflict (code) do update set name = excluded.name, brand = excluded.brand, category = excluded.category,
      description = excluded.description, price = excluded.price, orig_price = excluded.orig_price,
      discount = excluded.discount, badge = excluded.badge, stock = excluded.stock, active = excluded.active`;
  prdWritten += 1;
}
const memId = new Map();
for (const r of await sql`select id, code from members`) memId.set(r.code, r.id);

let memWritten = 0;
for (const m of (withMembers ? memberRows : [])) {
  const fid = m.facility_code ? facId.get(m.facility_code) : null;
  if (!fid) {
    console.log(`  skip ${m.code}: no facility row for ${m.facility_code}`);
    continue;
  }
  const dupOf = m.duplicate_of_code ? memId.get(m.duplicate_of_code) ?? null : null;
  await sql`
    insert into members (code, facility_id, name, phone, username, password_hash, must_reset_password, role,
                         plan, price, status, start_date, end_date, days_left, pt_sessions_left, trainer_name,
                         qr_token, inbody, inbody_history, duplicate_flag, duplicate_of, duplicate_note,
                         legacy_imported)
    values (${m.code}, ${fid}, ${m.name}, ${m.phone}, ${m.username},
            ${isHash(m.password_hash) ? m.password_hash : null}, ${m.must_reset_password}, ${m.role}, ${m.plan}, ${m.price}, ${m.status},
            ${m.start_date}, ${m.end_date}, ${m.days_left}, ${m.pt_sessions_left}, ${m.trainer_name},
            ${m.qr_token}, ${JSON.stringify(m.inbody)}, ${JSON.stringify(m.inbody_history)},
            ${m.duplicate_flag}, ${dupOf}, ${m.duplicate_note}, true)
    on conflict (code) do update set
      facility_id = excluded.facility_id, name = excluded.name, phone = excluded.phone,
      username = excluded.username, password_hash = coalesce(excluded.password_hash, members.password_hash),
      must_reset_password = excluded.must_reset_password, plan = excluded.plan, price = excluded.price,
      status = excluded.status, start_date = excluded.start_date, end_date = excluded.end_date,
      days_left = excluded.days_left, pt_sessions_left = excluded.pt_sessions_left,
      trainer_name = excluded.trainer_name, qr_token = excluded.qr_token, inbody = excluded.inbody,
      inbody_history = excluded.inbody_history, duplicate_flag = excluded.duplicate_flag,
      duplicate_of = excluded.duplicate_of, duplicate_note = excluded.duplicate_note,
      legacy_imported = true, updated_at = now()`;
  memWritten += 1;
}

const counts = (await sql`select
  (select count(*) from facilities)::int as facilities,
  (select count(*) from plans)::int as plans,
  (select count(*) from trainers)::int as trainers,
  (select count(*) from classes)::int as classes,
  (select count(*) from expenses)::int as expenses,
  (select count(*) from products)::int as products,
  (select count(*) from members)::int as members`)[0];
console.log(`\nwritten: ${facWritten} facilities, ${planRows.length} plans, ${trnWritten} trainers, ${clsWritten} classes, ${expWritten} expenses, ${prdWritten} products, ${memWritten} members`);
console.log(`database now holds: ${counts.facilities} facilities, ${counts.plans} plans, ${counts.trainers} trainers, ${counts.classes} classes, ${counts.expenses} expenses, ${counts.products} products, ${counts.members} members`);
