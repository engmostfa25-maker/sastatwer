// Money records. Expenses and cash shifts used to live in the JSON blob, which
// meant a voucher could be overwritten by the next one and never reached a
// report. They are rows now.
import { sql, isoDate } from '../db.js';

const mapExpense = (r) => ({
  id: r.code,
  title: r.title || '',
  category: r.category || '',
  amount: Number(r.amount || 0),
  paidBy: r.paid_by || '',
  notes: r.notes || '',
  date: isoDate(r.spent_on),
  recurring: Boolean(r.recurring) && r.recurring !== 'once' && r.recurring !== 'false',
  facilityId: r.facility_code || null,
  createdAt: isoDate(r.created_at)
});

const mapShift = (r) => ({
  id: r.code,
  cashierName: r.cashier_name || '',
  shiftType: r.shift_type || '',
  status: r.status || 'مغلقة',
  openingBalance: Number(r.opening_balance || 0),
  totalSales: Number(r.total_sales || 0),
  totalExpenses: Number(r.total_expenses || 0),
  expectedCash: Number(r.expected_cash || 0),
  actualCash: Number(r.actual_cash || 0),
  difference: Number(r.difference || 0),
  closedAt: isoDate(r.closed_at),
  openedAt: r.opened_at ? new Date(r.opened_at).toISOString() : null,
  openedBy: r.opened_by || '',
  notes: r.notes || '',
  facilityId: r.facility_code || null
});

async function facilityIdFor(code) {
  if (!code || code === 'ALL') return null;
  const rows = await sql('select id from facilities where code = $1 limit 1', [code]);
  return rows.length ? rows[0].id : null;
}

// Per facility, per year: EXP-2026-00012 means something to the accountant, and
// two people writing vouchers at once cannot get the same number.
async function nextCode(prefix, facilityCode, docType) {
  const rows = await sql(
    `select $1 || '-' || extract(year from local_today())::int || '-' ||
            lpad(next_doc_number((select id from facilities where code = $2), $3,
                                 extract(year from local_today())::int)::text, 5, '0') as code`,
    [prefix, facilityCode, docType]
  );
  return rows[0].code;
}

export async function listExpenses(facilityCode) {
  const scoped = facilityCode && facilityCode !== 'ALL';
  const rows = await sql(
    `select e.*, f.code as facility_code from expenses e
     left join facilities f on f.id = e.facility_id
     where ($1::text is null or f.code = $1)
     order by e.spent_on desc nulls last, e.created_at desc`,
    [scoped ? facilityCode : null]
  );
  return rows.map(mapExpense);
}

export async function addExpense(facilityCode, data = {}) {
  const facilityId = await facilityIdFor(facilityCode);
  if (!facilityId) throw new Error('الفرع مطلوب لتسجيل مصروف');
  const amount = Number(data.amount || 0);
  if (!(amount > 0)) throw new Error('قيمة المصروف لازم تكون أكبر من صفر');
  const code = data.id || await nextCode('EXP', facilityCode, 'expense');
  const rows = await sql(
    `insert into expenses (code, facility_id, title, category, paid_by, notes, amount, spent_on, recurring)
     values ($1,$2,$3,$4,$5,$6,$7,coalesce($8::date, local_today()),$9) returning *`,
    [
      code, facilityId, (data.title || 'مصروف نثري').trim(), data.category || 'نثريات وتشغيل',
      data.paidBy || '', data.notes || '', amount, data.date || null, data.recurring === true ? 'true' : data.recurring === false ? 'false' : (data.recurring || 'once')
    ]
  );
  const fac = await sql('select code from facilities where id = $1', [facilityId]);
  return mapExpense({ ...rows[0], facility_code: fac[0] && fac[0].code });
}

export async function deleteExpense(code) {
  const rows = await sql('delete from expenses where code = $1 returning code', [String(code)]);
  return rows.length > 0;
}

export async function listCashShifts(facilityCode) {
  const scoped = facilityCode && facilityCode !== 'ALL';
  const rows = await sql(
    `select s.*, f.code as facility_code from cash_shifts s
     left join facilities f on f.id = s.facility_id
     where ($1::text is null or f.code = $1)
     order by s.created_at desc`,
    [scoped ? facilityCode : null]
  );
  return rows.map(mapShift);
}

// Closing a drawer: the expected cash is what the shift actually sold minus what
// it actually paid out, so the difference cannot be talked into a different number.
export async function addCashShift(facilityCode, data = {}) {
  const facilityId = await facilityIdFor(facilityCode);
  if (!facilityId) throw new Error('الفرع مطلوب لتقفيل الوردية');
  const opening = Number(data.openingBalance || 0);
  const sales = Number(data.totalSales || 0);
  const expenses = Number(data.totalExpenses || 0);
  const actual = Number(data.actualCash || 0);
  // A drawer cannot open with negative cash, and a shift cannot have negative
  // sales or expenses: a negative number there silently changes the difference.
  for (const [label, value] of [['النقدية الافتتاحية', opening], ['المبيعات', sales], ['المصروفات', expenses], ['النقدية المعدودة', actual]]) {
    if (!Number.isFinite(value) || value < 0) throw new Error(`${label} لا يمكن أن تكون بالسالب`);
  }
  const expected = opening + sales - expenses;
  const code = data.id || await nextCode('SHF', facilityCode, 'cash_shift');
  const rows = await sql(
    `insert into cash_shifts (code, facility_id, cashier_name, shift_type, status, opening_balance,
                              total_sales, total_expenses, expected_cash, actual_cash, difference, closed_at, notes)
     values ($1,$2,$3,$4,'مغلقة',$5,$6,$7,$8,$9,$10, now(), $11) returning *`,
    [code, facilityId, (data.cashierName || 'كاشير الوردية').trim(), data.shiftType || 'صباحية',
     opening, sales, expenses, expected, actual, actual - expected, data.notes || '']
  );
  const fac = await sql('select code from facilities where id = $1', [facilityId]);
  return mapShift({ ...rows[0], facility_code: fac[0] && fac[0].code });
}

// ---------------------------------------------------------------------------
// Net profit
// ---------------------------------------------------------------------------
// صافي = إيراد − مصروف − رواتب, all from the tables, for one date range.
// Revenue is money actually collected (receipts not voided, plus store orders);
// expenses are the vouchers; salaries are the payroll runs that were approved or
// paid, never the drafts. Every part is returned so the screen can show its
// basis instead of one unexplained number.
export async function netProfitReport({ facilityCode, from, to }) {
  const rows = await sql(
    `with fac as (select id from facilities where code = $1),
     rev as (
       select coalesce(sum(r.amount), 0) as v from receipts r, fac
       where r.facility_id = fac.id and r.voided_at is null
         and r.issued_at >= $2::date and r.issued_at < ($3::date + interval '1 day')
     ),
     ord as (
       select coalesce(sum(o.total_amount), 0) as v from orders o, fac
       where o.facility_id = fac.id and o.status is distinct from 'cancelled'
         and o.placed_at >= $2::date and o.placed_at < ($3::date + interval '1 day')
     ),
     exp as (
       select coalesce(sum(e.amount), 0) as v from expenses e, fac
       where e.facility_id = fac.id
         and e.spent_on >= $2::date and e.spent_on <= $3::date
     ),
     pay as (
       select coalesce(sum(p.total_net), 0) as v from payroll_runs p, fac
       where p.facility_id = fac.id and p.status in ('approved', 'paid')
         and p.month >= date_trunc('month', $2::date) and p.month <= $3::date
     )
     select rev.v as receipts, ord.v as store, exp.v as expenses, pay.v as payroll
     from rev, ord, exp, pay`,
    [facilityCode, from, to]
  );
  const r = rows[0] || {};
  const receipts = Number(r.receipts || 0);
  const store = Number(r.store || 0);
  const expenses = Number(r.expenses || 0);
  const payroll = Number(r.payroll || 0);
  const revenue = receipts + store;
  return {
    from, to,
    revenue: { total: revenue, receipts, store },
    expenses,
    payroll,
    net: revenue - expenses - payroll
  };
}

// ---------------------------------------------------------------------------
// The drawer shift, as a thing that opens and closes
// ---------------------------------------------------------------------------
// A settlement typed in one go (the old path) is a shift that opened and closed
// at the same moment. Real shifts open when the cashier starts and close when
// they hand over, and an employee's punch belongs to whichever shift was open.

export async function openCashShift(facilityCode, data = {}) {
  const facilityId = await facilityIdFor(facilityCode);
  if (!facilityId) throw new Error('الفرع مطلوب لفتح الوردية');
  const opening = Number(data.openingBalance || 0);
  if (!Number.isFinite(opening) || opening < 0) throw new Error('النقدية الافتتاحية لا يمكن أن تكون بالسالب');
  const open = await sql(
    `select code from cash_shifts where facility_id = $1 and closed_at is null limit 1`,
    [facilityId]
  );
  if (open.length) throw new Error(`فيه وردية مفتوحة بالفعل (${open[0].code})، اقفلها الأول`);
  const shiftNum = (await sql(
    `select next_doc_number($1, 'shift', extract(year from local_today())::int) as n,
            extract(year from local_today())::int as y`, [facilityId]))[0];
  const code = `SHF-${shiftNum.y}-${String(shiftNum.n).padStart(5, '0')}`;
  const rows = await sql(
    `insert into cash_shifts (code, facility_id, cashier_name, shift_type, status, opening_balance, opened_at, opened_by)
     values ($1,$2,$3,$4,'مفتوحة',$5, now(), $3) returning *, (select code from facilities where id = $2) as facility_code`,
    [code, facilityId, String(data.cashierName || 'كاشير الوردية').trim(), data.shiftType || 'صباحية', opening]
  );
  return mapShift(rows[0]);
}

export async function closeCashShift(facilityCode, shiftCode, data = {}) {
  const facilityId = await facilityIdFor(facilityCode);
  if (!facilityId) throw new Error('الفرع مطلوب');
  const sales = Number(data.totalSales || 0);
  const expenses = Number(data.totalExpenses || 0);
  const actual = Number(data.actualCash || 0);
  for (const [label, value] of [['المبيعات', sales], ['المصروفات', expenses], ['النقدية المعدودة', actual]]) {
    if (!Number.isFinite(value) || value < 0) throw new Error(`${label} لا يمكن أن تكون بالسالب`);
  }
  const rows = await sql(
    `update cash_shifts set
       total_sales = $3, total_expenses = $4,
       expected_cash = opening_balance + $3 - $4,
       actual_cash = $5,
       difference = $5 - (opening_balance + $3 - $4),
       status = 'مغلقة', closed_at = now(), notes = coalesce($6, notes)
     where facility_id = $1 and code = $2 and closed_at is null
     returning *, (select code from facilities where id = $1) as facility_code`,
    [facilityId, shiftCode, sales, expenses, actual, data.notes || null]
  );
  if (!rows.length) throw new Error('مفيش وردية مفتوحة بالرقم ده');
  return mapShift(rows[0]);
}

// Who was on the drawer during a shift: the punches that happened while it was
// open, with the shift they were attached to.
export async function shiftAttendance(facilityCode, shiftCode) {
  const rows = await sql(
    `select a.id, e.code as employee_code, e.name as employee_name, e.role,
            a.day, a.check_in, a.check_out, a.late_minutes
     from employee_attendance a
     join employees e on e.id = a.employee_id
     join cash_shifts s on s.id = a.shift_id
     join facilities f on f.id = s.facility_id
     where f.code = $1 and s.code = $2
     order by a.check_in asc nulls last`,
    [facilityCode, shiftCode]
  );
  return rows.map((r) => ({
    employeeId: r.employee_code,
    employeeName: r.employee_name,
    role: r.role || '',
    day: isoDate(r.day),
    checkIn: r.check_in ? new Date(r.check_in).toISOString() : null,
    checkOut: r.check_out ? new Date(r.check_out).toISOString() : null,
    lateMinutes: r.late_minutes === null ? null : Number(r.late_minutes)
  }));
}

// ---------------------------------------------------------------------------
// Recurring expenses
// ---------------------------------------------------------------------------
const mapRecurring = (r) => ({
  id: r.id,
  title: r.title,
  category: r.category,
  amount: Number(r.amount || 0),
  paidBy: r.paid_by || '',
  dayOfMonth: Number(r.day_of_month || 1),
  active: r.active !== false,
  lastGeneratedMonth: r.last_generated_month ? isoDate(r.last_generated_month) : null
});

export async function listRecurringExpenses(facilityCode) {
  const rows = await sql(
    `select r.* from recurring_expenses r join facilities f on f.id = r.facility_id
     where f.code = $1 order by r.created_at asc`,
    [facilityCode]
  );
  return rows.map(mapRecurring);
}

export async function addRecurringExpense(facilityCode, data = {}) {
  const title = String(data.title || '').trim();
  if (!title) throw new Error('اسم المصروف المتكرر مطلوب');
  const amount = Number(data.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('قيمة المصروف لازم تكون أكبر من صفر');
  const day = Math.min(Math.max(Math.floor(Number(data.dayOfMonth || 1)), 1), 28);
  const rows = await sql(
    `insert into recurring_expenses (facility_id, title, category, amount, paid_by, day_of_month)
     values ((select id from facilities where code = $1), $2, $3, $4, $5, $6)
     returning *`,
    [facilityCode, title, data.category || 'إيجار', amount, data.paidBy || '', day]
  );
  return mapRecurring(rows[0]);
}

export async function updateRecurringExpense(facilityCode, id, data = {}) {
  const rows = await sql(
    `update recurring_expenses r set
       title = coalesce($3, r.title),
       amount = coalesce($4, r.amount),
       category = coalesce($5, r.category),
       day_of_month = coalesce($6, r.day_of_month),
       active = coalesce($7, r.active),
       updated_at = now()
     from facilities f
     where r.facility_id = f.id and f.code = $1 and r.id = $2::uuid
     returning r.*`,
    [facilityCode, id,
     data.title ? String(data.title) : null,
     data.amount === undefined ? null : Number(data.amount),
     data.category ? String(data.category) : null,
     data.dayOfMonth === undefined ? null : Math.min(Math.max(Math.floor(Number(data.dayOfMonth)), 1), 28),
     data.active === undefined ? null : data.active === true]
  );
  if (!rows.length) throw new Error('المصروف المتكرر غير موجود');
  return mapRecurring(rows[0]);
}

// Writes this month's voucher for every active template whose day has come.
// Idempotent: the unique index on (template, month) makes a second run a no-op,
// so it is safe to call on every page load and from a cron.
export async function runRecurringExpenses(facilityCode, asOf = new Date()) {
  const facilityId = await facilityIdFor(facilityCode);
  if (!facilityId) throw new Error('الفرع مطلوب');
  // Which month and which day of it: the gym's own calendar day in Cairo, not
  // the UTC one. Rent due on the 1st was being posted on the last day of the
  // previous month whenever the generator ran between midnight and 02:00.
  const clock = (await sql(
    `select to_char(d, 'YYYY-MM-DD') as day,
            extract(day from d)::int as dom,
            to_char(date_trunc('month', d), 'YYYY-MM-DD') as month
     from (select ($1::timestamptz at time zone 'Africa/Cairo')::date as d) t`,
    [asOf instanceof Date ? asOf.toISOString() : String(asOf)]
  ))[0] || {};
  const monthKey = clock.month;
  const dueDay = Number(clock.dom || 1);
  if (!monthKey) throw new Error('تعذر تحديد شهر المصروف المتكرر');
  const templates = await sql(
    `select * from recurring_expenses where facility_id = $1 and active = true and day_of_month <= $2`,
    [facilityId, dueDay]
  );
  const created = [];
  for (const t of templates) {
    const dayOfMonth = Math.min(Number(t.day_of_month || 1), 28);
    const spentOn = `${monthKey.slice(0, 8)}${String(dayOfMonth).padStart(2, '0')}`;
    const numRow = await sql(
      `select next_doc_number($1, 'expense', extract(year from $2::date)::int) as n`,
      [facilityId, monthKey]
    );
    const code = `EXP-${monthKey.slice(0, 4)}-${String(numRow[0].n).padStart(5, '0')}`;
    const rows = await sql(
      `insert into expenses (code, facility_id, title, category, paid_by, notes, amount, spent_on, recurring, recurring_template_id, period_month)
       values ($1,$2,$3,$4,$5,$6,$7,$8::date,'true',$9,$10::date)
       on conflict (recurring_template_id, period_month) where recurring_template_id is not null do nothing
       returning code, title, amount, spent_on`,
      [code, facilityId, t.title, t.category, t.paid_by || '', 'اتولدت تلقائيًا من مصروف متكرر', Number(t.amount), spentOn, t.id, monthKey]
    );
    if (rows.length) {
      created.push({ code: rows[0].code, title: rows[0].title, amount: Number(rows[0].amount), spentOn: isoDate(rows[0].spent_on) });
      await sql('update recurring_expenses set last_generated_month = $2::date, updated_at = now() where id = $1', [t.id, monthKey]);
    }
  }
  return created;
}
