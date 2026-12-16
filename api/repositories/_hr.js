// Employee attendance. One row per employee per day, written from the front desk
// (or from the employee's own phone once the mobile app ships), so the same
// (employee, day) is updated rather than duplicated. Lateness is only reported
// when the employee actually has a shift start on file; with no shift start the
// number is null and the screen says غير متاح instead of inventing one.
import { randomBytes } from 'crypto';
import { sql, isoDate } from '../db.js';

const minutesBetween = (a, b) => {
  const ms = new Date(b).getTime() - new Date(a).getTime();
  if (!Number.isFinite(ms) || ms <= 0) return 0;
  return Math.round(ms / 60000);
};

const mapRow = (r) => ({
  id: r.id,
  employeeId: r.employee_code,
  employeeName: r.employee_name,
  employeeRole: r.employee_role || '',
  day: isoDate(r.day),
  checkIn: r.check_in || null,
  checkOut: r.check_out || null,
  lateMinutes: r.late_minutes === null || r.late_minutes === undefined ? null : Number(r.late_minutes),
  overtimeMinutes: Number(r.overtime_minutes || 0),
  workedMinutes: r.check_in && r.check_out ? minutesBetween(r.check_in, r.check_out) : null,
  shiftStart: r.shift_start || null,
  shiftEnd: r.shift_end || null,
  note: r.note || '',
  shiftCode: r.shift_code || null
});

export async function listAttendance({ facilityCode, day = null, from = null, to = null }) {
  const rows = await sql(
    `select a.*, e.code as employee_code, e.name as employee_name, e.role as employee_role,
            to_char(e.shift_start, 'HH24:MI') as shift_start, to_char(e.shift_end, 'HH24:MI') as shift_end,
            s.code as shift_code
     from employee_attendance a
     join employees e on e.id = a.employee_id
     left join cash_shifts s on s.id = a.shift_id
     where a.facility_id = (select id from facilities where code = $1)
       and ($2::date is null or a.day = $2::date)
       and ($3::date is null or a.day >= $3::date)
       and ($4::date is null or a.day <= $4::date)
     order by a.day desc, e.name asc`,
    [facilityCode, day, from, to]
  );
  return rows.map(mapRow);
}

// action: 'in' records the arrival, 'out' records the departure. Both are
// idempotent per (employee, day) because they are updates, not inserts, and the
// route guards them with the same idempotency key the offline queue uses.
export async function punchAttendance({ facilityCode, employeeCode, action, at = null, note = null, deviceId = null }) {
  const act = action === 'out' ? 'out' : 'in';
  const when = at || new Date().toISOString();
  const rows = await sql(
    `with emp as (
       select e.id, e.facility_id, e.shift_start, coalesce(f.timezone, 'Africa/Cairo') as tz
       from employees e join facilities f on f.id = e.facility_id
       where e.code = $2 and e.facility_id = (select id from facilities where code = $1)
     ), open_shift as (
       select s.id from cash_shifts s, emp
       where s.facility_id = emp.facility_id and s.closed_at is null
       order by s.opened_at desc nulls last limit 1
     ), upsert as (
       insert into employee_attendance (facility_id, employee_id, day, check_in, check_out, late_minutes, note, device_id, shift_id)
       select emp.facility_id, emp.id, ($3::timestamptz)::date,
              case when $4 = 'in' then $3::timestamptz else null end,
              case when $4 = 'out' then $3::timestamptz else null end,
              case when $4 = 'in' and emp.shift_start is not null
                   then greatest(0, floor(extract(epoch from ((($3::timestamptz) at time zone emp.tz)::time - emp.shift_start)) / 60)::int)
                   else null end,
              $5, $6, (select id from open_shift)
       from emp
       on conflict (employee_id, day) do update set
         check_in = coalesce(employee_attendance.check_in, excluded.check_in),
         check_out = case when $4 = 'out' then excluded.check_out else employee_attendance.check_out end,
         late_minutes = coalesce(employee_attendance.late_minutes, excluded.late_minutes),
         note = coalesce(excluded.note, employee_attendance.note),
         device_id = coalesce(excluded.device_id, employee_attendance.device_id),
         shift_id = coalesce(employee_attendance.shift_id, excluded.shift_id),
         updated_at = now()
       returning *
     )
     select u.*, e.code as employee_code, e.name as employee_name, e.role as employee_role,
            to_char(e.shift_start, 'HH24:MI') as shift_start, to_char(e.shift_end, 'HH24:MI') as shift_end,
            s.code as shift_code
     from upsert u join employees e on e.id = u.employee_id
     left join cash_shifts s on s.id = u.shift_id`,
    [facilityCode, employeeCode, when, act, note ? String(note).slice(0, 200) : null, deviceId || null]
  );
  if (!rows.length) throw new Error('الموظف غير موجود في هذه الصالة');
  return mapRow(rows[0]);
}

// Attendance for a month, per employee, for payroll: days present, minutes late,
// and days the shift start is missing so the screen can say so honestly.
export async function attendanceSummary({ facilityCode, from, to }) {
  const rows = await sql(
    `select e.code as employee_code, e.name as employee_name, e.salary,
            count(a.id) filter (where a.check_in is not null) as days_present,
            coalesce(sum(a.late_minutes) filter (where a.late_minutes is not null), 0) as late_minutes,
            count(a.id) filter (where a.check_in is not null and a.late_minutes is null) as days_without_shift_start
     from employees e
     left join employee_attendance a
       on a.employee_id = e.id and a.day between $2::date and $3::date
     where e.facility_id = (select id from facilities where code = $1)
     group by e.code, e.name, e.salary
     order by e.name asc`,
    [facilityCode, from, to]
  );
  return rows.map((r) => ({
    employeeId: r.employee_code,
    employeeName: r.employee_name,
    salary: r.salary === null || r.salary === undefined ? null : Number(r.salary),
    daysPresent: Number(r.days_present || 0),
    lateMinutes: Number(r.late_minutes || 0),
    daysWithoutShiftStart: Number(r.days_without_shift_start || 0)
  }));
}

// ---------------------------------------------------------------------------
// Gate check-ins
// ---------------------------------------------------------------------------
// One check-in per member per calendar day, enforced by the database
// (unique (member_id, day)), not by a check in the route: two scans racing at
// the same second both reach the insert and only one can win. The day is the
// gym's own day (Africa/Cairo), so 23:59 and 00:01 are different days.
export async function recordGateCheckin({ facilityCode, memberCode, memberName, gate, allowed = true, reason = null, at = null }) {
  const when = at || new Date().toISOString();
  const rows = await sql(
    `with fac as (select id from facilities where code = $1), ins as (
       insert into checkins (code, facility_id, member_id, member_name, gate, status, reason, occurred_at, day)
       select 'CHK-' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISSMS') || '-' || substr(md5(random()::text), 1, 4),
              fac.id, (select m.id from members m where m.code = $2 or m.username = $2 limit 1), $3, $4, $5, $6, $7::timestamptz,
              (($7::timestamptz) at time zone 'Africa/Cairo')::date
       from fac
       on conflict (member_id, day) where member_id is not null do nothing
       returning *
     )
     select * from (
       select *, true as fresh from ins
       union all
       select c.*, false as fresh from checkins c
       where c.member_id = (select m.id from members m where m.code = $2 or m.username = $2 limit 1)
         and c.day = (($7::timestamptz) at time zone 'Africa/Cairo')::date
     ) pick
     order by fresh desc
     limit 1`,
    [facilityCode, memberCode, memberName || '', gate || 'بوابة 1 - الدخول الرئيسي',
     allowed ? 'allowed' : 'rejected', reason, when]
  );
  if (!rows.length) return null;
  const r = rows[0];
  return {
    fresh: r.fresh === true,
    id: r.id,
    memberId: r.member_id,
    memberName: r.member_name,
    gate: r.gate,
    status: r.status,
    reason: r.reason || '',
    at: r.occurred_at,
    day: isoDate(r.day)
  };
}

// Calendar days left on the subscription. Never derived from attendance: a
// member who never walks in still loses a day, a member who comes daily loses
// exactly the same one day.
export function daysLeftFrom(endDate, today = new Date()) {
  if (!endDate) return null;
  const end = new Date(String(endDate).slice(0, 10) + 'T00:00:00Z');
  const now = new Date(today.toISOString().slice(0, 10) + 'T00:00:00Z');
  return Math.round((end.getTime() - now.getTime()) / 86400000);
}

// ---------------------------------------------------------------------------
// Payroll
// ---------------------------------------------------------------------------
// A run is one month per facility. Lines come from the employee file plus the
// attendance already recorded; the money is arithmetic on numbers the gym
// itself entered. When an employee has no late-deduction rate on file the line
// says so instead of inventing a deduction.
export async function listPayrollRuns({ facilityCode }) {
  const rows = await sql(
    `select r.*, to_char(r.month, 'YYYY-MM') as month_label
     from payroll_runs r join facilities f on f.id = r.facility_id
     where f.code = $1 order by r.month desc`,
    [facilityCode]
  );
  return rows.map((r) => ({
    id: r.id,
    code: r.code || null,
    month: r.month_label,
    status: r.status,
    totalBase: Number(r.total_base || 0),
    totalDeductions: Number(r.total_deductions || 0),
    totalBonus: Number(r.total_bonus || 0),
    totalNet: Number(r.total_net || 0),
    note: r.note || '',
    paidAt: r.paid_at ? new Date(r.paid_at).toISOString() : null,
    createdAt: r.created_at
  }));
}

export async function getPayrollRun({ facilityCode, runId }) {
  const runs = await sql(
    `select r.*, to_char(r.month, 'YYYY-MM') as month_label
     from payroll_runs r join facilities f on f.id = r.facility_id
     where f.code = $1 and r.id = $2::uuid`,
    [facilityCode, runId]
  );
  if (!runs.length) return null;
  const r = runs[0];
  const lines = await sql(
    `select l.*, e.code as employee_code from payroll_lines l
     join employees e on e.id = l.employee_id
     where l.run_id = $1 order by l.employee_name asc`,
    [runId]
  );
  return {
    id: r.id,
    code: r.code || null,
    month: r.month_label,
    status: r.status,
    totalBase: Number(r.total_base || 0),
    totalDeductions: Number(r.total_deductions || 0),
    totalBonus: Number(r.total_bonus || 0),
    totalNet: Number(r.total_net || 0),
    note: r.note || '',
    lines: lines.map((l) => ({
      employeeId: l.employee_code,
      employeeName: l.employee_name,
      baseSalary: Number(l.base_salary || 0),
      daysPresent: Number(l.days_present || 0),
      lateMinutes: Number(l.late_minutes || 0),
      deduction: Number(l.deduction || 0),
      absenceDays: l.absence_days === null || l.absence_days === undefined ? null : Number(l.absence_days),
      absenceDeduction: Number(l.absence_deduction || 0),
      absenceUnknown: l.absence_unknown === true,
      bonus: Number(l.bonus || 0),
      net: Number(l.net || 0),
      rateMissing: l.rate_missing === true,
      note: l.note || ''
    }))
  };
}

// Build (or rebuild while still a draft) the month's run from the employee file
// and the attendance rows. Net = base - deduction + bonus, all in the database.
export async function buildPayrollRun({ facilityCode, month }) {
  const monthStart = String(month || '').slice(0, 7) + '-01';
  if (!/^\d{4}-\d{2}-01$/.test(monthStart)) throw new Error('الشهر مطلوب بصيغة YYYY-MM');
  const run = (await sql(
    `insert into payroll_runs (facility_id, month, code)
     values ((select id from facilities where code = $1), $2::date,
             'PAY-' || extract(year from $2::date)::int || '-' ||
             lpad(next_doc_number((select id from facilities where code = $1), 'payroll',
                                  extract(year from $2::date)::int)::text, 5, '0'))
     on conflict (facility_id, month) do update set updated_at = now()
     returning id, status, code`,
    [facilityCode, monthStart]
  ))[0];
  if (!run) throw new Error('تعذر إنشاء مسير الرواتب');
  if (run.status !== 'draft') throw new Error('المسير معتمد أو مدفوع، مش بيتعاد بناؤه');
  await sql(
    `delete from payroll_lines where run_id = $1`,
    [run.id]
  );
  // Salary = base − late deduction − absence deduction. The absence side is only
  // computed when the facility told us how many days a week this employee is
  // expected and what a day costs; otherwise the line says the rate is missing
  // instead of inventing a deduction.
  await sql(
    `insert into payroll_lines (run_id, employee_id, employee_name, base_salary, days_present, late_minutes,
                                absence_days, absence_deduction, absence_unknown, deduction, bonus, net, rate_missing)
     select $1, e.id, e.name, coalesce(e.salary, 0),
            coalesce(a.days_present, 0), coalesce(a.late_minutes, 0),
            calc.absence_days, calc.absence_deduction, calc.absence_unknown,
            calc.late_deduction + calc.absence_deduction, 0,
            coalesce(e.salary, 0) - calc.late_deduction - calc.absence_deduction,
            calc.absence_unknown or (e.late_deduction_per_hour is null and coalesce(a.late_minutes, 0) > 0)
     from employees e
     left join (
       select employee_id,
              count(*) filter (where check_in is not null) as days_present,
              coalesce(sum(late_minutes), 0) as late_minutes
       from employee_attendance
       where day >= $2::date and day < ($2::date + interval '1 month')
       group by employee_id
     ) a on a.employee_id = e.id
     cross join lateral (
       select
         case when e.work_days_per_week is null then null
              else greatest(0, (round(e.work_days_per_week * (least(($2::date + interval '1 month - 1 day')::date, local_today()) - $2::date + 1)::numeric / 7)::int) - coalesce(a.days_present, 0)) end as absence_days,
         case when e.work_days_per_week is null or e.absence_deduction_per_day is null then 0
              else round(greatest(0, (round(e.work_days_per_week * (least(($2::date + interval '1 month - 1 day')::date, local_today()) - $2::date + 1)::numeric / 7)::int) - coalesce(a.days_present, 0)) * e.absence_deduction_per_day, 2) end as absence_deduction,
         (e.work_days_per_week is null or e.absence_deduction_per_day is null) as absence_unknown,
         case when e.late_deduction_per_hour is null then 0
              else round((coalesce(a.late_minutes, 0) / 60.0) * e.late_deduction_per_hour, 2) end as late_deduction
     ) calc
     where e.facility_id = (select id from facilities where code = $3)
       and coalesce(e.status, 'active') <> 'deleted'`,
    [run.id, monthStart, facilityCode]
  );
  await sql(
    `update payroll_runs r set
       total_base = t.base, total_deductions = t.ded, total_bonus = t.bon, total_net = t.net, updated_at = now()
     from (select coalesce(sum(base_salary),0) base, coalesce(sum(deduction),0) ded,
                  coalesce(sum(bonus),0) bon, coalesce(sum(net),0) net
           from payroll_lines where run_id = $1) t
     where r.id = $1`,
    [run.id]
  );
  return getPayrollRun({ facilityCode, runId: run.id });
}

export async function setPayrollStatus({ facilityCode, runId, status }) {
  const allowed = ['draft', 'approved', 'paid'];
  if (!allowed.includes(status)) throw new Error('حالة غير معروفة');
  const rows = await sql(
    `update payroll_runs r set status = $3, paid_at = case when $3 = 'paid' then now() else r.paid_at end, updated_at = now()
     from facilities f
     where r.facility_id = f.id and f.code = $1 and r.id = $2::uuid
     returning r.id`,
    [facilityCode, runId, status]
  );
  if (!rows.length) throw new Error('المسير غير موجود');
  return getPayrollRun({ facilityCode, runId });
}

// What the reports screen subtracts: approved and paid runs count as committed
// salaries for the month, drafts do not.
export async function payrollCommitted({ facilityCode, from, to }) {
  const rows = await sql(
    `select coalesce(sum(r.total_net), 0) as total
     from payroll_runs r join facilities f on f.id = r.facility_id
     where f.code = $1 and r.status in ('approved', 'paid')
       and r.month >= date_trunc('month', $2::date) and r.month <= $3::date`,
    [facilityCode, from, to]
  );
  return Number((rows[0] && rows[0].total) || 0);
}

// The live gate feed. The table is the source of truth, and the query is capped
// and ordered on the indexed time column so a busy door never makes it heavy.
export async function recentCheckins({ facilityCode, limit = 10 }) {
  const rows = await sql(
    `select c.id, c.member_name, c.gate, c.status, c.reason, c.occurred_at, m.code as member_code
     from checkins c
     left join members m on m.id = c.member_id
     where c.facility_id = (select id from facilities where code = $1)
     order by c.occurred_at desc
     limit $2`,
    [facilityCode, Math.min(Math.max(Number(limit) || 10, 1), 50)]
  );
  return rows.map((r) => ({
    id: r.id,
    memberName: r.member_name || 'زائر غير مسجل',
    memberId: r.member_code || '-',
    gate: r.gate || '',
    status: r.status === 'allowed' ? 'مسموح' : 'مرفوض',
    allowed: r.status === 'allowed',
    reason: r.reason || '',
    timestamp: r.occurred_at
  }));
}

// A refused scan is worth keeping, but it must not occupy the member's one row
// for the day: a member whose subscription was expired in the morning and
// renewed in the afternoon still has to be able to walk in. So a refusal is
// recorded with the name and the reason, without the member id that the daily
// unique key is built on.
export async function recordRefusedScan({ facilityCode, memberName, gate, reason }) {
  await sql(
    `insert into checkins (code, facility_id, member_id, member_name, gate, status, reason, occurred_at, day)
     values ('CHK-' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISSMS') || '-' || substr(md5(random()::text), 1, 4),
             (select id from facilities where code = $1), null, $2, $3, 'rejected', $4, now(),
             (now() at time zone 'Africa/Cairo')::date)`,
    [facilityCode, String(memberName || 'زائر غير مسجل').slice(0, 120), gate || 'بوابة 1 - الدخول الرئيسي', reason || null]
  );
}

// ---------------------------------------------------------------------------
// EMPLOYEE LOGINS
// ---------------------------------------------------------------------------
// An employee record is paperwork; a staff account is how the person actually
// gets in. One employee has at most one account, and that account belongs to the
// employee's gym, so the facility guard already covers it.

// The database only accepts these three on a staff login; a trainer has their
// own record in the trainers table, not a staff_users row.
const STAFF_ROLES = new Set(['facility_admin', 'cashier', 'employee', 'coach', 'accountant', 'supervisor']);

// A temporary password the manager reads once and the employee must replace.
export function tempPassword() {
  const alphabet = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const sym = '!@#$%^&*';
  let out = '';
  const bytes = randomBytes(12);
  for (let i = 0; i < 10; i++) out += alphabet[bytes[i] % alphabet.length];
  out += sym[bytes[10] % sym.length];
  out += String(1000 + (bytes[11] * 7) % 9000);
  return out;
}

export function normalizeStaffRole(value) {
  const clean = String(value || '').trim().toLowerCase();
  if (STAFF_ROLES.has(clean)) return clean;
  // A job title typed in Arabic maps onto the account role it behaves like.
  if (/كاشير|استقبال/.test(clean)) return 'cashier';
  if (/مدير|مالك|ادار|إدار/.test(clean)) return 'facility_admin';
  if (/محاسب|حسابات/.test(clean)) return 'accountant';
  if (/مشرف/.test(clean)) return 'supervisor';
  if (/مدرب|كوتش|كابتن/.test(clean)) return 'coach';
  return 'employee';
}

export async function getStaffByUsername(username) {
  const clean = String(username || '').trim().toLowerCase();
  if (!clean) return null;
  const rows = await sql(
    `select s.*, f.code as facility_code, f.name as facility_name, f.status as facility_status,
            e.code as employee_code
       from staff_users s
       left join facilities f on f.id = s.facility_id
       left join employees e on e.id = s.employee_id
      where lower(s.username) = $1 or s.phone = $1 or lower(s.code) = $1 or s.id::text = $1
      limit 1`,
    [clean]
  );
  return rows[0] || null;
}

export async function getStaffById(id) {
  if (!id) return null;
  const rows = await sql(
    `select s.*, f.code as facility_code, f.name as facility_name from staff_users s
       left join facilities f on f.id = s.facility_id where s.id = $1 limit 1`,
    [String(id)]
  );
  return rows[0] || null;
}

// Creates the login for an employee, or returns the existing one untouched.
export async function ensureStaffAccountForEmployee({ employeeCode, username, passwordHash, role, phone, name, permissions, mustChange = true }) {
  const emp = (await sql(
    `select e.id, e.code, e.name, e.phone, e.role, e.status, f.code as facility_code
       from employees e join facilities f on f.id = e.facility_id where e.code = $1 limit 1`,
    [String(employeeCode)]
  ))[0];
  if (!emp) throw new Error('الموظف غير موجود');
  const existing = await sql('select * from staff_users where employee_id = $1 limit 1', [emp.id]);
  if (existing.length) {
    return { created: false, staff: existing[0] };
  }
  const user = String(username || phone || emp.phone || emp.code).trim().toLowerCase();
  if (!user) throw new Error('رقم تليفون أو اسم مستخدم مطلوب لفتح حساب الموظف');
  const taken = await sql('select id from staff_users where lower(username) = $1 limit 1', [user]);
  if (taken.length) throw new Error('اسم المستخدم مستعمل بالفعل لحساب تاني');
  const code = `STF-${emp.code}`.slice(0, 40);
  const rows = await sql(
    `insert into staff_users (code, facility_id, employee_id, name, username, password_hash, role, phone, status,
                              must_change_password, temp_password_set_at, permissions)
     values ($1,(select facility_id from employees where id = $2),$2,$3,$4,$5,$6,$7,'active',$8, case when $8 then now() else null end, $9::jsonb)
     returning *`,
    [code, emp.id, String(name || emp.name || '').trim(), user, passwordHash, normalizeStaffRole(role || emp.role), phone || emp.phone || null,
     Boolean(mustChange), JSON.stringify(Array.isArray(permissions) ? permissions : [])]
  );
  return { created: true, staff: rows[0] };
}

export async function setStaffPassword(staffId, passwordHash, { mustChange = false } = {}) {
  const rows = await sql(
    `update staff_users
        set password_hash = $2, must_change_password = $3,
            temp_password_set_at = case when $3 then now() else temp_password_set_at end,
            password_rotated_at = now(), session_epoch = session_epoch + 1, updated_at = now()
      where id = $1 returning id, username, role, facility_id, must_change_password`,
    [String(staffId), passwordHash, Boolean(mustChange)]
  );
  return rows[0] || null;
}

export async function markStaffLogin(staffId) {
  await sql('update staff_users set last_login_at = now() where id = $1', [String(staffId)]).catch(() => {});
}

export async function setStaffStatus(codeOrId, status) {
  const clean = String(status || '').trim();
  // The table stores active/disabled; the screens may say "suspended".
  const target = ['suspended', 'disabled', 'off', 'stopped'].includes(clean) ? 'disabled'
    : (clean === 'active' ? 'active' : null);
  if (!target) throw new Error('حالة غير معروفة');
  const rows = await sql(
    `update staff_users set status = $2, updated_at = now()
      where code = $1 or id::text = $1 or lower(username) = lower($1) returning id, code, username, status`,
    [String(codeOrId), target]
  );
  return rows[0] || null;
}

export async function listStaffAccounts(facilityCode) {
  const rows = await sql(
    `select s.code, s.username, s.name, s.role, s.status, s.must_change_password, s.last_login_at, s.permissions,
            s.employee_id, e.code as employee_code, e.role as employee_role
       from staff_users s
       join facilities f on f.id = s.facility_id
       left join employees e on e.id = s.employee_id
      where ($1::text is null or f.code = $1)
      order by s.created_at desc`,
    [facilityCode || null]
  );
  return rows.map((r) => ({
    code: r.code, username: r.username, name: r.name, role: r.role, status: r.status,
    permissions: Array.isArray(r.permissions) ? r.permissions : [],
    mustChangePassword: r.must_change_password, lastLoginAt: r.last_login_at,
    employeeCode: r.employee_code || null, employeeRole: r.employee_role || null
  }));
}
