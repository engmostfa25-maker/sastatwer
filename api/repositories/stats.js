// Facility-scoped dashboard numbers.
//
// The JSON store keeps one global stats blob (state.stats), which is what a
// facility login used to read on its own dashboard: a gym with no members saw
// the platform total. These counts come from the rows that belong to the
// facility, so a facility admin sees its own numbers and nothing else.
import { sql } from '../db.js';

export async function getFacilityStats(facilityCode) {
  const code = String(facilityCode || '').trim();
  if (!code) return null;

  const rows = await sql(
    `select
       (select count(*) from members m join facilities f on f.id = m.facility_id
         where f.code = $1 and m.status = 'active') as active_members,
       (select count(*) from members m join facilities f on f.id = m.facility_id
         where f.code = $1) as total_members,
       (select count(*) from members m join facilities f on f.id = m.facility_id
         where f.code = $1 and m.end_date is not null and m.end_date < now()) as expired_members,
       (select count(*) from checkins c join facilities f on f.id = c.facility_id
         where f.code = $1 and c.occurred_at >= date_trunc('day', now()) and c.status = 'allowed') as today_checkins,
       (select coalesce(sum(p.amount), 0) from payments p join facilities f on f.id = p.facility_id
         where f.code = $1 and p.paid_at >= date_trunc('day', now())) as today_revenue,
       (select coalesce(sum(p.amount), 0) from payments p join facilities f on f.id = p.facility_id
         where f.code = $1 and p.paid_at >= date_trunc('month', now())) as month_revenue`,
    [code]
  );

  const row = rows[0] || {};
  const activeMembers = Number(row.active_members || 0);
  const totalMembers = Number(row.total_members || 0);
  const expiredMembers = Number(row.expired_members || 0);
  const todayCheckins = Number(row.today_checkins || 0);
  const todayRevenue = Number(row.today_revenue || 0);
  const churnRate = totalMembers > 0 ? Math.round((expiredMembers / totalMembers) * 100) : 0;

  return {
    scope: 'facility',
    facilityId: code,
    activeMembers,
    totalMembers,
    expiredMembers,
    // There is no exit event in the gate log, so the live gauge counts the
    // check-ins allowed for this facility today.
    currentInside: todayCheckins,
    todayCheckins,
    todayRevenue,
    todaySales: `${todayRevenue.toLocaleString('en-US')} ج.م`,
    monthRevenue: Number(row.month_revenue || 0),
    churnRate,
    retentionRate: totalMembers > 0 ? 100 - churnRate : 0
  };
}

// Platform-wide numbers from the same rows, for the super admin dashboard. The
// stored blob keeps settings-like keys (capacity, peak hours) but its counters
// are history, not the current state.
export async function getPlatformStats() {
  const rows = await sql(
    `select
       (select count(*) from members where status = 'active') as active_members,
       (select count(*) from members) as total_members,
       (select count(*) from members where end_date is not null and end_date < now()) as expired_members,
       (select count(*) from checkins where occurred_at >= date_trunc('day', now()) and status = 'allowed') as today_checkins,
       (select coalesce(sum(amount), 0) from payments where paid_at >= date_trunc('day', now())) as today_revenue,
       (select coalesce(sum(amount), 0) from payments where paid_at >= date_trunc('month', now())) as month_revenue,
       (select count(*) from facilities) as facilities_count`
  );
  const row = rows[0] || {};
  const activeMembers = Number(row.active_members || 0);
  const totalMembers = Number(row.total_members || 0);
  const expiredMembers = Number(row.expired_members || 0);
  const todayCheckins = Number(row.today_checkins || 0);
  const todayRevenue = Number(row.today_revenue || 0);
  const churnRate = totalMembers > 0 ? Math.round((expiredMembers / totalMembers) * 100) : 0;
  return {
    scope: 'platform',
    activeMembers,
    totalMembers,
    expiredMembers,
    currentInside: todayCheckins,
    todayCheckins,
    todayRevenue,
    todaySales: `${todayRevenue.toLocaleString('en-US')} ج.م`,
    monthRevenue: Number(row.month_revenue || 0),
    facilitiesCount: Number(row.facilities_count || 0),
    churnRate,
    retentionRate: totalMembers > 0 ? 100 - churnRate : 0
  };
}
