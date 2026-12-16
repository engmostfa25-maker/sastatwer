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

  // A trainer belongs to a facility. Without one they are invisible to every
  // facility-scoped list and their login has no scope at all, so refuse.
  const facilityCode = String(data.facilityId || '').trim();
  if (!facilityCode) throw new Error('الفرع مطلوب لإضافة مدرب');
  const facRows = await sql('select id from facilities where code = $1', [facilityCode]);
  if (!facRows.length) throw new Error('الفرع غير موجود');
  const facilityId = facRows[0].id;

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

// ---------------------------------------------------------------------------
// The coach's own console
// ---------------------------------------------------------------------------
// A coach is one person with his own clients. Everything below answers for that
// person only: the members assigned to him, his classes, his clients' check-ins,
// his notes. Nothing here reads the gym's other members or its money.

const day = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : (v ? String(v).slice(0, 10) : null));

// A coach's session carries his code (TRN-1), not the row id. Every query below
// needs the id, so it is resolved once here instead of in eleven places.
async function trainerUuid(idOrCode) {
  const key = String(idOrCode || '').trim();
  if (!key) return null;
  const rows = await sql('select id from trainers where id::text = $1 or code = $1 limit 1', [key]);
  return rows.length ? rows[0].id : null;
}

export async function coachProfile(trainerId) {
  const tid = await trainerUuid(trainerId);
  if (!tid) return null;
  const rows = await sql(
    `select t.id, t.code, t.name, t.username, t.phone, t.specialty, t.experience_years, t.rating,
            t.status, f.code as facility_code, f.name as facility_name, f.type as facility_type,
            f.timezone as facility_timezone
       from trainers t left join facilities f on f.id = t.facility_id
      where t.id = $1`,
    [tid]
  );
  if (!rows.length) return null;
  const t = rows[0];
  const counts = (await sql(
    `select (select count(*) from members m where m.trainer_id = $1) as clients,
            (select count(*) from members m where m.trainer_id = $1 and m.status = 'active') as active_clients,
            (select count(*) from classes c where c.trainer_id = $1) as classes,
            (select count(*) from coach_notes n where n.trainer_id = $1) as notes`,
    [tid]
  ))[0] || {};
  return {
    id: t.id, code: t.code, name: t.name, username: t.username, phone: t.phone || '',
    specialty: t.specialty || '', experienceYears: t.experience_years === null ? null : Number(t.experience_years),
    rating: t.rating === null ? null : Number(t.rating), status: t.status,
    facilityCode: t.facility_code, facilityName: t.facility_name || '', facilityType: t.facility_type || 'gym',
    clients: Number(counts.clients || 0), activeClients: Number(counts.active_clients || 0),
    classes: Number(counts.classes || 0), notes: Number(counts.notes || 0)
  };
}

// The clients the gym assigned to this coach. A member with no coach is nobody's
// client, so he is not on this list.
export async function coachClients(trainerId) {
  const tid = await trainerUuid(trainerId);
  if (!tid) return [];
  const rows = await sql(
    `select m.code, m.name, m.phone, m.plan, m.price, m.status, m.start_date, m.end_date, m.days_left,
            m.pt_sessions_left, m.trainer_name,
            p.sessions_total, p.sessions_used, p.package_price, p.purchased_at, p.expires_at,
            (select count(*) from coach_notes n where n.member_id = m.id) as notes_count,
            (select max(w.measured_on) from member_weights w where w.member_id = m.id) as last_weight_on
       from members m
       left join lateral (
         select ps.sessions_total, ps.sessions_used, ps.package_price, ps.purchased_at, ps.expires_at
           from pt_sessions ps
          where ps.member_id = m.id and ps.trainer_id = $1
          order by ps.purchased_at desc limit 1
       ) p on true
      where m.trainer_id = $1
      order by case when m.status = 'active' then 0 else 1 end, m.name`,
    [tid]
  );
  return rows.map((m) => ({
    code: m.code, name: m.name, phone: m.phone || '', plan: m.plan || '',
    price: Number(m.price || 0), status: m.status || '',
    startDate: day(m.start_date), endDate: day(m.end_date), daysLeft: Number(m.days_left || 0),
    ptSessionsLeft: Number(m.pt_sessions_left || 0),
    package: m.sessions_total === null || m.sessions_total === undefined ? null : {
      total: Number(m.sessions_total), used: Number(m.sessions_used || 0),
      remaining: Math.max(0, Number(m.sessions_total) - Number(m.sessions_used || 0)),
      price: Number(m.package_price || 0), purchasedAt: day(m.purchased_at), expiresAt: day(m.expires_at)
    },
    notes: Number(m.notes_count || 0), lastWeightOn: day(m.last_weight_on)
  }));
}

// His classes, by the days he actually teaches them.
export async function coachSchedule(trainerId) {
  const tid = await trainerUuid(trainerId);
  if (!tid) return [];
  const rows = await sql(
    `select code, title, days, time_label, capacity, booked_count, price, intensity, location
       from classes where trainer_id = $1 order by title`,
    [tid]
  );
  return rows.map((c) => ({
    code: c.code, title: c.title, days: c.days || '', time: c.time_label || '',
    capacity: Number(c.capacity || 0), booked: Number(c.booked_count || 0),
    price: Number(c.price || 0), intensity: c.intensity || '', location: c.location || ''
  }));
}

// Who of his clients walked in today, from the gate's own log.
export async function coachToday(trainerId) {
  const tid = await trainerUuid(trainerId);
  if (!tid) return { timezone: 'Africa/Cairo', checkins: [] };
  const tz = ((await sql('select f.timezone from trainers t join facilities f on f.id = t.facility_id where t.id = $1', [tid]))[0] || {}).timezone || 'Africa/Cairo';
  const rows = await sql(
    `select c.member_name, c.status, c.gate, c.occurred_at, m.code as member_code
       from checkins c join members m on m.id = c.member_id
      where m.trainer_id = $1 and c.occurred_at >= local_start('day', $2)
      order by c.occurred_at desc`,
    [tid, tz]
  );
  return {
    timezone: tz,
    checkins: rows.map((c) => ({ memberCode: c.member_code, name: c.member_name || '', status: c.status || '', gate: c.gate || '', at: c.occurred_at }))
  };
}

// A session that happened comes off the client's package. A wrong tap goes back
// on: the coach can undo his own last action, and the count never goes below
// zero or above what was paid for.
export async function usePtSession(trainerId, memberCode, delta = 1) {
  const tid = await trainerUuid(trainerId);
  if (!tid) return { ok: false, code: 'NO_PT_PACKAGE', message: 'مفيش باقة تدريب خاص مسجلة للاعب ده، فمفيش جلسة تتخصم.' };
  const step = Number(delta) < 0 ? -1 : 1;
  const rows = await sql(
    `update pt_sessions ps
        set sessions_used = greatest(0, least(ps.sessions_total, coalesce(ps.sessions_used, 0) + $3))
       from members m
      where ps.member_id = m.id and ps.trainer_id = $1
        and m.trainer_id = $1 and (m.code = $2 or m.username = $2)
        and ps.id = (select ps2.id from pt_sessions ps2 where ps2.member_id = m.id and ps2.trainer_id = $1
                      order by ps2.purchased_at desc limit 1)
      returning ps.sessions_total, ps.sessions_used, m.code as member_code`,
    [tid, String(memberCode || ''), step]
  );
  if (!rows.length) {
    return { ok: false, code: 'NO_PT_PACKAGE', message: 'مفيش باقة تدريب خاص مسجلة للاعب ده، فمفيش جلسة تتخصم.' };
  }
  const r = rows[0];
  return {
    ok: true, memberCode: r.member_code,
    total: Number(r.sessions_total), used: Number(r.sessions_used),
    remaining: Math.max(0, Number(r.sessions_total) - Number(r.sessions_used))
  };
}

// One client, in full: his plan, his weights, his measurements, the coach's notes.
export async function coachClientDetail(trainerId, memberCode) {
  const tid = await trainerUuid(trainerId);
  if (!tid) return null;
  const members = await sql(
    `select id, code, name, phone, plan, price, status, start_date, end_date, days_left, pt_sessions_left
       from members where trainer_id = $1 and (code = $2 or username = $2)`,
    [tid, String(memberCode || '')]
  );
  if (!members.length) return null;
  const m = members[0];
  const weights = await sql(
    `select measured_on, weight_kg, height_cm, note from member_weights where member_id = $1 order by measured_on desc limit 24`,
    [m.id]
  );
  const inbody = await sql(
    `select measured_on, weight_kg, height_cm, body_fat_percent, muscle_mass_kg, visceral_fat, bmr
       from inbody_measurements where member_id = $1 order by measured_on desc limit 12`,
    [m.id]
  );
  const notes = await sql(
    `select kind, body, created_at from coach_notes where member_id = $1 order by created_at desc limit 40`,
    [m.id]
  );
  return {
    code: m.code, name: m.name, phone: m.phone || '', plan: m.plan || '', price: Number(m.price || 0),
    status: m.status || '', startDate: day(m.start_date), endDate: day(m.end_date),
    daysLeft: Number(m.days_left || 0), ptSessionsLeft: Number(m.pt_sessions_left || 0),
    weights: weights.map((w) => ({ on: day(w.measured_on), weight: Number(w.weight_kg || 0), height: Number(w.height_cm || 0), note: w.note || '' })),
    inbody: inbody.map((i) => ({
      on: day(i.measured_on), weight: Number(i.weight_kg || 0), height: Number(i.height_cm || 0),
      fat: i.body_fat_percent === null ? null : Number(i.body_fat_percent),
      muscle: i.muscle_mass_kg === null ? null : Number(i.muscle_mass_kg),
      visceral: i.visceral_fat === null ? null : Number(i.visceral_fat),
      bmr: i.bmr === null ? null : Number(i.bmr)
    })),
    notes: notes.map((n) => ({ kind: n.kind, body: n.body, at: n.created_at }))
  };
}

export async function listCoachNotes(trainerId, memberCode = null) {
  const tid = await trainerUuid(trainerId);
  if (!tid) return [];
  const rows = await sql(
    `select n.kind, n.body, n.created_at, m.code as member_code, m.name as member_name
       from coach_notes n join members m on m.id = n.member_id
      where n.trainer_id = $1 and ($2::text is null or m.code = $2 or m.username = $2)
      order by n.created_at desc limit 60`,
    [tid, memberCode ? String(memberCode) : null]
  );
  return rows.map((n) => ({ kind: n.kind, body: n.body, at: n.created_at, memberCode: n.member_code, memberName: n.member_name || '' }));
}

export async function addCoachNote({ trainerId, memberCode, kind = 'note', body }) {
  const text = String(body || '').trim().slice(0, 4000);
  if (!text) throw new Error('النص مطلوب');
  const tid = await trainerUuid(trainerId);
  if (!tid) throw new Error('حساب المدرب مش موجود');
  const allowed = ['plan', 'note', 'progress'];
  const cleanKind = allowed.includes(kind) ? kind : 'note';
  const rows = await sql(
    `insert into coach_notes (facility_id, trainer_id, member_id, kind, body)
     select m.facility_id, $1, m.id, $3, $4
       from members m where m.trainer_id = $1 and (m.code = $2 or m.username = $2)
     returning kind, body, created_at`,
    [tid, String(memberCode || ''), cleanKind, text]
  );
  if (!rows.length) throw new Error('اللاعب ده مش من عملاءك');
  return { kind: rows[0].kind, body: rows[0].body, at: rows[0].created_at };
}
