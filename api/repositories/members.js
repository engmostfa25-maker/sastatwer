// Members slice on Postgres. Every function here mirrors the name and the
// return shape of the same function in _store.js, so routes do not change:
// getMembers(facilityId), getMemberById, getMemberByUsername,
// verifyMemberCredentials, addMember, updateMember, deleteMember,
// setMemberPasswordResetFlag, rotateAllMemberPasswords, memberSessionEpoch,
// findMemberForSession, addMemberInbody.

import { randomBytes, randomInt } from 'node:crypto';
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

  // verifyPassword answers { ok, upgraded }: testing the object itself made
  // every password match, so any string opened any member account.
  const check = await verifyPassword(String(password).trim(), row.password_hash);
  if (!check.ok) {
    return { success: false, reason: 'wrong_password', memberName: member.name };
  }
  if (member.mustResetPassword) {
    return { success: false, reason: 'password_reset_required', member };
  }
  return { success: true, member };
}

// A password a person can read off a card and type: no look-alike characters,
// eight of them. It is shown once, and only its hash is stored.
function memberPassword() {
  const alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 8; i++) out += alphabet[randomInt(alphabet.length)];
  return out;
}

// The card's gate token. It has to exist in the row, or the scanner has nothing
// to match: a token printed on a card but never stored opens no door.
function gateToken(code) {
  return `FP-${code}-${randomBytes(3).toString('hex').toUpperCase()}`;
}

export async function addMember(data) {
  const facilityCode = String(data.facilityId || '').trim();
  if (!facilityCode) throw new Error('الفرع مطلوب لإنشاء عضو');
  const facRows = await sql('select id from facilities where code = $1 limit 1', [facilityCode]);
  if (!facRows.length) throw new Error('الفرع غير موجود');
  const facilityId = facRows[0].id;

  // The password the owner will read off the card. The hash goes to the row and
  // the plaintext is handed back once, so the card never shows the hash itself.
  const plainPassword = String(data.password || '').trim() || memberPassword();
  const hash = await hashPassword(plainPassword);
  // A sequence, not the clock: two members registered in the same second used to
  // be able to land on the same code.
  // lpad() truncates when the number is longer than the pad, so five-digit
  // sequence values all became "1000": the next registration would collide.
  const code = data.id || (await sql("select 'MEM-' || nextval('member_code_seq')::text as code"))[0].code;
  const qrToken = String(data.qrToken || '').trim() || gateToken(code);
  // A new member always gets an end date. Without one the subscription never
  // expires, so renewal reminders and the expiry check never fire: the duration
  // comes from the plan the desk picked, or from the form, on the gym's own day.
  let durationDays = Number(data.durationDays || data.days || 0);
  if (!Number.isFinite(durationDays) || durationDays <= 0) {
    const planRow = (await sql(
      'select duration_days from plans where facility_id = $1 and lower(name) = lower($2) limit 1',
      [facilityId, String(data.plan || '')]
    ))[0];
    durationDays = Number((planRow && planRow.duration_days) || 0);
  }
  if (!Number.isFinite(durationDays) || durationDays <= 0) {
    // The longer word wins: «نصف سنوي» contains «سنوي», so it is checked first.
    const p = String(data.plan || '');
    durationDays = /نصف/.test(p) ? 180 : /ربع|3 شهور/.test(p) ? 90 : /سنوي|سنوية/.test(p) ? 365 : 30;
  }
  const todayRow = (await sql("select to_char(local_today(), 'YYYY-MM-DD') as d"))[0];
  const startDate = data.startDate || (todayRow ? todayRow.d : null);
  const endDate = data.endDate || (await sql("select to_char(local_today() + ($1::int), 'YYYY-MM-DD') as d", [durationDays]))[0].d;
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
      data.status || 'active', startDate, endDate,
      Number(data.daysLeft || durationDays), Number(data.ptSessionsLeft || 0),
      trainerId, data.trainer || null, qrToken,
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
  // The plaintext password travels back to the caller once and is never stored.
  // Everything else about the member is the row itself.
  if (created) created.issuedPassword = plainPassword;
  return created;
}

// The arrears list is built from member_dues, so something has to open a due.
// One due per subscription period: never a second open due for the same member.
export async function createMembershipDue(memberCode, { amount, dueDate = null, description = null, kind = 'membership' } = {}) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) return null;
  const rows = await sql(
    `insert into member_dues (facility_id, member_id, kind, description, amount, due_date, status)
     select m.facility_id, m.id, $3::text, $4::text, $2::numeric, coalesce($5::date, local_today()), 'unpaid'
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

// A door scan looks a member up by QR token. This is a single indexed row, not
// a scan of the whole member table: loading every member to find one token made
// a scan take ~600ms at 190k members and 12-15s with fifty people scanning at
// the same moment.
export async function getMemberByQrToken(token) {
  const clean = String(token || '').trim();
  if (!clean) return null;
  const rows = await sql(`${SELECT_MEMBER} where m.qr_token = $1 limit 1`, [clean]);
  return toInternal(rows[0]);
}

// One round trip for a door scan: the identifier may be the member code, the
// username, the phone, or the QR token on the card. Four lookups in a row cost
// four round trips per scan; this is one.
export async function getMemberForScan(identifier) {
  const clean = String(identifier || '').trim();
  if (!clean) return null;
  const rows = await sql(
    `${SELECT_MEMBER} where m.code = $1 or m.username = $1 or m.phone = $1 or m.qr_token = $1 limit 1`,
    [clean]
  );
  return toInternal(rows[0]);
}

// ---- Subscription plans ----
// The plans table is the only source of prices. The API used to answer with
// three cards typed into the code, so the screen showed the same prices to
// every facility and printed fields nobody had saved.
const mapPlan = (r) => ({
  id: r.code,
  code: r.code,
  name: r.name,
  price: Number(r.price || 0),
  durationDays: Number(r.duration_days || 0),
  duration: r.duration_days ? `${Number(r.duration_days)} يوم` : '',
  features: Array.isArray(r.features) ? r.features : [],
  active: r.active !== false
});

// Plans belong to one gym: a gym sets its own prices, and a plan added in one
// gym never appears in another gym's list. A member reading the public plan
// list without a facility still sees the live gym's plans.
export async function listPlans(facilityCode = null) {
  const rows = await sql(
    `select p.* from plans p
       left join facilities f on f.id = p.facility_id
      where p.active = true
        and ($1::text is null or f.code = $1)
      order by p.created_at asc`,
    [facilityCode && facilityCode !== 'ALL' ? facilityCode : null]
  );
  return rows.map(mapPlan);
}

export async function addPlan(data = {}) {
  const facilityCode = String(data.facilityCode || '').trim();
  if (!facilityCode || facilityCode === 'ALL') throw new Error('الفرع مطلوب لحفظ الباقة');
  const fac = await sql('select id from facilities where code = $1', [facilityCode]);
  if (!fac.length) throw new Error('الفرع غير موجود');
  const name = String(data.name || '').trim();
  if (!name) throw new Error('اسم الباقة مطلوب');
  const price = Number(data.price);
  if (!Number.isFinite(price) || price < 0) throw new Error('سعر الباقة لا يمكن أن يكون بالسالب');
  const days = Math.floor(Number(data.durationDays || data.duration_days || 0));
  if (!Number.isFinite(days) || days <= 0) throw new Error('مدة الباقة بالأيام مطلوبة');
  const rows = await sql(
    `insert into plans (code, facility_id, name, price, duration_days, features, active)
     values ($1, $6, $2, $3, $4, $5, true)
     returning *`,
    [data.code ? String(data.code) : `PLN-${Date.now().toString().slice(-6)}`, name, price, days,
     JSON.stringify(Array.isArray(data.features) ? data.features : []), fac[0].id]
  );
  return mapPlan(rows[0]);
}

export async function updatePlan(planCode, data = {}) {
  const rows = await sql(
    `update plans set
       name = coalesce($2, name),
       price = coalesce($3, price),
       duration_days = coalesce($4, duration_days),
       features = coalesce($5, features),
       active = coalesce($6, active)
     where code = $1
     returning *`,
    [planCode,
     data.name ? String(data.name) : null,
     data.price === undefined ? null : Number(data.price),
     data.durationDays === undefined && data.duration_days === undefined ? null : Math.floor(Number(data.durationDays || data.duration_days)),
     Array.isArray(data.features) ? JSON.stringify(data.features) : null,
     data.active === undefined ? null : data.active === true]
  );
  if (!rows.length) throw new Error('الباقة غير موجودة');
  return mapPlan(rows[0]);
}

// ---------------------------------------------------------------------------
// InBody measurements
// ---------------------------------------------------------------------------
// The screen posted to a route that did not exist, so nothing was ever saved.
// A reading belongs to a member of this facility, not to a typed name: a
// mistyped name would make the history useless.
function bmiOf(weightKg, heightCm) {
  const w = Number(weightKg), h = Number(heightCm);
  if (!w || !h) return null;
  const m = h / 100;
  return Math.round((w / (m * m)) * 10) / 10;
}

function bmiLabel(bmi) {
  if (bmi === null) return null;
  if (bmi < 18.5) return 'أقل من الطبيعي';
  if (bmi < 25) return 'طبيعي';
  if (bmi < 30) return 'زيادة في الوزن';
  return 'سمنة';
}

export async function listInbodyMeasurements(facilityCode) {
  const rows = await sql(
    `select i.*, m.code as member_code, m.name as member_name, f.code as facility_code
       from inbody_measurements i
       join members m on m.id = i.member_id
       join facilities f on f.id = i.facility_id
      where f.code = $1
      order by i.measured_on desc, i.created_at desc
      limit 500`,
    [String(facilityCode || '')]
  );
  return rows.map((r) => {
    const bmi = bmiOf(r.weight_kg, r.height_cm);
    return {
      id: r.id,
      memberCode: r.member_code,
      memberName: r.member_name,
      date: isoDate(r.measured_on),
      weight: r.weight_kg === null ? null : Number(r.weight_kg),
      height: r.height_cm === null ? null : Number(r.height_cm),
      bodyFatPercent: r.body_fat_percent === null ? null : Number(r.body_fat_percent),
      muscleMass: r.muscle_mass_kg === null ? null : Number(r.muscle_mass_kg),
      tbw: r.tbw_percent === null ? null : Number(r.tbw_percent),
      visceralFat: r.visceral_fat === null ? null : Number(r.visceral_fat),
      bmr: r.bmr === null ? null : Number(r.bmr),
      coach: r.coach_name || '',
      bmi,
      status: bmiLabel(bmi)
    };
  });
}

export async function addInbodyMeasurement({ facilityCode, memberCode, weight, height, bodyFatPercent,
  muscleMass, tbw, visceralFat, bmr, coach, measuredOn }) {
  const fac = await sql('select id from facilities where code = $1', [String(facilityCode || '')]);
  if (!fac.length) throw new Error('الفرع غير موجود');
  const mem = await sql('select id from members where code = $1 and facility_id = $2',
    [String(memberCode || ''), fac[0].id]);
  if (!mem.length) throw new Error('العضو مش موجود في الصالتك');
  if (weight === undefined || weight === null || Number(weight) <= 0) throw new Error('الوزن مطلوب');
  const rows = await sql(
    `insert into inbody_measurements
       (facility_id, member_id, measured_on, weight_kg, height_cm, body_fat_percent, muscle_mass_kg,
        tbw_percent, visceral_fat, bmr, coach_name)
     values ($1,$2,coalesce($3::date, local_today()),$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
    [fac[0].id, mem[0].id, measuredOn || null, Number(weight),
     height === undefined || height === null || height === '' ? null : Number(height),
     bodyFatPercent === undefined || bodyFatPercent === '' ? null : Number(bodyFatPercent),
     muscleMass === undefined || muscleMass === '' ? null : Number(muscleMass),
     tbw === undefined || tbw === '' ? null : Number(tbw),
     visceralFat === undefined || visceralFat === '' ? null : Number(visceralFat),
     bmr === undefined || bmr === '' ? null : Number(bmr),
     String(coach || '').slice(0, 80) || null]
  );
  return rows[0].id;
}

// ---------------------------------------------------------------------------
// Freezing a membership
// ---------------------------------------------------------------------------
// A freeze is a pause: the end date stops moving while the member is away, and
// the days he was away are added back the moment the freeze is lifted. Both
// halves read the gym's own calendar, not the server's clock, so a freeze that
// starts at 11pm in Cairo does not count from the next day in UTC.

// One lookup for the three things a caller may hold: the row id, the member
// code or the login name. A code is not a uuid, so asking the id column for it
// throws instead of missing, and a desk freezing by code would get a 500.
async function resolveMemberRow(identifier) {
  const clean = String(identifier || '').trim();
  if (!clean) return null;
  const rows = await sql(
    `select * from members
      where id::text = $1 or upper(code) = upper($1) or lower(username) = lower($1) or phone = $1
      limit 1`, [clean]);
  return rows[0] || null;
}

export async function freezeMember(identifier, days) {
  const member = await resolveMemberRow(identifier);
  if (!member) throw Object.assign(new Error('العضو غير موجود'), { status: 404 });
  if (member.status === 'frozen') throw Object.assign(new Error('الاشتراك متجمد بالفعل'), { status: 409 });
  if (member.status !== 'active') throw Object.assign(new Error('التجميد متاح لاشتراك نشط بس'), { status: 409 });

  const row = (await sql(
    `select coalesce(freeze_allowance_days, 14) as allowance,
            coalesce(freeze_days_used, 0) as used,
            (select to_char(local_today(), 'YYYY-MM-DD') as d) as today
     from members where id = $1`, [member.id]))[0];
  const left = Number(row.allowance) - Number(row.used);
  const asked = Math.max(1, Math.floor(Number(days) || 14));
  if (left <= 0) throw Object.assign(new Error('رصيد التجميد خلص'), { status: 409 });
  const granted = Math.min(asked, left);

  const updated = (await sql(
    `update members
        set status = 'frozen', freeze_started_on = local_today(), updated_at = now()
      where id = $1
      returning code, name, status, freeze_started_on, freeze_days_used, freeze_allowance_days`,
    [member.id]))[0];
  return { member: updated, granted, remaining: left - granted };
}

export async function unfreezeMember(identifier) {
  const member = await resolveMemberRow(identifier);
  if (!member) throw Object.assign(new Error('العضو غير موجود'), { status: 404 });
  if (member.status !== 'frozen') throw Object.assign(new Error('الاشتراك مش متجمد'), { status: 409 });

  // The days he actually spent frozen, at least one: a freeze lifted the same
  // day still hands back a day rather than silently costing him nothing.
  const updated = (await sql(
    `with frozen as (
       select id, greatest(1, (local_today() - coalesce(freeze_started_on, local_today())))::int as days
         from members where id = $1
     )
     update members m
        set status = 'active',
            end_date = (coalesce(m.end_date, local_today()) + f.days)::date,
            days_left = greatest(0, (coalesce(m.end_date, local_today()) + f.days)::date - local_today()),
            freeze_days_used = coalesce(m.freeze_days_used, 0) + f.days,
            freeze_started_on = null,
            updated_at = now()
       from frozen f
      where m.id = f.id
      returning m.code, m.name, m.status, m.end_date, m.days_left, m.freeze_days_used, f.days as days_frozen`,
    [member.id]))[0];
  return { member: updated };
}
