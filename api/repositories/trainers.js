// Trainers slice on Postgres. Same function names and return shapes as
// _store.js: getTrainers, getTrainerById, addTrainer, updateTrainer,
// deleteTrainer, verifyTrainerCredentials.
//
// A trainer imported from the API has no password hash (the API never returns
// one), so verifyTrainerCredentials falls back to the legacy JSON store once and
// writes the hash on the first successful login. See lazy-hash.js.

import { sql, isoDate } from '../db.js';
import { hashPassword, verifyPassword } from '../_store.js';
import { resolveLegacyLogin } from './lazy-hash.js';
import { legacyVerifyTrainer } from './legacy-auth.js';

const SELECT_TRAINER = `
  select t.*, f.code as facility_code, f.name as facility_name
  from trainers t
  left join facilities f on f.id = t.facility_id
`;

export function trainerToContract(row) {
  if (!row) return null;
  return {
    id: row.code,
    name: row.name,
    specialty: row.specialty || '',
    phone: row.phone || '',
    username: row.username,
    facilityId: row.facility_code || null,
    facilityName: row.facility_name || '',
    experienceYears: Number(row.experience_years || 0),
    sessionsCount: Number(row.sessions_count || 0),
    activeClients: Number(row.active_clients || 0),
    rating: Number(row.rating || 0),
    ptEarnedThisMonth: Number(row.pt_earned_this_month || 0),
    status: row.status,
    createdAt: isoDate(row.created_at)
  };
}

// Internal shape carries the hash under `password`, exactly like the JSON store;
// publicTrainer() strips it before anything leaves the server.
function toInternal(row) {
  if (!row) return null;
  return { ...trainerToContract(row), password: row.password_hash || '' };
}

export async function getTrainers(facilityId) {
  const rows = facilityId && facilityId !== 'ALL'
    ? await sql(`${SELECT_TRAINER} where f.code = $1 order by t.created_at asc`, [facilityId])
    : await sql(`${SELECT_TRAINER} order by t.created_at asc`);
  return rows.map(toInternal);
}

export async function getTrainerById(id) {
  if (!id) return null;
  const clean = String(id).trim();
  const rows = await sql(
    `${SELECT_TRAINER} where upper(t.code) = upper($1) or lower(t.username) = lower($1) or t.phone = $1 limit 1`,
    [clean]
  );
  return toInternal(rows[0]);
}

function nextTrainerCode(rows) {
  const max = rows
    .map((r) => (r.code || '').match(/^TRN-(\d+)$/))
    .filter(Boolean)
    .map((m) => parseInt(m[1], 10))
    .reduce((a, b) => Math.max(a, b), 0);
  return `TRN-${max + 1}`;
}

export async function addTrainer(data = {}) {
  const existing = await sql('select code from trainers');
  const code = data.id || nextTrainerCode(existing);
  const cleanPhone = String(data.phone || '').trim();
  const username = String(data.username || cleanPhone || `coach_${Date.now().toString().slice(-4)}`)
    .toLowerCase().trim();
  const password = String(data.password || '123456').trim();
  const hash = await hashPassword(password);

  const facilityCode = data.facilityId || 'FAC-01';
  const facRows = await sql('select id from facilities where code = $1', [facilityCode]);
  const facilityId = facRows[0] ? facRows[0].id : null;

  await sql(
    `insert into trainers (code, facility_id, name, username, phone, specialty, status,
                           experience_years, sessions_count, active_clients, rating,
                           pt_earned_this_month, password_hash, must_reset_password)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,false)`,
    [
      code, facilityId, data.name || 'مدرب جديد', username, cleanPhone || null,
      data.specialty || 'لياقة وبناء أجسام', data.status === 'inactive' ? 'inactive' : 'active',
      Number(data.experienceYears || data.experience || 5), Number(data.sessionsCount || 0),
      Number(data.activeClients || 0), Number(data.rating || 5),
      Number(data.ptEarnedThisMonth || 0), hash
    ]
  );
  return getTrainerById(code);
}

export async function updateTrainer(id, updates = {}) {
  const trainer = await getTrainerById(id);
  if (!trainer) return null;
  const sets = [];
  const params = [];
  const push = (col, value) => { params.push(value); sets.push(`${col} = $${params.length}`); };
  if (updates.name !== undefined) push('name', updates.name);
  if (updates.specialty !== undefined) push('specialty', updates.specialty);
  if (updates.phone !== undefined) push('phone', updates.phone);
  if (updates.status !== undefined) push('status', updates.status);
  if (updates.experienceYears !== undefined) push('experience_years', Number(updates.experienceYears));
  if (updates.activeClients !== undefined) push('active_clients', Number(updates.activeClients));
  if (updates.rating !== undefined) push('rating', Number(updates.rating));
  if (updates.ptEarnedThisMonth !== undefined) push('pt_earned_this_month', Number(updates.ptEarnedThisMonth));
  if (updates.password !== undefined) {
    push('password_hash', await hashPassword(String(updates.password).trim()));
    push('must_reset_password', false);
  }
  if (!sets.length) return trainer;
  params.push(trainer.id);
  await sql(`update trainers set ${sets.join(', ')}, updated_at = now() where code = $${params.length}`, params);
  return getTrainerById(id);
}

export async function deleteTrainer(id) {
  const rows = await sql('delete from trainers where code = $1 returning code', [String(id).trim()]);
  return rows.length > 0;
}

// Same result shape as members: { success, trainer } | { success:false, reason }
export async function verifyTrainerCredentials(identifier, password) {
  const cleanId = String(identifier || '').toLowerCase().trim();
  const cleanPass = String(password || '').trim();
  if (!cleanId || !cleanPass) return { success: false, reason: 'not_found' };

  const rows = await sql(
    `${SELECT_TRAINER}
     where lower(t.username) = $1 or t.phone = $1 or lower(t.code) = $1 or lower(t.name) = $1
     limit 1`,
    [cleanId]
  );
  const row = rows[0];
  if (!row) return { success: false, reason: 'not_found' };
  // Imported row, first login: check the legacy store once and store the hash.
  if (!row.password_hash) {
    const legacy = await resolveLegacyLogin({
      table: 'trainers',
      row,
      password: cleanPass,
      legacyVerify: (pw) => legacyVerifyTrainer(cleanId, pw),
      hashPassword,
      sql
    });
    if (!legacy.ok) return { success: false, reason: 'wrong_password' };
    return { success: true, trainer: trainerToContract(row), hashMigrated: legacy.migrated };
  }

  const check = await verifyPassword(cleanPass, row.password_hash);
  if (!check.ok) return { success: false, reason: 'wrong_password' };
  if (check.upgraded) {
    await sql('update trainers set password_hash = $1, updated_at = now() where code = $2',
      [await hashPassword(cleanPass), row.code]);
  }
  return { success: true, trainer: trainerToContract(row) };
}
