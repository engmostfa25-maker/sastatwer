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
    status: row.status,
    activeMembersCount: Number(row.active_members_count || 0),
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
  const existing = await sql('select code from facilities');
  const code = fac.id || nextFacilityCode(existing);
  const adminUser = String(fac.adminUser || fac.username || fac.phone || `gym_${Date.now().toString().slice(-4)}`)
    .toLowerCase().trim();
  const adminPass = String(fac.adminPass || fac.password || '123456').trim();
  const adminHash = await hashPassword(adminPass);

  const trialDays = Number(fac.trialDays);
  const trialEndsAt = trialDays > 0 ? new Date(Date.now() + trialDays * 86400000) : null;

  const inserted = await sql(
    `insert into facilities (code, name, city, address, phone, manager_name, logo_url, plan, status,
                             monthly_fee, lat, lng, amenities, offers, working_hours, rating, reviews_count,
                             trial_ends_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,'active',$9,$10,$11,$12::jsonb,$13::jsonb,$14::jsonb,$15,$16,$17)
     returning id, code`,
    [
      code,
      fac.name || 'صالة رياضية جديدة',
      fac.city || 'القاهرة',
      fac.address || fac.city || 'القاهرة',
      fac.phone || '',
      fac.managerName || fac.name || 'مدير الصالة',
      fac.logo || '/logo.png',
      fac.plan || 'باقة المحترفين (Pro)',
      Number(fac.monthlyFee) || 2000,
      Number(fac.lat || fac.latitude || 30.0444),
      Number(fac.lng || fac.longitude || 31.2357),
      JSON.stringify(fac.amenities || ['أجهزة حديثة', 'مدربين معتمدين', 'واي فاي']),
      JSON.stringify(fac.offers || 'خصم 20% للاشتراك السنوي لأعضاء المنظومة'),
      JSON.stringify(fac.workingHours || '6:00 ص - 12:00 م'),
      Number(fac.rating || 4.9),
      Number(fac.reviewsCount || 45),
      trialEndsAt
    ]
  );
  const facilityId = inserted[0].id;

  await sql(
    `insert into staff_users (code, facility_id, name, username, password_hash, role, phone, status)
     values ($1,$2,$3,$4,$5,'facility_admin',$6,'active')`,
    [`STF-${code.replace(/^FAC-/, '')}`, facilityId, fac.managerName || fac.name || 'مدير الصالة',
     adminUser, adminHash, fac.phone || null]
  );

  return getFacilityById(code);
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

export async function getNearbyGyms(userLat, userLng) {
  const uLat = Number(userLat) || 30.0444;
  const uLng = Number(userLng) || 31.2357;
  const rows = await sql(`${SELECT_FACILITY} order by f.created_at asc`);
  return rows
    .map(facilityToContract)
    .map((gym) => {
      const gLat = Number(gym.lat ?? 30.0444);
      const gLng = Number(gym.lng ?? 31.2357);
      const dist = distanceKm(uLat, uLng, gLat, gLng);
      return {
        id: gym.id,
        name: gym.name,
        city: gym.city || '',
        address: gym.address || '',
        phone: gym.phone || '',
        type: 'gym',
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
        distanceText: dist < 1 ? `${Math.round(dist * 1000)} متر` : `${dist} كم`,
        googleMapsUrl: `https://www.google.com/maps/dir/?api=1&destination=${gLat},${gLng}`
      };
    })
    .sort((a, b) => a.distanceKm - b.distanceKm);
}
