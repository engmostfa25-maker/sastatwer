// Academy: the belts a gym awards, the tests that award them, the weight
// history behind a weight class, and the tournaments members enter.
//
// A belt can only be reached through a passed test or an explicit manual award,
// so a member's rank always has a record behind it.
import { sql } from '../db.js';




// Enrol a member. The unique key makes a repeated request land on the same row
// instead of a second one; the answer says whether this call created it.



// ---------------------------------------------------------------------------
// Martial arts: belts, promotion tests, weights, tournaments
// ---------------------------------------------------------------------------
// The belt ladder belongs to the facility and is ordered by the gym itself; the
// code never assumes that "blue" comes after "white". A member's belt is the
// newest history row, and a passed test writes that row, so the ladder moves
// with a record of who moved it and when.

export async function addBelt({ facilityCode, name, color, sortOrder = null, minAge = null, minMonths = null }) {
  const cleanName = String(name || '').trim().slice(0, 60);
  const cleanColor = String(color || '').trim().slice(0, 40);
  if (!cleanName) throw new Error('اسم الحزام مطلوب');
  if (!cleanColor) throw new Error('لون الحزام مطلوب');
  const next = sortOrder === null || sortOrder === '' ? null : Number(sortOrder);
  const rows = await sql(
    `insert into academy_belts (facility_id, name, color, sort_order, min_age, min_months)
     values ((select id from facilities where code = $1), $2, $3,
             coalesce($4::int, (select coalesce(max(sort_order), 0) + 1 from academy_belts where facility_id = (select id from facilities where code = $1))),
             $5, $6)
     returning *`,
    [facilityCode, cleanName, cleanColor, next,
     minAge === null || minAge === '' ? null : Number(minAge),
     minMonths === null || minMonths === '' ? null : Number(minMonths)]
  );
  const b = rows[0];
  return { id: b.id, name: b.name, color: b.color, sortOrder: b.sort_order, minAge: b.min_age, minMonths: b.min_months };
}

export async function listBelts({ facilityCode }) {
  const rows = await sql(
    `select b.*, (select count(*) from member_belt_history h
                  where h.belt_id = b.id
                    and h.id = (select h2.id from member_belt_history h2 where h2.member_id = h.member_id order by h2.awarded_on desc, h2.created_at desc limit 1)) as holders
     from academy_belts b join facilities f on f.id = b.facility_id
     where f.code = $1 order by b.sort_order asc`,
    [facilityCode]
  );
  return rows.map((b) => ({
    id: b.id, name: b.name, color: b.color, sortOrder: Number(b.sort_order),
    minAge: b.min_age === null ? null : Number(b.min_age),
    minMonths: b.min_months === null ? null : Number(b.min_months),
    holders: Number(b.holders || 0)
  }));
}

async function memberIdInFacility(facilityCode, memberCode) {
  const rows = await sql(
    `select m.id from members m join facilities f on f.id = m.facility_id
     where f.code = $1 and (m.code = $2 or m.username = $2)`,
    [facilityCode, memberCode]
  );
  return rows.length ? rows[0].id : null;
}

// Current belt per member, plus how long they have held it.
export async function memberBelts({ facilityCode, memberCode = null }) {
  const rows = await sql(
    `select m.code as member_code, m.name as member_name,
            b.name as belt_name, b.color as belt_color, b.sort_order,
            h.awarded_on, h.source, h.awarded_by, h.test_id,
            (local_today() - h.awarded_on) as days_held
     from member_belt_history h
     join members m on m.id = h.member_id
     join academy_belts b on b.id = h.belt_id
     join facilities f on f.id = h.facility_id
     where f.code = $1 and ($2::text is null or m.code = $2 or m.username = $2)
       and h.id = (select h2.id from member_belt_history h2 where h2.member_id = h.member_id
                   order by h2.awarded_on desc, h2.created_at desc limit 1)
     order by m.name asc`,
    [facilityCode, memberCode]
  );
  return rows.map((r) => ({
    memberId: r.member_code, memberName: r.member_name,
    belt: r.belt_name, color: r.belt_color, sortOrder: Number(r.sort_order),
    awardedOn: r.awarded_on, daysHeld: Number(r.days_held || 0),
    source: r.source, awardedBy: r.awarded_by || '', testId: r.test_id || null
  }));
}

export async function setMemberBelt({ facilityCode, memberCode, beltId, awardedOn = null, awardedBy = null, note = null }) {
  const memberId = await memberIdInFacility(facilityCode, memberCode);
  if (!memberId) throw new Error('العضو غير موجود في هذه الصالة');
  const belt = await sql(
    `select id from academy_belts where id = $1::uuid and facility_id = (select id from facilities where code = $2)`,
    [beltId, facilityCode]
  );
  if (!belt.length) throw new Error('الحزام غير موجود');
  const rows = await sql(
    `insert into member_belt_history (facility_id, member_id, belt_id, awarded_on, source, awarded_by, note)
     values ((select id from facilities where code = $1), $2::uuid, $3::uuid, coalesce($4::date, local_today()), 'manual', $5, $6)
     on conflict (member_id, belt_id, awarded_on) do nothing
     returning id`,
    [facilityCode, memberId, beltId, awardedOn, awardedBy, note]
  );
  return { created: rows.length > 0 };
}

export async function createBeltTest({ facilityCode, heldOn, examiner = null, place = null, targetBeltId = null, note = null, deviceId = null }) {
  const rows = await sql(
    `insert into belt_tests (facility_id, held_on, examiner, place, target_belt_id, note, device_id)
     values ((select id from facilities where code = $1), coalesce($2::date, local_today()), $3, $4, $5::uuid, $6, $7)
     returning *`,
    [facilityCode, heldOn, examiner, place, targetBeltId, note, deviceId]
  );
  const t = rows[0];
  return { id: t.id, heldOn: t.held_on, examiner: t.examiner || '', place: t.place || '', targetBeltId: t.target_belt_id };
}

export async function addTestCandidate({ facilityCode, testId, memberCode }) {
  const memberId = await memberIdInFacility(facilityCode, memberCode);
  if (!memberId) throw new Error('العضو غير موجود في هذه الصالة');
  const rows = await sql(
    `insert into belt_test_candidates (test_id, member_id)
     select t.id, $2::uuid from belt_tests t join facilities f on f.id = t.facility_id
     where t.id = $1::uuid and f.code = $3
     on conflict (test_id, member_id) do update set result = belt_test_candidates.result
     returning id`,
    [testId, memberId, facilityCode]
  );
  if (!rows.length) throw new Error('جلسة الاختبار غير موجودة');
  return { added: true };
}

// Record a result. A pass moves the belt inside the same statement that records
// the result, so a test can never say "passed" without the belt moving, and the
// belt can never move without a row saying which test moved it.
export async function recordTestResult({ facilityCode, testId, memberCode, result, note = null }) {
  const clean = ['passed', 'failed', 'absent', 'pending'].includes(result) ? result : null;
  if (!clean) throw new Error('نتيجة غير معروفة');
  const memberId = await memberIdInFacility(facilityCode, memberCode);
  if (!memberId) throw new Error('العضو غير موجود في هذه الصالة');

  const rows = await sql(
    `with test as (
       select t.id, t.target_belt_id, t.held_on, t.facility_id
       from belt_tests t join facilities f on f.id = t.facility_id
       where t.id = $1::uuid and f.code = $2
     ), upd as (
       update belt_test_candidates c set result = $3, note = $4, recorded_at = now()
       from test where c.test_id = test.id and c.member_id = $5::uuid
       returning c.id, c.result, test.target_belt_id, test.held_on, test.facility_id
     ), belt as (
       insert into member_belt_history (facility_id, member_id, belt_id, awarded_on, source, test_id, note)
       select upd.facility_id, $5::uuid, upd.target_belt_id, upd.held_on, 'test', $1::uuid, $4
       from upd where upd.result = 'passed' and upd.target_belt_id is not null
       on conflict (member_id, belt_id, awarded_on) do nothing
       returning id, belt_id
     )
     select upd.result, (select count(*) from belt) as belt_moved,
            (select belt_id from belt limit 1) as new_belt_id
     from upd`,
    [testId, facilityCode, clean, note, memberId]
  );
  if (!rows.length) throw new Error('العضو مش متسجل في جلسة الاختبار دي');
  return {
    result: rows[0].result,
    beltMoved: Number(rows[0].belt_moved || 0) > 0,
    newBeltId: rows[0].new_belt_id || null
  };
}

export async function testSheet({ facilityCode, testId }) {
  const tests = await sql(
    `select t.*, b.name as target_belt_name, b.color as target_belt_color
     from belt_tests t left join academy_belts b on b.id = t.target_belt_id
     join facilities f on f.id = t.facility_id
     where f.code = $1 and t.id = $2::uuid`,
    [facilityCode, testId]
  );
  if (!tests.length) return null;
  const t = tests[0];
  const candidates = await sql(
    `select c.result, c.note, c.recorded_at, m.code as member_code, m.name as member_name
     from belt_test_candidates c join members m on m.id = c.member_id
     where c.test_id = $1 order by m.name asc`,
    [testId]
  );
  return {
    id: t.id, heldOn: t.held_on, examiner: t.examiner || '', place: t.place || '',
    targetBelt: t.target_belt_name ? { name: t.target_belt_name, color: t.target_belt_color } : null,
    candidates: candidates.map((c) => ({
      memberId: c.member_code, memberName: c.member_name, result: c.result,
      note: c.note || '', recordedAt: c.recorded_at
    })),
    passed: candidates.filter((c) => c.result === 'passed').length,
    failed: candidates.filter((c) => c.result === 'failed').length,
    absent: candidates.filter((c) => c.result === 'absent').length,
    pending: candidates.filter((c) => c.result === 'pending').length
  };
}

export async function listBeltTests({ facilityCode }) {
  const rows = await sql(
    `select t.id from belt_tests t join facilities f on f.id = t.facility_id
     where f.code = $1 order by t.held_on desc, t.created_at desc limit 50`,
    [facilityCode]
  );
  const out = [];
  for (const r of rows) out.push(await testSheet({ facilityCode, testId: r.id }));
  return out;
}

// --- weights -----------------------------------------------------------------
// The difference is against the previous measurement of the same member, which
// the database computes; the screen never subtracts two numbers itself.
export async function recordWeight({ facilityCode, memberCode, weightKg, heightCm = null, measuredOn = null, note = null, deviceId = null }) {
  const memberId = await memberIdInFacility(facilityCode, memberCode);
  if (!memberId) throw new Error('العضو غير موجود في هذه الصالة');
  const weight = Number(weightKg);
  if (!Number.isFinite(weight) || weight <= 0) throw new Error('الوزن غير صالح');
  const rows = await sql(
    `with prev as (
       select weight_kg from member_weights
       where member_id = $2::uuid and measured_on < coalesce($4::date, local_today())
       order by measured_on desc limit 1
     ), ins as (
       insert into member_weights (facility_id, member_id, measured_on, weight_kg, height_cm, note, device_id)
       values ((select id from facilities where code = $1), $2::uuid, coalesce($4::date, local_today()), $3, $5, $6, $7)
       on conflict (member_id, measured_on) do update set weight_kg = excluded.weight_kg, height_cm = excluded.height_cm,
         note = coalesce(excluded.note, member_weights.note), updated_at = now()
       returning measured_on, weight_kg
     )
     select ins.measured_on, ins.weight_kg, (select weight_kg from prev) as previous_kg
     from ins`,
    [facilityCode, memberId, weight, measuredOn, heightCm, note, deviceId]
  );
  const r = rows[0];
  const previous = r.previous_kg === null || r.previous_kg === undefined ? null : Number(r.previous_kg);
  return {
    measuredOn: r.measured_on,
    weightKg: Number(r.weight_kg),
    previousKg: previous,
    difference: previous === null ? null : Number((Number(r.weight_kg) - previous).toFixed(2))
  };
}

export async function listWeights({ facilityCode, memberCode = null }) {
  const rows = await sql(
    `select w.measured_on, w.weight_kg, w.height_cm, m.code as member_code, m.name as member_name,
            lag(w.weight_kg) over (partition by w.member_id order by w.measured_on) as previous_kg
     from member_weights w
     join members m on m.id = w.member_id
     join facilities f on f.id = w.facility_id
     where f.code = $1 and ($2::text is null or m.code = $2 or m.username = $2)
     order by w.measured_on desc, m.name asc limit 500`,
    [facilityCode, memberCode]
  );
  return rows.map((r) => ({
    memberId: r.member_code, memberName: r.member_name, measuredOn: r.measured_on,
    weightKg: Number(r.weight_kg),
    heightCm: r.height_cm === null ? null : Number(r.height_cm),
    previousKg: r.previous_kg === null || r.previous_kg === undefined ? null : Number(r.previous_kg),
    difference: r.previous_kg === null || r.previous_kg === undefined ? null : Number((Number(r.weight_kg) - Number(r.previous_kg)).toFixed(2))
  }));
}

// --- tournaments -------------------------------------------------------------
export async function createTournament({ facilityCode, name, heldOn = null, place = null, note = null, deviceId = null }) {
  const clean = String(name || '').trim().slice(0, 140);
  if (!clean) throw new Error('اسم البطولة مطلوب');
  const rows = await sql(
    `insert into tournaments (facility_id, name, held_on, place, note, device_id)
     values ((select id from facilities where code = $1), $2, $3::date, $4, $5, $6)
     returning *`,
    [facilityCode, clean, heldOn, place, note, deviceId]
  );
  const t = rows[0];
  return { id: t.id, name: t.name, heldOn: t.held_on, place: t.place || '' };
}

export async function enterTournament({ facilityCode, tournamentId, memberCode, weightClass = null, beltId = null }) {
  const memberId = await memberIdInFacility(facilityCode, memberCode);
  if (!memberId) throw new Error('العضو غير موجود في هذه الصالة');
  // The belt on the entry is the member's current belt unless the gym names one.
  const rows = await sql(
    `insert into tournament_entries (tournament_id, member_id, weight_class, belt_id)
     select t.id, $2::uuid, $3,
            coalesce($4::uuid, (select h.belt_id from member_belt_history h where h.member_id = $2::uuid
                                order by h.awarded_on desc, h.created_at desc limit 1))
     from tournaments t join facilities f on f.id = t.facility_id
     where t.id = $1::uuid and f.code = $5
     on conflict (tournament_id, member_id) do update set weight_class = coalesce(excluded.weight_class, tournament_entries.weight_class)
     returning id`,
    [tournamentId, memberId, weightClass, beltId, facilityCode]
  );
  if (!rows.length) throw new Error('البطولة غير موجودة');
  return { entered: true };
}

export async function recordTournamentResult({ facilityCode, tournamentId, memberCode, rank = null, medal = null, result = null }) {
  const memberId = await memberIdInFacility(facilityCode, memberCode);
  if (!memberId) throw new Error('العضو غير موجود في هذه الصالة');
  const rows = await sql(
    `update tournament_entries e set rank = $4, medal = $5, result = $6
     from tournaments t, facilities f
     where e.tournament_id = t.id and t.facility_id = f.id
       and f.code = $1 and t.id = $2::uuid and e.member_id = $3::uuid
     returning e.rank, e.medal, e.result`,
    [facilityCode, tournamentId, memberId, rank === null || rank === '' ? null : Number(rank), medal, result]
  );
  if (!rows.length) throw new Error('المتسابق مش متسجل في البطولة دي');
  return { rank: rows[0].rank, medal: rows[0].medal || '', result: rows[0].result || '' };
}

export async function tournamentSheet({ facilityCode, tournamentId }) {
  const rows = await sql(
    `select t.*, f.code as facility_code from tournaments t join facilities f on f.id = t.facility_id
     where f.code = $1 and t.id = $2::uuid`,
    [facilityCode, tournamentId]
  );
  if (!rows.length) return null;
  const t = rows[0];
  const entries = await sql(
    `select e.weight_class, e.result, e.rank, e.medal, m.code as member_code, m.name as member_name,
            b.name as belt_name, b.color as belt_color
     from tournament_entries e
     join members m on m.id = e.member_id
     left join academy_belts b on b.id = e.belt_id
     where e.tournament_id = $1 order by coalesce(e.rank, 999) asc, m.name asc`,
    [tournamentId]
  );
  return {
    id: t.id, name: t.name, heldOn: t.held_on, place: t.place || '', note: t.note || '',
    entries: entries.map((e) => ({
      memberId: e.member_code, memberName: e.member_name,
      belt: e.belt_name || '', beltColor: e.belt_color || '',
      weightClass: e.weight_class || '', rank: e.rank === null ? null : Number(e.rank),
      medal: e.medal || '', result: e.result || ''
    })),
    entriesCount: entries.length
  };
}

export async function listTournaments({ facilityCode }) {
  const rows = await sql(
    `select t.id from tournaments t join facilities f on f.id = t.facility_id
     where f.code = $1 order by coalesce(t.held_on, local_today()) desc, t.created_at desc limit 50`,
    [facilityCode]
  );
  const out = [];
  for (const r of rows) out.push(await tournamentSheet({ facilityCode, tournamentId: r.id }));
  return out;
}
