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

writeFileSync(out, JSON.stringify({ exportedAt: new Date().toISOString(), facilities, trainers }, null, 1));
console.log(`wrote ${out}: ${facilities.length} facilities, ${trainers.length} trainers`);
