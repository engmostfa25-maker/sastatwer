// Nutrition plans. A plan belongs to one member and carries its meals; the
// totals on the plan are the sum of the meals the gym actually entered, so the
// screen never shows a calorie number nobody typed.
import { sql } from '../db.js';

const num = (v) => (v === null || v === undefined ? null : Number(v));

async function planWithMeals(planId) {
  const plans = await sql(
    `select p.*, m.code as member_code, m.name as member_name
     from nutrition_plans p join members m on m.id = p.member_id
     where p.id = $1::uuid`,
    [planId]
  );
  if (!plans.length) return null;
  const p = plans[0];
  const meals = await sql(
    `select * from nutrition_meals where plan_id = $1 order by sort_order asc, created_at asc`,
    [planId]
  );
  const totals = meals.reduce((acc, m) => ({
    calories: acc.calories + (Number(m.calories) || 0),
    protein: acc.protein + (Number(m.protein_g) || 0),
    carbs: acc.carbs + (Number(m.carbs_g) || 0),
    fat: acc.fat + (Number(m.fat_g) || 0)
  }), { calories: 0, protein: 0, carbs: 0, fat: 0 });
  return {
    id: p.id,
    memberId: p.member_code,
    memberName: p.member_name,
    title: p.title,
    goal: p.goal || '',
    status: p.status,
    notes: p.notes || '',
    // What was typed on the plan, and what the meals add up to. Both are shown,
    // and the screen flags a difference instead of hiding it.
    declared: { calories: num(p.calories), protein: num(p.protein_g), carbs: num(p.carbs_g), fat: num(p.fat_g) },
    totals,
    meals: meals.map((m) => ({
      id: m.id, name: m.name, time: m.time_label || '',
      calories: num(m.calories), protein: num(m.protein_g), carbs: num(m.carbs_g), fat: num(m.fat_g)
    })),
    createdAt: p.created_at
  };
}

export async function createNutritionPlan({ facilityCode, memberCode, title, goal = null, notes = null, meals = [], createdBy = null, deviceId = null }) {
  const cleanTitle = String(title || '').trim().slice(0, 120);
  if (!cleanTitle) throw new Error('اسم الخطة مطلوب');
  const memberRows = await sql(
    `select m.id from members m join facilities f on f.id = m.facility_id
     where f.code = $1 and (m.code = $2 or m.username = $2)`,
    [facilityCode, memberCode]
  );
  if (!memberRows.length) throw new Error('العضو غير موجود في هذه الصالة');
  const memberId = memberRows[0].id;

  const plan = (await sql(
    `insert into nutrition_plans (facility_id, member_id, title, goal, notes, created_by, device_id)
     values ((select id from facilities where code = $1), $2::uuid, $3, $4, $5, $6, $7)
     returning id`,
    [facilityCode, memberId, cleanTitle, goal, notes, createdBy, deviceId]
  ))[0];

  let order = 0;
  for (const meal of (Array.isArray(meals) ? meals : [])) {
    const name = String(meal.name || '').trim();
    if (!name) continue;
    await sql(
      `insert into nutrition_meals (plan_id, name, time_label, calories, protein_g, carbs_g, fat_g, sort_order)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [plan.id, name.slice(0, 120), meal.time || null,
       meal.calories === undefined || meal.calories === null || meal.calories === '' ? null : Number(meal.calories),
       meal.protein === undefined || meal.protein === null || meal.protein === '' ? null : Number(meal.protein),
       meal.carbs === undefined || meal.carbs === null || meal.carbs === '' ? null : Number(meal.carbs),
       meal.fat === undefined || meal.fat === null || meal.fat === '' ? null : Number(meal.fat),
       order]
    );
    order += 1;
  }

  // The plan's own totals are the meals' totals, written once, in the database.
  await sql(
    `update nutrition_plans p set
       calories = t.cal, protein_g = t.pro, carbs_g = t.carb, fat_g = t.fat, updated_at = now()
     from (select coalesce(sum(calories),0) cal, coalesce(sum(protein_g),0) pro,
                  coalesce(sum(carbs_g),0) carb, coalesce(sum(fat_g),0) fat
           from nutrition_meals where plan_id = $1) t
     where p.id = $1`,
    [plan.id]
  );

  return planWithMeals(plan.id);
}

export async function listNutritionPlans({ facilityCode, memberCode = null }) {
  const rows = await sql(
    `select p.id from nutrition_plans p
     join members m on m.id = p.member_id
     join facilities f on f.id = p.facility_id
     where f.code = $1 and ($2::text is null or m.code = $2 or m.username = $2)
     order by p.created_at desc limit 100`,
    [facilityCode, memberCode]
  );
  const out = [];
  for (const r of rows) out.push(await planWithMeals(r.id));
  return out;
}

// The member's own plan. A member may read only their own: the route passes the
// session's member code, never a code from the request body.
export async function memberNutritionPlan({ memberCode }) {
  const rows = await sql(
    `select p.id from nutrition_plans p join members m on m.id = p.member_id
     where (m.code = $1 or m.username = $1) and p.status = 'active'
     order by p.created_at desc limit 1`,
    [memberCode]
  );
  if (!rows.length) return null;
  return planWithMeals(rows[0].id);
}
