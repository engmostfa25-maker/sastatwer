#!/usr/bin/env node
// Read-only export of the Postgres slices back into the legacy JSON shape.
//
//   node scripts/export-postgres.mjs --out /tmp/pg-export.json
//
// This is the first half of any rollback: Postgres writes made after the
// cutover do not exist in the JSON store, so they have to be read out before
// STORE_BACKEND goes back to JSON. It only SELECTs. Merging the file into the
// live blob is a separate, reviewed step, because members, expenses, classes
// and everything else still live there and a blind overwrite would drop them.
import { neon } from '@neondatabase/serverless';
import { writeFileSync } from 'node:fs';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i === -1 ? d : process.argv[i + 1]; };
const out = arg('--out', '/tmp/pg-export.json');
const sql = neon(process.env.DATABASE_URL);

const facilityRows = await sql.query(`
  select f.*, s.username as admin_user, s.phone as admin_phone
  from facilities f
  left join lateral (
    select username, phone from staff_users
    where facility_id = f.id and role = 'facility_admin'
    order by created_at asc limit 1
  ) s on true
  order by f.code`);

const trainerRows = await sql.query(`
  select t.*, f.code as facility_code
  from trainers t left join facilities f on f.id = t.facility_id
  order by t.code`);

const isoDate = (v) => {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const t = String(v);
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
  const d = new Date(t);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};

const facilities = facilityRows.map((r) => ({
  id: r.code,
  name: r.name,
  city: r.city || '',
  address: r.address || '',
  phone: r.phone || '',
  managerName: r.manager_name || '',
  adminUser: r.admin_user || '',
  plan: r.plan || '',
  status: r.status,
  monthlyFee: Number(r.monthly_fee || 0),
  lat: r.lat === null ? null : Number(r.lat),
  lng: r.lng === null ? null : Number(r.lng),
  createdAt: r.created_at
}));

const trainers = trainerRows.map((r) => ({
  id: r.code,
  facilityId: r.facility_code || null,
  name: r.name,
  username: r.username,
  phone: r.phone || '',
  specialty: r.specialty || '',
  status: r.status,
  experienceYears: Number(r.experience_years || 0),
  sessionsCount: Number(r.sessions_count || 0),
  activeClients: Number(r.active_clients || 0),
  rating: Number(r.rating || 0),
  ptEarnedThisMonth: Number(r.pt_earned_this_month || 0),
  hasPassword: Boolean(r.password_hash),
  createdAt: r.created_at
}));


const memberRows = await sql.query(`
  select m.*, f.code as facility_code, t.code as trainer_code,
         m.start_date::text as start_date_txt, m.end_date::text as end_date_txt
  from members m
  left join facilities f on f.id = m.facility_id
  left join trainers t on t.id = m.trainer_id
  order by m.code`);

const members = memberRows.map((r) => ({
  id: r.code,
  username: r.username,
  name: r.name,
  phone: r.phone || '',
  role: 'member',
  plan: r.plan || '',
  price: Number(r.price || 0),
  status: r.status,
  facilityId: r.facility_code || null,
  startDate: isoDate(r.start_date_txt || r.start_date),
  endDate: isoDate(r.end_date_txt || r.end_date),
  daysLeft: r.days_left === null ? undefined : Number(r.days_left),
  ptSessionsLeft: Number(r.pt_sessions_left || 0),
  trainer: r.trainer_name || '',
  trainerId: r.trainer_code || null,
  qrToken: r.qr_token || null,
  inbody: r.inbody || null,
  inbodyHistory: r.inbody_history || [],
  hasPassword: Boolean(r.password_hash),
  imported: Boolean(r.legacy_imported),
  createdAt: r.created_at
}));

writeFileSync(out, JSON.stringify({ exportedAt: new Date().toISOString(), facilities, trainers, members }, null, 1));
console.log(`wrote ${out}: ${facilities.length} facilities, ${trainers.length} trainers, ${members.length} members`);
