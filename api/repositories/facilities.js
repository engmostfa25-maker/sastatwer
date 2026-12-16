// Facilities slice on Postgres. Same function names and return shapes as
// _store.js, so the routes keep working unchanged:
// getFacilities, getFacilityById, addFacility, toggleFacilityStatus,
// deleteFacility, findFacilityByAdmin, rotateFacilityPassword.
//
// Admin credentials live in staff_users (role 'facility_admin'), not on the
// facilities row. A facility imported from the API has no admin hash yet,
// because the API never returns one: findFacilityByAdmin falls back to the
// legacy JSON store once and writes the hash on the first successful login.
// See lazy-hash.js.

import { sql, isoDate } from '../db.js';
import { hashPassword, verifyPassword } from '../_store.js';
import { resolveLegacyLogin } from './lazy-hash.js';
import { legacyVerifyFacilityAdmin } from './legacy-auth.js';

const SELECT_FACILITY = `
  select f.*,
         -- The owner's console counts members from the members table. The
         -- facilities row keeps a cached counter that nothing updates, which is
         -- why the platform total read zero while the gyms had members.
         (select count(*) from members m
           where m.facility_id = f.id and m.status = 'active') as live_active_members,
         (select count(*) from members m where m.facility_id = f.id) as live_total_members,
         s.code     as admin_code,
         s.username as admin_user,
         s.password_hash as admin_hash,
         s.role as admin_role,
         s.legacy_imported as admin_legacy
  from facilities f
  left join lateral (
    select * from staff_users su
    where su.facility_id = f.id and su.role in ('facility_admin', 'superadmin')
    order by su.created_at asc
    limit 1
  ) s on true
`;

// ---------------------------------------------------------------------------
// What kind of business the account is
// ---------------------------------------------------------------------------
// A gym and an academy are two different products, not two permissions. The
// type is chosen at signup (the lead's business type) and decides which screens
// the account has; the academy routes refuse a gym outright.
export const FACILITY_TYPES = ['gym', 'academy', 'coach'];

// The signup form speaks its own words ('pt', 'martial_arts'); the column keeps
// one closed set of values so every screen can compare against it.
export function normalizeFacilityType(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (['academy', 'martial_arts', 'martial-arts', 'martialarts', 'sports_academy'].includes(raw)) return 'academy';
  if (['coach', 'pt', 'trainer', 'personal_trainer', 'personal-trainer'].includes(raw)) return 'coach';
  return 'gym';
}

// The type of one facility, by code. Null means no such facility.
export async function facilityTypeOf(code) {
  const clean = String(code || '').trim();
  if (!clean) return null;
  const rows = await sql('select type from facilities where code = $1', [clean]);
  if (!rows.length) return null;
  return normalizeFacilityType(rows[0].type);
}

// Days left on the trial window. 0 means no trial or an expired one.
function trialDaysLeft(endsAt) {
  if (!endsAt) return 0;
  const ms = new Date(endsAt).getTime() - Date.now();
  return ms > 0 ? Math.ceil(ms / 86400000) : 0;
}

// Row -> the object the rest of the app already expects.
// `adminPass` is only present for internal callers; publicFacility() strips it.
export function facilityToContract(row) {
  if (!row) return null;
  const left = trialDaysLeft(row.trial_ends_at);
  return {
    id: row.code,
    name: row.name,
    city: row.city || '',
    address: row.address || row.city || '',
    phone: row.phone || '',
    managerName: row.manager_name || '',
    adminUser: row.admin_user || '',
    adminRole: row.admin_role || 'facility_admin',
    adminPass: row.admin_hash || undefined,
    plan: row.plan || '',
    type: normalizeFacilityType(row.type),
    status: row.status,
    activeMembersCount: Number(row.live_active_members ?? row.active_members_count ?? 0),
    totalMembersCount: Number(row.live_total_members ?? 0),
    monthlyFee: Number(row.monthly_fee || 0),
    lat: row.lat === null ? null : Number(row.lat),
    lng: row.lng === null ? null : Number(row.lng),
    amenities: row.amenities || [],
    offers: row.offers || [],
    logo: row.logo_url || '/logo.png',
    rating: Number(row.rating || 0),
    reviewsCount: Number(row.reviews_count || 0),
    workingHours: typeof row.working_hours === 'string' ? row.working_hours : (row.working_hours ?? ''),
    createdAt: isoDate(row.created_at),
    trialEndsAt: row.trial_ends_at ? isoDate(row.trial_ends_at) : null,
    trialDaysLeft: left,
    isTrial: left > 0
  };
}

function coordOrNull(value, limit) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && Math.abs(n) <= limit ? n : null;
}

// Moves a gym's pin. The owner can correct any branch at any time.
export async function setFacilityLocation(code, lat, lng) {
  const cleanLat = coordOrNull(lat, 90);
  const cleanLng = coordOrNull(lng, 180);
  if (cleanLat === null || cleanLng === null) throw new Error('إحداثيات غير صحيحة');
  const rows = await sql(
    'update facilities set lat = $2, lng = $3, updated_at = now() where code = $1 returning code, name, lat, lng',
    [String(code || '').trim(), cleanLat, cleanLng]
  );
  if (!rows.length) throw new Error('الصالة غير موجودة');
  return { code: rows[0].code, name: rows[0].name, lat: Number(rows[0].lat), lng: Number(rows[0].lng) };
}

export async function getFacilities() {
  const rows = await sql(`${SELECT_FACILITY} order by f.created_at asc`);
  return rows.map(facilityToContract);
}

export async function getFacilityById(id) {
  if (!id) return null;
  const rows = await sql(`${SELECT_FACILITY} where f.code = $1 or lower(f.name) = $1 limit 1`, [String(id).trim()]);
  return facilityToContract(rows[0]);
}

function nextFacilityCode(rows) {
  const max = rows
    .map((r) => (r.code || '').match(/^FAC-(\d+)$/))
    .filter(Boolean)
    .map((m) => parseInt(m[1], 10))
    .reduce((a, b) => Math.max(a, b), 0);
  return `FAC-${String(max + 1).padStart(2, '0')}`;
}

export async function addFacility(fac = {}) {
  // A sequence hands out facility codes atomically, so fifty activations at the
  // same moment cannot all pick the same next number.
  let code = fac.id;
  if (!code) {
    const seq = await sql("select 'FAC-' || lpad(nextval('facility_code_seq')::text, 2, '0') as code");
    code = seq[0].code;
  }
  const adminUser = String(fac.adminUser || fac.username || fac.phone || `gym_${Date.now().toString().slice(-4)}`)
    .toLowerCase().trim();
  const adminPass = String(fac.adminPass || fac.password || '123456').trim();
  const adminHash = await hashPassword(adminPass);

  const trialDays = Number(fac.trialDays);
  const trialEndsAt = trialDays > 0 ? new Date(Date.now() + trialDays * 86400000) : null;

  // Two activations at the same moment can pick the same next code. Retry with
  // the next one instead of failing the whole conversion.
  let inserted = null;
  let usedCode = code;
  for (let attempt = 0; attempt < 8 && !inserted; attempt++) {
    try {
      inserted = await sql(
        `insert into facilities (code, name, city, address, phone, manager_name, logo_url, plan, status,
                                 monthly_fee, lat, lng, amenities, offers, working_hours, rating, reviews_count,
                                 trial_ends_at, type)
         values ($1,$2,$3,$4,$5,$6,$7,$8,'active',$9,$10,$11,$12::jsonb,$13::jsonb,$14::jsonb,$15,$16,$17,$18)
         returning id, code`,
    [
      usedCode,
      fac.name || 'صالة رياضية جديدة',
      fac.city || 'القاهرة',
      fac.address || fac.city || 'القاهرة',
      fac.phone || '',
      fac.managerName || fac.name || 'مدير الصالة',
      fac.logo || '/logo.png',
      fac.plan || 'باقة المحترفين (Pro)',
      Number(fac.monthlyFee) || 2000,
      // A gym with no location is stored with no location. Guessing Cairo put
      // every new branch on the same point on the map.
      coordOrNull(fac.lat ?? fac.latitude, 90),
      coordOrNull(fac.lng ?? fac.longitude, 180),
      JSON.stringify(fac.amenities || ['أجهزة حديثة', 'مدربين معتمدين', 'واي فاي']),
      JSON.stringify(fac.offers || 'خصم 20% للاشتراك السنوي لأعضاء المنظومة'),
      JSON.stringify(fac.workingHours || '6:00 ص - 12:00 م'),
      Number(fac.rating || 4.9),
      Number(fac.reviewsCount || 45),
      trialEndsAt,
      // A gym and an academy get different screens, so the type has to be on the
      // row from the first moment, not filled in later.
      normalizeFacilityType(fac.type || fac.businessType || fac.facilityType)
    ]
  );
    } catch (err) {
      if (!/duplicate key|unique/i.test(String(err && err.message || ''))) throw err;
      const taken = await sql('select code from facilities');
      usedCode = nextFacilityCode(taken);
    }
  }
  if (!inserted) throw new Error('تعذر توليد كود صالة جديد، حاول تاني');
  const finalCode = inserted[0].code;
  const facilityId = inserted[0].id;

  await sql(
    `insert into staff_users (code, facility_id, name, username, password_hash, role, phone, status)
     values ($1,$2,$3,$4,$5,'facility_admin',$6,'active')`,
    [`STF-${finalCode.replace(/^FAC-/, '')}`, facilityId, fac.managerName || fac.name || 'مدير الصالة',
     adminUser, adminHash, fac.phone || null]
  );

  return getFacilityById(finalCode);
}

// Rename/re-detail a facility. The convert flow creates the row from whatever
// the lead form carried, and a placeholder name had no way to be corrected.
export async function updateFacility(id, patch = {}) {
  const code = String(id || '').trim();
  if (!code) return null;
  const rows = await sql(
    `update facilities set
       name = coalesce(nullif($2, ''), name),
       city = coalesce(nullif($3, ''), city),
       address = coalesce(nullif($4, ''), address),
       phone = coalesce(nullif($5, ''), phone),
       manager_name = coalesce(nullif($6, ''), manager_name),
       plan = coalesce(nullif($7, ''), plan),
       monthly_fee = coalesce($8, monthly_fee),
       updated_at = now()
     where code = $1
     returning code`,
    [
      code,
      patch.name ? String(patch.name).trim() : '',
      patch.city ? String(patch.city).trim() : '',
      patch.address ? String(patch.address).trim() : '',
      patch.phone ? String(patch.phone).trim() : '',
      patch.managerName ? String(patch.managerName).trim() : '',
      patch.plan ? String(patch.plan).trim() : '',
      patch.monthlyFee === undefined || patch.monthlyFee === null || patch.monthlyFee === '' ? null : Number(patch.monthlyFee)
    ]
  );
  if (!rows.length) return null;
  if (patch.managerName) {
    await sql(
      `update staff_users set name = $1, updated_at = now()
       where facility_id = (select id from facilities where code = $2)
         and role in ('facility_admin', 'superadmin')`,
      [String(patch.managerName).trim(), code]
    );
  }
  return getFacilityById(code);
}

export async function toggleFacilityStatus(id) {
  const rows = await sql(
    `update facilities set status = case when status = 'active' then 'suspended' else 'active' end,
                          updated_at = now()
     where code = $1 returning code`,
    [String(id).trim()]
  );
  if (!rows.length) return null;
  return getFacilityById(id);
}

export async function deleteFacility(id) {
  const code = String(id).trim();
  // staff rows reference the facility with on delete restrict, so they go first,
  // the same way the JSON store drops the facility together with its admin login.
  await sql(
    `delete from staff_users
     where facility_id = (select id from facilities where code = $1)`,
    [code]
  );
  const rows = await sql('delete from facilities where code = $1 returning code', [code]);
  return rows.length > 0;
}

// Returns the facility when the password matches, otherwise null, exactly like
// the JSON store. A facility whose admin hash is still missing (imported from
// the API, password never set) never matches.
// Whether an admin username exists at all, without checking the password.
// The login route uses it so a wrong password is never reported as an unknown
// username, which would let anyone probe which admin names exist.
export async function adminUsernameExists(username) {
  const u = String(username || '').toLowerCase().trim();
  if (!u) return false;
  const rows = await sql(
    `select 1 from staff_users s
     join facilities f on f.id = s.facility_id
     where lower(s.username) = $1 or f.phone = $1 or lower(f.code) = $1
     limit 1`,
    [u]
  );
  return rows.length > 0;
}

export async function findFacilityByAdmin(username, password) {
  const u = String(username || '').toLowerCase().trim();
  const p = String(password || '').trim();
  if (!u || !p) return null;
  const rows = await sql(
    `${SELECT_FACILITY}
     where (lower(s.username) = $1 or f.phone = $1 or lower(f.code) = $1)
     limit 1`,
    [u]
  );
  const row = rows[0];
  if (!row || !row.admin_code) return null;

  // Imported admin, first login: check the legacy store once and store the hash.
  if (!row.admin_hash) {
    const legacy = await resolveLegacyLogin({
      table: 'staff_users',
      row: { code: row.admin_code, password_hash: null, legacy_imported: row.admin_legacy },
      password: p,
      legacyVerify: (pw) => legacyVerifyFacilityAdmin(u, pw),
      hashPassword,
      sql
    });
    if (!legacy.ok) return null;
    return facilityToContract(row);
  }

  const check = await verifyPassword(p, row.admin_hash);
  if (!check.ok) return null;
  if (check.upgraded) {
    await sql('update staff_users set password_hash = $1, updated_at = now() where code = $2',
      [await hashPassword(p), row.admin_code]);
  }
  return facilityToContract(row);
}

export async function rotateFacilityPassword(id) {
  const fac = await getFacilityById(id);
  if (!fac) return null;
  const { generateStrongPassword } = await import('../_store.js');
  const password = generateStrongPassword();
  const hash = await hashPassword(password);
  const rows = await sql(
    `update staff_users set password_hash = $1, password_rotated_at = now(), updated_at = now()
     where facility_id = (select id from facilities where code = $2) and role in ('facility_admin', 'superadmin')
     returning username`,
    [hash, String(id).trim()]
  );
  if (!rows.length) return null;
  return { facilityId: fac.id, username: rows[0].username, password };
}

// The public directory. Same rows and the same distance fields the JSON store
// produced, but read from Postgres so the directory and the admin list show one
// set of facilities.
function distanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(1));
}

// A point is either a real pair of numbers or nothing at all. A gym with no
// pin is never placed at a default city: on a map that reads as a branch that
// is somewhere it is not.
function pointOrNull(lat, lng) {
  if (lat === null || lat === undefined || lat === '' || lng === null || lng === undefined || lng === '') return null;
  const la = Number(lat); const ln = Number(lng);
  if (!Number.isFinite(la) || !Number.isFinite(ln)) return null;
  if (Math.abs(la) > 90 || Math.abs(ln) > 180) return null;
  return { lat: la, lng: ln };
}

export async function getNearbyGyms(userLat, userLng) {
  const userPoint = pointOrNull(userLat, userLng);
  const rows = await sql(`${SELECT_FACILITY} order by f.created_at asc`);
  return rows
    .map(facilityToContract)
    .map((gym) => {
      const gymPoint = pointOrNull(gym.lat, gym.lng);
      const gLat = gymPoint ? gymPoint.lat : null;
      const gLng = gymPoint ? gymPoint.lng : null;
      // No user location, or no gym pin: no distance. Never a distance from
      // an assumed position.
      const dist = userPoint && gymPoint ? distanceKm(userPoint.lat, userPoint.lng, gLat, gLng) : null;
      return {
        id: gym.id,
        name: gym.name,
        city: gym.city || '',
        address: gym.address || '',
        phone: gym.phone || '',
        // The directory says what the place actually is, not what it was assumed to be.
        type: gym.type || 'gym',
        plan: gym.plan || '',
        status: gym.status || 'active',
        activeMembersCount: Number(gym.activeMembersCount || 0),
        monthlyFee: Number(gym.monthlyFee || 0),
        offers: gym.offers || '',
        amenities: Array.isArray(gym.amenities) ? gym.amenities : [],
        lat: gLat,
        lng: gLng,
        logo: gym.logo || '/logo.png',
        rating: Number(gym.rating || 4.9),
        reviewsCount: Number(gym.reviewsCount || 45),
        workingHours: gym.workingHours || '6:00 ص - 12:00 م',
        distanceKm: dist,
        distanceText: dist === null ? null : (dist < 1 ? `${Math.round(dist * 1000)} متر` : `${dist} كم`),
        googleMapsUrl: gymPoint ? `https://www.google.com/maps/dir/?api=1&destination=${gLat},${gLng}` : null
      };
    })
    .sort((a, b) => {
      if (a.distanceKm === null && b.distanceKm === null) return 0;
      if (a.distanceKm === null) return 1;
      if (b.distanceKm === null) return -1;
      return a.distanceKm - b.distanceKm;
    });
}

// The facility's own letterhead, for printed documents: a receipt with no
// address and phone is not a document a customer can use.
export async function getFacilityProfile(code) {
  const rows = await sql(
    `select code, name, address, city, phone, manager_name, type from facilities where code = $1`,
    [code]
  );
  if (!rows.length) return null;
  const f = rows[0];
  return {
    code: f.code,
    name: f.name,
    type: normalizeFacilityType(f.type),
    address: f.address || '',
    city: f.city || '',
    phone: f.phone || '',
    managerName: f.manager_name || ''
  };
}

// ---------------------------------------------------------------------------
// Read-only overview of one facility, for the platform owner.
// ---------------------------------------------------------------------------
// Impersonation ("دخول كمحضر") hands over a working session with every write
// control in it. The owner asked to look without entering the gym's account, so
// this returns numbers and lists from the same tables and exposes no route that
// changes anything: there is nothing to click that writes.
export async function facilityOverview(code) {
  const fac = await getFacilityById(code);
  if (!fac) return null;
  const rows = await sql('select id from facilities where code = $1', [String(code)]);
  if (!rows.length) return null;
  const id = rows[0].id;

  const stats = (await sql(
    `select
       (select count(*) from members where facility_id = $1) as total_members,
       (select count(*) from members where facility_id = $1 and status = 'active') as active_members,
       (select count(*) from members where facility_id = $1 and status = 'expired') as expired_members,
       (select count(*) from members where facility_id = $1 and status = 'frozen') as frozen_members,
       (select coalesce(sum(amount), 0) from receipts where facility_id = $1 and voided_at is null
         and issued_at >= local_start('day', (select coalesce(f2.timezone, 'Africa/Cairo') from facilities f2 where f2.id = $1))) as today_receipts,
       (select coalesce(sum(total_amount), 0) from orders where facility_id = $1
         and status is distinct from 'cancelled' and placed_at >= local_start('day', (select coalesce(f2.timezone, 'Africa/Cairo') from facilities f2 where f2.id = $1))) as today_orders,
       (select coalesce(sum(amount), 0) from receipts where facility_id = $1 and voided_at is null
         and issued_at >= local_start('month', (select coalesce(f2.timezone, 'Africa/Cairo') from facilities f2 where f2.id = $1))) as month_receipts,
       (select coalesce(sum(total_amount), 0) from orders where facility_id = $1
         and status is distinct from 'cancelled' and placed_at >= local_start('month', (select coalesce(f2.timezone, 'Africa/Cairo') from facilities f2 where f2.id = $1))) as month_orders,
       (select count(*) from checkins where facility_id = $1 and occurred_at >= local_start('day', (select coalesce(f2.timezone, 'Africa/Cairo') from facilities f2 where f2.id = $1))) as today_checkins,
       (select count(*) from checkins where facility_id = $1 and occurred_at >= local_start('week', (select coalesce(f2.timezone, 'Africa/Cairo') from facilities f2 where f2.id = $1))) as week_checkins,
       (select count(*) from employees where facility_id = $1) as employees,
       (select count(*) from classes where facility_id = $1) as classes,
       (select count(*) from member_dues where facility_id = $1 and status in ('unpaid','partial') and due_date < local_today((select coalesce(f2.timezone, 'Africa/Cairo') from facilities f2 where f2.id = $1))) as overdue_dues,
       (select coalesce(sum(amount - amount_paid), 0) from member_dues where facility_id = $1
         and status in ('unpaid','partial') and due_date < local_today((select coalesce(f2.timezone, 'Africa/Cairo') from facilities f2 where f2.id = $1))) as overdue_amount`,
    [id]
  ))[0] || {};

  const members = await sql(
    `select code, name, phone, plan, price, status, start_date, end_date, days_left
       from members where facility_id = $1 order by created_at desc limit 20`, [id]);
  const receipts = await sql(
    `select r.number, r.year, r.amount, r.method, r.purpose, r.issued_at, m.name as member_name
       from receipts r left join members m on m.id = r.member_id
      where r.facility_id = $1 and r.voided_at is null
      order by r.issued_at desc limit 10`, [id]);
  const orders = await sql(
    `select code, total_amount, status, placed_at, customer_name from orders
      where facility_id = $1 order by placed_at desc limit 10`, [id]);
  const checkins = await sql(
    `select member_name, status, occurred_at from checkins
      where facility_id = $1 order by occurred_at desc limit 10`, [id]);
  const employees = await sql(
    `select code, name, role, salary, status from employees where facility_id = $1 order by code`, [id]);
  const plans = await sql(
    `select name, price, duration_days, active from plans where facility_id = $1 order by price`, [id]);

  return {
    facility: {
      code: fac.id, name: fac.name, city: fac.city, phone: fac.phone, plan: fac.plan,
      status: fac.status, monthlyFee: fac.monthlyFee, trialEndsAt: fac.trialEndsAt || null,
      adminUser: fac.adminUser, managerName: fac.managerName
    },
    stats: {
      totalMembers: Number(stats.total_members || 0),
      activeMembers: Number(stats.active_members || 0),
      expiredMembers: Number(stats.expired_members || 0),
      frozenMembers: Number(stats.frozen_members || 0),
      todayRevenue: Number(stats.today_receipts || 0) + Number(stats.today_orders || 0),
      monthRevenue: Number(stats.month_receipts || 0) + Number(stats.month_orders || 0),
      todayCheckins: Number(stats.today_checkins || 0),
      weekCheckins: Number(stats.week_checkins || 0),
      employees: Number(stats.employees || 0),
      classes: Number(stats.classes || 0),
      overdueDues: Number(stats.overdue_dues || 0),
      overdueAmount: Number(stats.overdue_amount || 0)
    },
    members: members.map((m) => ({
      code: m.code, name: m.name, phone: m.phone, plan: m.plan, price: Number(m.price || 0),
      status: m.status, startDate: isoDate(m.start_date), endDate: isoDate(m.end_date),
      daysLeft: Number(m.days_left || 0)
    })),
    receipts: receipts.map((r) => ({
      number: `${r.year}-${String(r.number).padStart(6, '0')}`, amount: Number(r.amount || 0),
      method: r.method, purpose: r.purpose, issuedAt: r.issued_at, memberName: r.member_name || ''
    })),
    orders: orders.map((o) => ({
      code: o.code, amount: Number(o.total_amount || 0), status: o.status,
      placedAt: o.placed_at, customer: o.customer_name || ''
    })),
    checkins: checkins.map((c) => ({ name: c.member_name, status: c.status, at: c.occurred_at })),
    employees: employees.map((e) => ({ code: e.code, name: e.name, role: e.role, salary: Number(e.salary || 0), status: e.status })),
    plans: plans.map((p) => ({ name: p.name, price: Number(p.price || 0), days: Number(p.duration_days || 0), active: p.active }))
  };
}
