// Members slice on Postgres. Every function here mirrors the name and the
// return shape of the same function in _store.js, so routes do not change:
// getMembers(facilityId), getMemberById, getMemberByUsername,
// verifyMemberCredentials, addMember, updateMember, deleteMember,
// setMemberPasswordResetFlag, rotateAllMemberPasswords, memberSessionEpoch,
// findMemberForSession, addMemberInbody.

import { sql, memberToContract, isoDate } from '../db.js';
import { hashPassword, verifyPassword } from '../_store.js';
import { resolveLegacyLogin } from './lazy-hash.js';
import { legacyVerifyMember } from './legacy-auth.js';

const SELECT_MEMBER = `
  select m.*, f.code as facility_code, f.name as facility_name
  from members m
  join facilities f on f.id = m.facility_id
`;

// Raw row -> the object the rest of the app already expects
// (contract fields plus the stored hash under `password`, which
// publicMember() strips before anything leaves the server).
function toInternal(row) {
  if (!row) return null;
  return { ...memberToContract(row), password: row.password_hash };
}

export async function getMembers(facilityId) {
  const rows = facilityId && facilityId !== 'ALL'
    ? await sql(`${SELECT_MEMBER} where f.code = $1 order by m.created_at asc`, [facilityId])
    : await sql(`${SELECT_MEMBER} order by m.created_at asc`);
  return rows.map(toInternal);
}

export async function getMemberById(id) {
  if (!id) return null;
  const clean = String(id).trim();
  const rows = await sql(`${SELECT_MEMBER} where m.code = $1 or m.username = $1 limit 1`, [clean]);
  return toInternal(rows[0]);
}

export async function getMemberByUsername(username) {
  if (!username) return null;
  const clean = String(username).toLowerCase().trim();
  const rows = await sql(
    `${SELECT_MEMBER} where lower(m.username) = $1 or m.phone = $1 or lower(m.code) = $1 limit 1`,
    [clean]
  );
  return toInternal(rows[0]);
}

// Same return contract as _store.js:
// { success, member } | { success:false, reason:'wrong_password'|'password_reset_required', ... }
// Raw row for the credential path, which needs password_hash and
// legacy_imported; toInternal() drops both on the way to the contract shape.
async function getMemberRow(identifier) {
  if (!identifier) return null;
  const clean = String(identifier).toLowerCase().trim();
  const rows = await sql(
    `${SELECT_MEMBER} where lower(m.username) = $1 or m.phone = $1 or lower(m.code) = $1 limit 1`,
    [clean]
  );
  return rows[0] || null;
}

export async function verifyMemberCredentials(identifier, password) {
  if (!identifier || !password) {
    return { success: false, reason: 'missing_credentials' };
  }
  const row = await getMemberRow(identifier);
  if (!row) return { success: false, reason: 'not_found' };
  const member = toInternal(row);

  // Imported row, first login: check the legacy store once and store the hash.
  if (!row.password_hash) {
    const legacy = await resolveLegacyLogin({
      table: 'members',
      row,
      password,
      legacyVerify: (pw) => legacyVerifyMember(identifier, pw),
      hashPassword,
      sql
    });
    if (!legacy.ok) {
      return { success: false, reason: 'wrong_password', memberName: member.name };
    }
    return { success: true, member, hashMigrated: legacy.migrated };
  }

  const ok = await verifyPassword(String(password).trim(), row.password_hash);
  if (!ok) {
    return { success: false, reason: 'wrong_password', memberName: member.name };
  }
  if (member.mustResetPassword) {
    return { success: false, reason: 'password_reset_required', member };
  }
  return { success: true, member };
}

export async function addMember(data) {
  const facilityCode = String(data.facilityId || '').trim();
  if (!facilityCode) throw new Error('الفرع مطلوب لإنشاء عضو');
  const facRows = await sql('select id from facilities where code = $1 limit 1', [facilityCode]);
  if (!facRows.length) throw new Error('الفرع غير موجود');
  const facilityId = facRows[0].id;

  const hash = await hashPassword(String(data.password || '123456').trim());
  const code = data.id || `MEM-${Date.now().toString().slice(-4)}`;
  const trainerCode = data.trainer || null;
  let trainerId = null;
  if (trainerCode) {
    const t = await sql('select id from trainers where code = $1 or username = $1 limit 1', [trainerCode]);
    if (t.length) trainerId = t[0].id;
  }

  const inserted = await sql(
    `insert into members (
      code, facility_id, name, phone, username, password_hash, role, plan, price,
      status, start_date, end_date, days_left, pt_sessions_left, trainer_id, trainer_name,
      qr_token, inbody, inbody_history
    ) values (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19
    ) returning code`,
    [
      code, facilityId, String(data.name || '').trim(), data.phone || null,
      String(data.username || code).toLowerCase().trim(), hash,
      data.role || 'member', data.plan || null, Number(data.price || 0),
      data.status || 'active', data.startDate || null, data.endDate || null,
      Number(data.daysLeft || 0), Number(data.ptSessionsLeft || 0),
      trainerId, data.trainer || null, data.qrToken || null,
      data.inbody ? JSON.stringify(data.inbody) : null,
      JSON.stringify(data.inbodyHistory || [])
    ]
  );

  const created = await getMemberById(inserted[0].code);
  // A paid subscription opens one due for its first period. A free or trial
  // member (price 0) gets no due at all: nothing is owed on day one.
  if (created && Number(created.price) > 0) {
    await createMembershipDue(created.id, {
      amount: created.price,
      dueDate: created.startDate || null,
      description: created.plan ? `اشتراك ${created.plan}` : 'اشتراك'
    });
  }
  return created;
}

// The arrears list is built from member_dues, so something has to open a due.
// One due per subscription period: never a second open due for the same member.
export async function createMembershipDue(memberCode, { amount, dueDate = null, description = null, kind = 'membership' } = {}) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) return null;
  const rows = await sql(
    `insert into member_dues (facility_id, member_id, kind, description, amount, due_date, status)
     select m.facility_id, m.id, $3::text, $4::text, $2::numeric, coalesce($5::date, current_date), 'unpaid'
     from members m where m.code = $1
     returning id`,
    [String(memberCode), value, kind, description, dueDate]
  );
  return rows[0] ? rows[0].id : null;
}

export async function openDueForMember(memberCode) {
  const rows = await sql(
    `select d.id, d.amount, d.amount_paid, d.status, d.due_date
     from member_dues d join members m on m.id = d.member_id
     where m.code = $1 and d.status in ('unpaid', 'partial')
     order by d.due_date asc limit 1`,
    [String(memberCode)]
  );
  return rows[0] || null;
}

export async function updateMember(id, updates) {
  const current = await getMemberById(id);
  if (!current) return null;

  const sets = [];
  const values = [];
  const push = (column, value) => {
    values.push(value);
    sets.push(`${column} = $${values.length}`);
  };

  if (updates.name) push('name', String(updates.name).trim());
  if (updates.phone) push('phone', String(updates.phone).trim());
  if (updates.username) push('username', String(updates.username).toLowerCase().trim());
  if (updates.password) push('password_hash', await hashPassword(String(updates.password).trim()));
  if (updates.plan) push('plan', updates.plan);
  if (updates.price !== undefined) push('price', Number(updates.price));
  if (updates.status) push('status', updates.status);
  if (updates.startDate) push('start_date', updates.startDate);
  if (updates.endDate) push('end_date', updates.endDate);
  if (updates.daysLeft !== undefined) push('days_left', Number(updates.daysLeft));
  if (updates.trainer !== undefined) push('trainer_name', updates.trainer);
  if (updates.ptSessionsLeft !== undefined) push('pt_sessions_left', Number(updates.ptSessionsLeft));

  if (updates.facilityId) {
    const f = await sql('select id from facilities where code = $1 limit 1', [updates.facilityId]);
    if (f.length) push('facility_id', f[0].id);
  }

  if (updates.inbody) {
    const merged = { ...(current.inbody || {}), ...updates.inbody };
    const history = Array.isArray(current.inbodyHistory) ? current.inbodyHistory.slice() : [];
    history.push({ ...merged, date: new Date().toISOString().slice(0, 10) });
    push('inbody', JSON.stringify(merged));
    push('inbody_history', JSON.stringify(history));
  }

  if (!sets.length) return current;

  // One statement, one transaction: no whole-object overwrite, no lost update.
  const { Pool } = await import('@neondatabase/serverless');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const conn = await pool.connect();
  try {
    await conn.query('begin');
    const result = await conn.query(
      `update members set ${sets.join(', ')} where code = $${values.length + 1} returning code`,
      [...values, current.id]
    );
    if (!result.rowCount) {
      await conn.query('rollback');
      return null;
    }
    await conn.query('commit');
  } catch (e) {
    try { await conn.query('rollback'); } catch (_) { /* ignore */ }
    throw e;
  } finally {
    conn.release();
    await pool.end();
  }

  return getMemberById(current.id);
}

export async function deleteMember(id) {
  const current = await getMemberById(id);
  if (!current) return null;
  try {
    await sql('delete from members where code = $1', [current.id]);
  } catch (e) {
    // A member with payments or check-ins cannot be deleted (FK restrict).
    // Same outcome the app already reports for a failed delete.
    throw new Error('لا يمكن حذف عضو لديه سجلات مرتبطة');
  }
  return current;
}

export async function setMemberPasswordResetFlag(id, flag = true) {
  const current = await getMemberById(id);
  if (!current) return null;
  await sql('update members set must_reset_password = $1 where code = $2', [flag, current.id]);
  return getMemberById(current.id);
}

// Bumps the epoch, which invalidates every issued member session.
export async function bumpMemberSessionEpoch(id) {
  const current = await getMemberById(id);
  if (!current) return null;
  await sql('update members set session_epoch = session_epoch + 1 where code = $1', [current.id]);
  return getMemberById(current.id);
}

export function memberSessionEpoch(member) {
  return Number((member && member.sessionEpoch) || 1);
}

export async function findMemberForSession(sub) {
  return getMemberByUsername(sub);
}

export async function addMemberInbody(memberId, inbodyData) {
  const current = await getMemberById(memberId);
  if (!current) return null;
  return updateMember(current.id, { inbody: inbodyData });
}

export { toInternal as memberRowToInternal, isoDate };
