// Paid modules: the camera counter is sold separately from the gym system.
//
// The rules the owner set:
//   1. a module has its own activation flag, independent of the main subscription
//   2. if the module lapses, the rest of the system keeps working; only the
//      module stops, and only after a grace period
//   3. the desktop checks with the server periodically; with no link it keeps
//      working until the end of the grace period
//   4. the offer is shown once at first entry, two or three steps, and a refusal
//      is remembered so it is not repeated
import { sql } from '../db.js';

// Selling is off until the owner approves the price. The screens stay as a
// preview; there is no activation path and no invoice while this is false.
const SELLABLE = String(process.env.CAMERA_MODULE_SELLABLE || '').toLowerCase() === 'true';

export const MODULES = {
  camera: {
    key: 'camera',
    sellable: SELLABLE,
    label: 'عدّ الداخلين بالكاميرا',
    price: 250,
    graceDays: 7,
    steps: [
      'كاميرا واحدة على الريسبشن، ومنطقتين: بوابة الريسبشن وبوابة قاعة التمارين.',
      'الزيارة بتتحسب من بوابة القاعة، والعدّ بيتقارن بمسح الـQR في نفس اليوم.',
      'الحساب بيتم على جهاز الصالة نفسه، مفيش صور بتطلع للسحابة.'
    ]
  }
};

const today = () => new Date().toISOString().slice(0, 10);
// The driver hands back Date objects; String(date).slice(0,10) would give
// "Tue Jan 12" and compare wrongly, so every date goes through this.
const day = (v) => {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).slice(0, 10);
};
const addDays = (days) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

// The entitlement the desktop app asks for. Everything is derived from the dates
// in the table, so a stopped module cannot keep running because a cached flag
// said "active".
function entitlement(row, moduleKey) {
  const cfg = MODULES[moduleKey] || {};
  if (!row) return { module: moduleKey, state: 'not_activated', active: false, graceUntil: null };
  if (row.declined_at && row.status !== 'active') {
    return { module: moduleKey, state: 'declined', active: false, graceUntil: null };
  }
  const now = today();
  const periodEnd = day(row.current_period_end);
  const graceUntil = day(row.grace_until);
  if (row.status === 'active' && periodEnd && periodEnd >= now) {
    return { module: moduleKey, state: 'active', active: true, periodEnd, graceUntil };
  }
  if (graceUntil && graceUntil >= now) {
    return { module: moduleKey, state: 'grace', active: true, periodEnd, graceUntil };
  }
  return { module: moduleKey, state: 'suspended', active: false, periodEnd, graceUntil };
}

export async function moduleStatus({ facilityCode }) {
  const rows = await sql(
    `select m.* from facility_modules m join facilities f on f.id = m.facility_id
     where f.code = $1 and m.module = 'camera'`,
    [facilityCode]
  );
  const ent = entitlement(rows[0] || null, 'camera');
  const invoices = await sql(
    `select i.id, i.code, i.amount, i.period_start, i.period_end, i.status, i.issued_at, i.paid_at
     from module_invoices i join facilities f on f.id = i.facility_id
     where f.code = $1 and i.module = 'camera' order by i.issued_at desc limit 12`,
    [facilityCode]
  );
  return {
    ...ent,
    sellable: SELLABLE,
    label: MODULES.camera.label,
    price: Number((rows[0] && rows[0].price) || MODULES.camera.price),
    graceDays: MODULES.camera.graceDays,
    serverTime: new Date().toISOString(),
    invoices: invoices.map((i) => ({
      id: i.id, code: i.code, amount: Number(i.amount), status: i.status,
      periodStart: day(i.period_start), periodEnd: day(i.period_end), issuedAt: i.issued_at, paidAt: i.paid_at
    }))
  };
}

// Shown at first entry only: not if the module is already running, and not if the
// gym already said no.
export async function cameraOffer({ facilityCode }) {
  const rows = await sql(
    `select m.* from facility_modules m join facilities f on f.id = m.facility_id
     where f.code = $1 and m.module = 'camera'`,
    [facilityCode]
  );
  const row = rows[0];
  const ent = entitlement(row || null, 'camera');
  // While the module is not sellable the offer never interrupts a login; the
  // screen can still be opened as a preview from the menu.
  const shouldShow = SELLABLE && (!row || (!row.declined_at && ent.state !== 'active' && ent.state !== 'grace'));
  return {
    shouldShow,
    sellable: SELLABLE,
    preview: !SELLABLE,
    alreadyDeclined: Boolean(row && row.declined_at),
    module: 'camera',
    label: MODULES.camera.label,
    price: Number((row && row.price) || MODULES.camera.price),
    steps: MODULES.camera.steps,
    state: ent.state
  };
}

export async function activateCamera({ facilityCode, deviceId = null, months = 1 }) {
  if (!SELLABLE) throw new Error('موديول الكاميرا مش متاح للشراء لحد ما السعر يتعتمد');
  const cfg = MODULES.camera;
  const periodEnd = addDays(30 * months);
  const row = (await sql(
    `insert into facility_modules (facility_id, module, status, price, activated_at, current_period_end, grace_until, device_id)
     values ((select id from facilities where code = $1), 'camera', 'active', $2, now(), $3::date, ($3::date + ($4 || ' days')::interval)::date, $5)
     on conflict (facility_id, module) do update set
       status = 'active', activated_at = coalesce(facility_modules.activated_at, now()),
       current_period_end = greatest(coalesce(facility_modules.current_period_end, local_today()), excluded.current_period_end),
       grace_until = (greatest(coalesce(facility_modules.current_period_end, local_today()), excluded.current_period_end) + ($4 || ' days')::interval)::date,
       declined_at = null, updated_at = now()
     returning *`,
    [facilityCode, cfg.price, periodEnd, String(cfg.graceDays), deviceId]
  ))[0];

  // The activation carries its own invoice, separate from the main subscription.
  const invoice = (await sql(
    `insert into module_invoices (code, facility_id, module, amount, period_start, period_end, status, note)
     values ('CAM-' || extract(year from local_today())::int || '-' ||
             lpad(next_doc_number((select id from facilities where code = $1), 'module_invoice',
                                  extract(year from local_today())::int)::text, 5, '0'),
             (select id from facilities where code = $1), 'camera', $2, local_today(), $3::date, 'unpaid',
             'فاتورة تفعيل موديول الكاميرا')
     returning id, code, amount, status, period_start, period_end`,
    [facilityCode, cfg.price, periodEnd]
  ))[0];

  return {
    ...(await moduleStatus({ facilityCode })),
    activatedRow: row ? row.id : null,
    invoice: {
      id: invoice.id, code: invoice.code, amount: Number(invoice.amount), status: invoice.status,
      periodStart: day(invoice.period_start), periodEnd: day(invoice.period_end)
    }
  };
}

export async function declineCamera({ facilityCode }) {
  await sql(
    `insert into facility_modules (facility_id, module, status, declined_at)
     values ((select id from facilities where code = $1), 'camera', 'declined', now())
     on conflict (facility_id, module) do update set declined_at = now(), updated_at = now()`,
    [facilityCode]
  );
  return cameraOffer({ facilityCode });
}

export async function payModuleInvoice({ facilityCode, invoiceId }) {
  const rows = await sql(
    `update module_invoices i set status = 'paid', paid_at = now()
     from facilities f
     where i.facility_id = f.id and f.code = $1 and i.id = $2::uuid and i.status = 'unpaid'
     returning i.id, i.code, i.status, i.paid_at`,
    [facilityCode, invoiceId]
  );
  if (!rows.length) throw new Error('الفاتورة غير موجودة أو مدفوعة بالفعل');
  return { id: rows[0].id, code: rows[0].code, status: rows[0].status, paidAt: rows[0].paid_at };
}

// ---------------------------------------------------------------------------
// Device keys
// ---------------------------------------------------------------------------
// The counter at the front desk is a machine, not a person: it gets a key of its
// own instead of a staff login. Only the hash is stored, the key is shown once,
// and revoking it is immediate.
import { createHash, randomBytes } from 'node:crypto';

const hashKey = (key) => createHash('sha256').update(String(key)).digest('hex');

export async function issueDeviceKey(facilityCode, label = '') {
  const rows = await sql('select id from facilities where code = $1', [facilityCode]);
  if (!rows.length) throw new Error('الصالة غير موجودة');
  const key = 'dev_' + randomBytes(24).toString('hex');
  const inserted = await sql(
    `insert into facility_devices (facility_id, label, key_hash, key_prefix)
     values ($1, $2, $3, $4) returning id, created_at`,
    [rows[0].id, String(label || '').slice(0, 80), hashKey(key), key.slice(0, 12)]
  );
  return { id: inserted[0].id, key, prefix: key.slice(0, 12), createdAt: inserted[0].created_at };
}

export async function revokeDeviceKey(facilityCode, id) {
  const rows = await sql(
    `update facility_devices d set revoked_at = now()
     from facilities f
     where d.facility_id = f.id and f.code = $1 and d.id = $2::uuid and d.revoked_at is null
     returning d.id`,
    [facilityCode, id]
  );
  if (!rows.length) throw new Error('المفتاح غير موجود أو ملغي بالفعل');
  return { id: rows[0].id, revoked: true };
}

export async function listDeviceKeys(facilityCode) {
  const rows = await sql(
    `select d.id, d.label, d.key_prefix, d.created_at, d.revoked_at, d.last_seen_at
     from facility_devices d join facilities f on f.id = d.facility_id
     where f.code = $1 order by d.created_at desc`,
    [facilityCode]
  );
  return rows.map((r) => ({
    id: r.id,
    label: r.label || '',
    prefix: r.key_prefix,
    createdAt: r.created_at,
    revokedAt: r.revoked_at,
    lastSeenAt: r.last_seen_at
  }));
}

// What the device is allowed to read: the module's own state and its dates, and
// nothing else. No member, no money, no invoice list.
export async function deviceModuleStatus(facilityCode, key) {
  if (!key) return { ok: false, code: 'DEVICE_KEY_REQUIRED' };
  const rows = await sql(
    `select d.id from facility_devices d join facilities f on f.id = d.facility_id
     where f.code = $1 and d.key_hash = $2 and d.revoked_at is null`,
    [facilityCode, hashKey(key)]
  );
  if (!rows.length) return { ok: false, code: 'DEVICE_KEY_INVALID' };
  await sql('update facility_devices set last_seen_at = now() where id = $1', [rows[0].id]);
  const moduleRows = await sql(
    `select m.* from facility_modules m join facilities f on f.id = m.facility_id
     where f.code = $1 and m.module = 'camera'`,
    [facilityCode]
  );
  const ent = entitlement(moduleRows[0] || null, 'camera');
  return {
    ok: true,
    module: 'camera',
    state: ent.state,
    active: ent.active,
    periodEnd: ent.periodEnd || null,
    graceUntil: ent.graceUntil || null
  };
}
