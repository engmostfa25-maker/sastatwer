// Staff and exercise library. Both screens existed in the console with no
// server behind them; these are the rows they read.
import { sql, isoDate } from '../db.js';

const mapEmployee = (r) => ({
  id: r.code,
  name: r.name || '',
  phone: r.phone || '',
  role: r.role || '',
  shift: r.shift || '',
  salary: Number(r.salary || 0),
  workDaysPerWeek: r.work_days_per_week === null || r.work_days_per_week === undefined ? null : Number(r.work_days_per_week),
  absenceDeductionPerDay: r.absence_deduction_per_day === null || r.absence_deduction_per_day === undefined ? null : Number(r.absence_deduction_per_day),
  lateDeductionPerHour: r.late_deduction_per_hour === null || r.late_deduction_per_hour === undefined ? null : Number(r.late_deduction_per_hour),
  shiftStart: r.shift_start || null,
  shiftEnd: r.shift_end || null,
  permission: r.permission || '',
  status: r.status || 'على رأس العمل',
  facilityId: r.facility_code || null,
  facilityName: r.facility_name || null,
  createdAt: isoDate(r.created_at)
});

const mapExercise = (r) => ({
  id: r.code,
  name: r.name || '',
  targetMuscle: r.target_muscle || '',
  level: r.level || '',
  equipment: r.equipment || '',
  setsReps: r.sets_reps || '',
  notes: r.notes || '',
  facilityId: r.facility_code || null,
  createdAt: isoDate(r.created_at)
});

// A staff row or an exercise belongs to one facility. A facility user is
// already scoped to theirs; the superadmin has to say which one, and with a
// single facility on the platform that is not a question worth asking.
async function facilityIdFor(code) {
  if (code && code !== 'ALL') {
    const rows = await sql('select id from facilities where code = $1 limit 1', [code]);
    return rows.length ? rows[0].id : null;
  }
  const all = await sql('select id from facilities order by created_at asc limit 2');
  return all.length === 1 ? all[0].id : null;
}

function nextCode(prefix, existing) {
  const max = existing
    .map((c) => String(c || '').match(new RegExp('^' + prefix + '-(\\d+)$')))
    .filter(Boolean)
    .map((m) => parseInt(m[1], 10))
    .reduce((a, b) => Math.max(a, b), 0);
  return `${prefix}-${String(max + 1).padStart(3, '0')}`;
}

// ---- employees ----
export async function listEmployees(facilityCode) {
  const scoped = facilityCode && facilityCode !== 'ALL';
  const rows = await sql(
    `select e.*, f.code as facility_code, f.name as facility_name
     from employees e join facilities f on f.id = e.facility_id
     where ($1::text is null or f.code = $1)
     order by e.created_at asc`,
    [scoped ? facilityCode : null]
  );
  return rows.map(mapEmployee);
}

// The three numbers the payroll needs to deduct anything at all. A missing rate
// stays null on purpose: the payslip then says «غير متاح» instead of inventing a
// deduction. Days must be a whole week (1-7), money must not be negative.
function employeeRates(data = {}) {
  const days = data.workDaysPerWeek === undefined || data.workDaysPerWeek === null || data.workDaysPerWeek === ''
    ? null : Number(data.workDaysPerWeek);
  if (days !== null && (!Number.isInteger(days) || days < 1 || days > 7)) {
    throw new Error('أيام العمل بالأسبوع لازم تكون رقم صحيح من 1 إلى 7');
  }
  const money = (raw, label) => {
    if (raw === undefined || raw === null || raw === '') return null;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0) throw new Error(`${label} لازم يكون رقم صفر أو أكبر`);
    return value;
  };
  const clock = (raw, label) => {
    if (raw === undefined || raw === null || raw === '') return null;
    const text = String(raw).trim();
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(text)) throw new Error(`${label} لازم يكون بالشكل HH:MM (مثال 09:00)`);
    return text;
  };
  return {
    days,
    absence: money(data.absenceDeductionPerDay, 'خصم يوم الغياب'),
    late: money(data.lateDeductionPerHour, 'خصم ساعة التأخير'),
    shiftStart: clock(data.shiftStart, 'بداية الشيفت'),
    shiftEnd: clock(data.shiftEnd, 'نهاية الشيفت'),
  };
}

export async function addEmployee(facilityCode, data = {}) {
  const facilityId = await facilityIdFor(facilityCode);
  if (!facilityId) throw new Error('الفرع مطلوب لإضافة موظف');
  const codes = (await sql('select code from employees')).map((r) => r.code);
  const code = nextCode('EMP', codes);
  const rates = employeeRates(data);
  const rows = await sql(
    `insert into employees (code, facility_id, name, phone, role, shift, salary, permission, status,
                            work_days_per_week, absence_deduction_per_day, late_deduction_per_hour,
                            shift_start, shift_end)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::time,$14::time) returning code`,
    [code, facilityId, String(data.name || '').trim(), data.phone || null, data.role || null,
     data.shift || null, Number(data.salary) || 0, data.permission || null,
     data.status || 'على رأس العمل', rates.days, rates.absence, rates.late,
     rates.shiftStart, rates.shiftEnd]
  );
  return (await listEmployees(facilityCode)).find((e) => e.id === rows[0].code) || null;
}

export async function updateEmployee(code, data = {}) {
  const rows = await sql(
    `update employees set
       name = coalesce(nullif($2,''), name),
       phone = coalesce(nullif($3,''), phone),
       role = coalesce(nullif($4,''), role),
       shift = coalesce(nullif($5,''), shift),
       salary = coalesce($6, salary),
       permission = coalesce(nullif($7,''), permission),
       status = coalesce(nullif($8,''), status),
       work_days_per_week = coalesce($9, work_days_per_week),
       absence_deduction_per_day = coalesce($10, absence_deduction_per_day),
       late_deduction_per_hour = coalesce($11, late_deduction_per_hour),
       shift_start = coalesce($12::time, shift_start),
       shift_end = coalesce($13::time, shift_end),
       updated_at = now()
     where code = $1 returning code`,
    [String(code), data.name || '', data.phone || '', data.role || '', data.shift || '',
     data.salary === undefined || data.salary === null || data.salary === '' ? null : Number(data.salary),
     data.permission || '', data.status || '',
     employeeRates(data).days, employeeRates(data).absence, employeeRates(data).late,
     employeeRates(data).shiftStart, employeeRates(data).shiftEnd]
  );
  if (!rows.length) return null;
  const all = await listEmployees('ALL');
  return all.find((e) => e.id === rows[0].code) || null;
}

export async function deleteEmployee(code) {
  const rows = await sql('delete from employees where code = $1 returning code', [String(code)]);
  return rows.length > 0;
}

// ---- exercises ----
export async function listExercises(facilityCode) {
  const scoped = facilityCode && facilityCode !== 'ALL';
  const rows = await sql(
    `select x.*, f.code as facility_code
     from exercises x join facilities f on f.id = x.facility_id
     where ($1::text is null or f.code = $1)
     order by x.created_at asc`,
    [scoped ? facilityCode : null]
  );
  return rows.map(mapExercise);
}

export async function addExercise(facilityCode, data = {}) {
  const facilityId = await facilityIdFor(facilityCode);
  if (!facilityId) throw new Error('الفرع مطلوب لإضافة تمرين');
  const codes = (await sql('select code from exercises')).map((r) => r.code);
  const code = nextCode('EX', codes);
  const rows = await sql(
    `insert into exercises (code, facility_id, name, target_muscle, level, equipment, sets_reps, notes)
     values ($1,$2,$3,$4,$5,$6,$7,$8) returning code`,
    [code, facilityId, String(data.name || '').trim(), data.targetMuscle || null, data.level || null,
     data.equipment || null, data.setsReps || null, data.notes || null]
  );
  return (await listExercises(facilityCode)).find((x) => x.id === rows[0].code) || null;
}

export async function updateExercise(code, data = {}) {
  const rows = await sql(
    `update exercises set
       name = coalesce(nullif($2,''), name),
       target_muscle = coalesce(nullif($3,''), target_muscle),
       level = coalesce(nullif($4,''), level),
       equipment = coalesce(nullif($5,''), equipment),
       sets_reps = coalesce(nullif($6,''), sets_reps),
       notes = coalesce(nullif($7,''), notes),
       updated_at = now()
     where code = $1 returning code`,
    [String(code), data.name || '', data.targetMuscle || '', data.level || '',
     data.equipment || '', data.setsReps || '', data.notes || '']
  );
  if (!rows.length) return null;
  const all = await listExercises('ALL');
  return all.find((x) => x.id === rows[0].code) || null;
}

export async function deleteExercise(code) {
  const rows = await sql('delete from exercises where code = $1 returning code', [String(code)]);
  return rows.length > 0;
}
