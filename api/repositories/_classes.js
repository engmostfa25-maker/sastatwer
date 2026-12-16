// Gym classes and the seats booked in them, in Postgres.
//
// They used to live in the JSON blob, which is rewritten whole on every change:
// two members booking the last two seats at the same moment could lose one of
// the bookings, and a redeploy could take the schedule with it. A seat is a
// row here, and the database refuses a second seat for the same member.
import { sql } from '../db.js';

const mapClass = (r) => ({
  id: r.code,
  code: r.code,
  title: r.title,
  trainerName: r.trainer_name || '',
  days: r.days || '',
  time: r.time_label || '',
  capacity: Number(r.capacity || 0),
  bookedCount: Number(r.booked_count || 0),
  price: Number(r.price || 0),
  intensity: r.intensity || '',
  location: r.location || '',
  facilityId: r.facility_code || null,
  createdAt: r.created_at
});

function classCode() {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return `CLS-${out}`;
}

async function facilityIdOf(facilityCode) {
  const rows = await sql('select id from facilities where code = $1', [String(facilityCode || '')]);
  return rows.length ? rows[0].id : null;
}

export async function listClasses(facilityCode) {
  const rows = await sql(
    `select c.*, f.code as facility_code
       from classes c join facilities f on f.id = c.facility_id
      where f.code = $1
      order by c.created_at desc
      limit 300`,
    [String(facilityCode || '')]
  );
  return rows.map(mapClass);
}

export async function addClass({ facilityCode, title, trainerName, days, time, capacity, price, intensity, location }) {
  const facilityId = await facilityIdOf(facilityCode);
  if (!facilityId) throw new Error('الفرع غير موجود');
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) throw new Error('اسم الحصة مطلوب');
  const cap = Number(capacity);
  if (!Number.isFinite(cap) || cap <= 0) throw new Error('عدد المقاعد لازم يكون أكبر من صفر');
  const rows = await sql(
    `insert into classes (code, facility_id, title, trainer_name, days, time_label, capacity, booked_count, price, intensity, location)
     values ($1,$2,$3,$4,$5,$6,$7,0,$8,$9,$10)
     returning *, $11::text as facility_code`,
    [classCode(), facilityId, cleanTitle, String(trainerName || '').trim() || null,
     String(days || '').trim() || null, String(time || '').trim() || null, Math.floor(cap),
     Number(price) > 0 ? Number(price) : 0, String(intensity || '').trim() || null,
     String(location || '').trim() || null, String(facilityCode)]
  );
  return mapClass(rows[0]);
}

export async function deleteClassRow(facilityCode, classCodeValue) {
  const facilityId = await facilityIdOf(facilityCode);
  if (!facilityId) throw new Error('الفرع غير موجود');
  const rows = await sql(
    'delete from classes where facility_id = $1 and (code = $2 or id::text = $2) returning code',
    [facilityId, String(classCodeValue || '')]
  );
  return rows.length > 0;
}

// A seat is taken in one statement, so two people tapping at the same moment
// cannot both take the last place: the capacity check and the insert are one
// transaction in the database, not a read followed by a write in the app.
export async function bookClassSeat({ facilityCode, classCodeValue, memberCode, memberName, phone }) {
  const facilityId = await facilityIdOf(facilityCode);
  if (!facilityId) throw new Error('الفرع غير موجود');
  const memberRows = await sql('select id, name from members where facility_id = $1 and (code = $2 or username = $2 or id::text = $2)',
    [facilityId, String(memberCode || '')]);
  if (!memberRows.length) throw new Error('العضو مش موجود في صالتك');
  const member = memberRows[0];
  const rows = await sql(
    `with target as (
       select id, capacity, booked_count, title, trainer_name, time_label, days
         from classes
        where facility_id = $1 and (code = $2 or id::text = $2)
        for update
     ), ins as (
       insert into class_bookings (code, class_id, member_id, member_name, phone, facility_id, status)
       select 'BKG-' || substr(md5(random()::text), 1, 8), target.id, $3::uuid, $4, $5, $1, 'confirmed'
         from target where target.booked_count < target.capacity
       returning class_id
     ), bump as (
       update classes c set booked_count = c.booked_count + 1
         from ins where c.id = ins.class_id
       returning c.id, c.title, c.trainer_name, c.time_label, c.days, c.booked_count, c.capacity
     )
     select * from bump`,
    [facilityId, String(classCodeValue || ''), member.id, String(memberName || member.name || ''),
     String(phone || '').slice(0, 20) || null]
  ).catch((err) => {
    // The database holds one seat per member per class. Its own message names a
    // constraint, so the person at the counter gets a sentence instead.
    if (err && err.code === '23505') throw new Error('المقعد محجوز لك بالفعل في الحصة دي');
    throw err;
  });
  if (!rows.length) {
    // Either the class is gone or the seat went to someone else a moment ago.
    const still = await sql('select capacity, booked_count from classes where facility_id = $1 and (code = $2 or id::text = $2)',
      [facilityId, String(classCodeValue || '')]);
    if (!still.length) throw new Error('الحصة غير موجودة');
    throw new Error('الحصة مكتملة — مفيش مقاعد فاضية');
  }
  const r = rows[0];
  return {
    classId: String(classCodeValue),
    classTitle: r.title,
    trainerName: r.trainer_name || '',
    time: r.time_label || '',
    days: r.days || '',
    memberName: String(memberName || member.name || ''),
    seatsLeft: Number(r.capacity) - Number(r.booked_count)
  };
}

export async function cancelClassSeat({ facilityCode, classCodeValue, memberCode, bookingCode }) {
  const facilityId = await facilityIdOf(facilityCode);
  if (!facilityId) throw new Error('الفرع غير موجود');
  const rows = await sql(
    `with gone as (
       update class_bookings b set status = 'cancelled'
        where b.facility_id = $1
          and b.status <> 'cancelled'
          and ($4::text is null or b.code = $4 or b.id::text = $4)
          and ($3::text is null or b.member_id = (select id from members where facility_id = $1 and (code = $3 or username = $3)))
          and ($2::text is null or b.class_id = (select id from classes where facility_id = $1 and (code = $2 or id::text = $2)))
       returning b.class_id
     ), back as (
       update classes c set booked_count = greatest(0, c.booked_count - 1)
         from gone where c.id = gone.class_id
       returning c.id
     )
     select count(*)::int as released from back`,
    [facilityId, classCodeValue || null, memberCode || null, bookingCode || null]
  );
  return Number(rows[0].released) > 0;
}

export async function listClassBookings(facilityCode, memberCode = null) {
  const facilityId = await facilityIdOf(facilityCode);
  if (!facilityId) return [];
  const rows = await sql(
    `select b.code, b.status, b.booked_at, b.member_name, c.code as class_code, c.title, c.time_label, c.days,
            m.code as member_code
       from class_bookings b
       join classes c on c.id = b.class_id
       left join members m on m.id = b.member_id
      where b.facility_id = $1 and ($2::text is null or m.code = $2 or m.username = $2)
      order by b.booked_at desc limit 200`,
    [facilityId, memberCode]
  );
  return rows.map((r) => ({
    id: r.code,
    classId: r.class_code,
    classTitle: r.title,
    time: r.time_label || '',
    days: r.days || '',
    memberCode: r.member_code || null,
    memberName: r.member_name || '',
    status: r.status,
    bookedAt: r.booked_at
  }));
}
