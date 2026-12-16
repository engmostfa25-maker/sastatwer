// Leads live in Postgres. They used to be one JSON blob rewritten on every
// trial signup, so two trials arriving together overwrote each other.
import { sql, isoDate } from '../db.js';
import { addFacility, normalizeFacilityType } from './facilities.js';

const mapLead = (r) => ({
  id: r.code,
  facilityName: r.facility_name || r.name || '',
  contactName: r.contact_name || '',
  phone: r.phone || '',
  governorate: r.governorate || r.city || '',
  businessType: r.business_type || 'gym',
  businessTypeLabel: r.business_type_label || '',
  address: r.address || '',
  email: r.email || '',
  currentMembers: r.current_members,
  targetMembers: r.target_members,
  sports: r.sports || '',
  specialty: r.specialty || '',
  trialDays: r.trial_days,
  facilityId: r.facility_id || null,
  facilityCode: r.facility_code || null,
  status: r.status || 'جديد',
  notes: r.notes || '',
  createdAt: isoDate(r.created_at)
});

function leadCode() {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 8; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return `LEAD-${out}`;
}

export async function listLeads() {
  // The facility code comes along because a staff session carries the code,
  // not the row id: without it a facility admin matched nothing and saw an
  // empty pipeline even for its own requests.
  const rows = await sql(
    `select l.*, f.code as facility_code
       from leads l left join facilities f on f.id = l.facility_id
      order by l.created_at desc`
  );
  return rows.map(mapLead);
}

export async function addLead(data = {}) {
  const name = data.facilityName || data.gymName || data.name || 'منشأة رياضية جديدة';
  const code = data.id || leadCode();
  const rows = await sql(
    `insert into leads (code, name, phone, business_type, city, status, notes,
                        facility_name, contact_name, governorate, business_type_label, address, email,
                        current_members, target_members, sports, specialty, trial_days, facility_id, extra)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20::jsonb)
     returning *`,
    [
      code, name, data.phone || null, data.businessType || data.type || 'gym',
      data.governorate || data.city || 'القاهرة', data.status || 'جديد', data.notes || '',
      name, data.contactName || data.ownerName || data.name || 'عميل محتمل',
      data.governorate || data.city || 'القاهرة', data.businessTypeLabel || '',
      data.address || '', data.email || '',
      data.currentMembers ?? null, data.targetMembers ?? null, data.sports || '', data.specialty || '',
      data.trialDays ?? null, data.facilityId || null, JSON.stringify({})
    ]
  );
  return mapLead(rows[0]);
}

export async function deleteLead(code) {
  const rows = await sql('delete from leads where code = $1 returning code', [String(code)]);
  return rows.length > 0;
}

// Activating a trial: create the facility and mark the lead as converted in one
// step. A lead can only be converted once.
export async function convertLead(code) {
  const rows = await sql('select * from leads where code = $1', [String(code)]);
  if (!rows.length) return null;
  const lead = rows[0];
  if (String(lead.status || '').includes('مفعل')) {
    return { alreadyConverted: true, leadId: lead.code, status: lead.status };
  }
  const namePart = String(lead.facility_name || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8);
  const phonePart = String(lead.phone || '').replace(/[^0-9]/g, '').slice(-4);
  // Two conversions in the same moment must not produce the same admin name.
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
  const adminUser = (namePart || ('gym' + (phonePart || '0000'))) + '_' + suffix;
  const adminPass = generateStrongPassword();

  const facility = await addFacility({
    name: lead.facility_name || lead.name,
    city: lead.governorate || lead.city || 'القاهرة',
    managerName: lead.contact_name || 'مدير الصالة',
    phone: lead.phone,
    adminUser,
    adminPass,
    plan: normalizeFacilityType(lead.business_type) === 'coach' ? 'باقة الكوتش المستقل (Solo)' : 'باقة الأندية المحترفة (Pro)',
    // The lead's own choice becomes the account's type: an academy lead opens
    // an academy account, not a gym with an extra tab.
    type: normalizeFacilityType(lead.business_type)
  });

  // facility.id is the facility code the console shows; the column wants the row id.
  const facRow = await sql('select id from facilities where code = $1', [facility.id]);
  await sql(
    `update leads set status = 'مفعل (عميل رسمي)', facility_id = $2, updated_at = now() where code = $1`,
    [lead.code, facRow.length ? facRow[0].id : null]
  );

  return {
    facility,
    credentials: {
      username: adminUser,
      password: adminPass,
      portal: normalizeFacilityType(lead.business_type) === 'academy' ? '/academy.html'
        : (normalizeFacilityType(lead.business_type) === 'coach' ? '/coach.html' : '/gym.html')
    }
  };
}

function generateStrongPassword(len = 14) {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%*';
  const all = upper + lower + digits + symbols;
  const pick = (set) => set[Math.floor(Math.random() * set.length)];
  let out = pick(upper) + pick(lower) + pick(digits) + pick(symbols);
  while (out.length < len) out += pick(all);
  return out;
}
