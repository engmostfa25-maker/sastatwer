// Dues, receipts and the drawer. The writes go through the database function
// record_payment() so a receipt can never exist without its money, and a due can
// never be marked paid without a receipt. Nothing here does arithmetic on money
// in JavaScript.
import { sql, isoDate } from '../db.js';

const mapDue = (r) => ({
  id: r.due_id || r.id,
  memberId: r.member_code || null,
  memberName: r.member_name || null,
  memberPhone: r.member_phone || null,
  facilityName: r.facility_name || null,
  facilityCode: r.facility_code || null,
  kind: r.kind,
  description: r.description || '',
  amount: Number(r.amount || 0),
  amountPaid: Number(r.amount_paid || 0),
  outstanding: Number(r.outstanding || 0),
  dueDate: isoDate(r.due_date),
  daysLate: Number(r.days_late || 0),
  status: r.status
});

export async function listOverdueDues(facilityCode) {
  // The collecting screen needs the facility code, not just its name: a super
  // admin collects for whichever facility the due belongs to.
  const rows = facilityCode && facilityCode !== 'ALL'
    ? await sql(`select v.*, f.code as facility_code from v_overdue_dues v
                 join facilities f on f.id = v.facility_id
                 where v.facility_id = (select id from facilities where code = $1)
                 order by v.days_late desc, v.due_date asc`, [facilityCode])
    : await sql(`select v.*, f.code as facility_code from v_overdue_dues v
                 join facilities f on f.id = v.facility_id
                 order by v.days_late desc, v.due_date asc`);
  return rows.map(mapDue);
}

export async function memberLedger(memberCode) {
  const dues = await sql(`select d.id as due_id, d.kind, d.description, d.amount, d.amount_paid,
                                 (d.amount - d.amount_paid) as outstanding, d.due_date,
                                 (local_today() - d.due_date) as days_late, d.status
                          from member_dues d join members m on m.id = d.member_id
                          where m.code = $1 order by d.due_date asc`, [memberCode]);
  const receipts = await sql(`select r.id, r.number, r.year, r.amount, r.method, r.purpose,
                                     r.issued_at, r.voided_at, r.void_reason, r.share_token, r.issued_label
                              from receipts r join members m on m.id = r.member_id
                              where m.code = $1 order by r.issued_at desc`, [memberCode]);
  const balance = (await sql(`select * from v_member_balance where member_code = $1`, [memberCode]))[0] || null;
  return {
    dues: dues.map(mapDue),
    receipts: receipts.map((r) => ({
      id: r.id,
      number: `${r.year}-${String(r.number).padStart(6, '0')}`,
      amount: Number(r.amount || 0),
      method: r.method || '',
      purpose: r.purpose || '',
      issuedAt: r.issued_at,
      issuedBy: r.issued_label || '',
      voidedAt: r.voided_at || null,
      voidReason: r.void_reason || '',
      shareToken: r.share_token || null
    })),
    balance: balance ? {
      totalDue: Number(balance.total_due || 0),
      totalPaid: Number(balance.total_paid || 0),
      outstanding: Number(balance.outstanding || 0)
    } : { totalDue: 0, totalPaid: 0, outstanding: 0 }
  };
}

export async function recordPayment({ facilityCode, memberCode, amount, method, dueId = null, shiftId = null, issuedBy = null, issuedLabel = null, purpose = null, kind = 'membership' }) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) throw new Error('المبلغ يجب أن يكون أكبر من صفر');
  // One overload only: the earlier copies were dropped because a call matched
  // both and the database refused to choose. The last argument is the kind of
  // money (membership, pt, product, other) so the revenue split can be real.
  const rows = await sql(`select * from record_payment($1::text, $2::text, $3::numeric, $4::text, $5::uuid, $6::uuid, $7::uuid, $8::text, $9::text, $10::text)`,
    [facilityCode, memberCode, value, method || 'cash', dueId, shiftId, issuedBy, issuedLabel, purpose || null, kind || 'membership']);
  const r = rows[0] || {};
  return {
    receiptId: r.receipt_id,
    number: `${r.receipt_year}-${String(r.receipt_number).padStart(6, '0')}`,
    year: r.receipt_year,
    paymentId: r.payment_id,
    dueStatus: r.due_status || null,
    amount: value,
    shareToken: r.share_token || null
  };
}

export async function receiptByNumber(facilityCode, year, number) {
  const scoped = facilityCode && facilityCode !== 'ALL';
  const rows = await sql(`select r.*, m.code as member_code, m.name as member_name, f.name as facility_name
                          from receipts r
                          join members m on m.id = r.member_id
                          join facilities f on f.id = r.facility_id
                          where ($1::text is null or f.code = $1) and r.year = $2 and r.number = $3`,
    [scoped ? facilityCode : null, year, number]);
  const r = rows[0];
  if (!r) return null;
  return {
    number: `${r.year}-${String(r.number).padStart(6, '0')}`,
    amount: Number(r.amount || 0),
    method: r.method || '',
    purpose: r.purpose || '',
    memberCode: r.member_code,
    memberName: r.member_name,
    facilityName: r.facility_name,
    issuedAt: r.issued_at,
    issuedBy: r.issued_label || '',
    voidedAt: r.voided_at || null,
    voidReason: r.void_reason || '',
    shareToken: r.share_token || null
  };
}

// A receipt the customer can open without signing in, by its share token.
export async function receiptByShareToken(token) {
  const clean = String(token || '').trim();
  if (!clean) return null;
  const rows = await sql(
    `select r.year, r.number, r.amount, r.method, r.purpose, r.issued_at, r.voided_at, r.void_reason,
            m.code as member_code, m.name as member_name, f.name as facility_name, f.phone as facility_phone
     from receipts r
     join members m on m.id = r.member_id
     join facilities f on f.id = r.facility_id
     where r.share_token = $1`,
    [clean]
  );
  const r = rows[0];
  if (!r) return null;
  return {
    number: `${r.year}-${String(r.number).padStart(6, '0')}`,
    amount: Number(r.amount || 0),
    method: r.method || '',
    purpose: r.purpose || '',
    memberCode: r.member_code,
    memberName: r.member_name,
    facilityName: r.facility_name,
    facilityPhone: r.facility_phone || '',
    issuedAt: r.issued_at,
    voidedAt: r.voided_at || null,
    voidReason: r.void_reason || ''
  };
}
