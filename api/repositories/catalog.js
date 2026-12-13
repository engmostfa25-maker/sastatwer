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

export async function addEmployee(facilityCode, data = {}) {
  const facilityId = await facilityIdFor(facilityCode);
  if (!facilityId) throw new Error('الفرع مطلوب لإضافة موظف');
  const codes = (await sql('select code from employees')).map((r) => r.code);
  const code = nextCode('EMP', codes);
  const rows = await sql(
    `insert into employees (code, facility_id, name, phone, role, shift, salary, permission, status)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning code`,
    [code, facilityId, String(data.name || '').trim(), data.phone || null, data.role || null,
     data.shift || null, Number(data.salary) || 0, data.permission || null,
     data.status || 'على رأس العمل']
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
       updated_at = now()
     where code = $1 returning code`,
    [String(code), data.name || '', data.phone || '', data.role || '', data.shift || '',
     data.salary === undefined || data.salary === null || data.salary === '' ? null : Number(data.salary),
     data.permission || '', data.status || '']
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
