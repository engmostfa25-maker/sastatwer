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
         where f.code = $1 and c.occurred_at >= local_start('day', (select coalesce(f2.timezone, 'Africa/Cairo') from facilities f2 where f2.code = $1)) and c.status = 'allowed') as today_checkins,
       (select coalesce(sum(p.amount), 0) from payments p join facilities f on f.id = p.facility_id
         where f.code = $1 and p.paid_at >= local_start('day', (select coalesce(f2.timezone, 'Africa/Cairo') from facilities f2 where f2.code = $1)))
       + (select coalesce(sum(o.total_amount), 0) from orders o join facilities f on f.id = o.facility_id
         where f.code = $1 and o.status is distinct from 'cancelled' and o.placed_at >= local_start('day', (select coalesce(f2.timezone, 'Africa/Cairo') from facilities f2 where f2.code = $1))) as today_revenue,
       (select coalesce(sum(p.amount), 0) from payments p join facilities f on f.id = p.facility_id
         where f.code = $1 and p.paid_at >= local_start('month', (select coalesce(f2.timezone, 'Africa/Cairo') from facilities f2 where f2.code = $1)))
       + (select coalesce(sum(o.total_amount), 0) from orders o join facilities f on f.id = o.facility_id
         where f.code = $1 and o.status is distinct from 'cancelled' and o.placed_at >= local_start('month', (select coalesce(f2.timezone, 'Africa/Cairo') from facilities f2 where f2.code = $1))) as month_revenue`,
    [code]
  );

  // The analytics screen splits the month's money by where it came from. The
  // parts are summed from the same rows the total comes from, so the three bars
  // always add up to the month figure above them.
  const mix = await sql(
    `select
       (select coalesce(sum(p.amount), 0) from payments p join facilities f on f.id = p.facility_id
         where f.code = $1 and p.kind = 'membership' and p.paid_at >= local_start('month', (select coalesce(f2.timezone, 'Africa/Cairo') from facilities f2 where f2.code = $1))) as subs,
       (select coalesce(sum(p.amount), 0) from payments p join facilities f on f.id = p.facility_id
         where f.code = $1 and p.kind = 'pt' and p.paid_at >= local_start('month', (select coalesce(f2.timezone, 'Africa/Cairo') from facilities f2 where f2.code = $1))) as pt,
       (select coalesce(sum(p.amount), 0) from payments p join facilities f on f.id = p.facility_id
         where f.code = $1 and p.kind = 'product' and p.paid_at >= local_start('month', (select coalesce(f2.timezone, 'Africa/Cairo') from facilities f2 where f2.code = $1))) as store_pay,
       (select coalesce(sum(p.amount), 0) from payments p join facilities f on f.id = p.facility_id
         where f.code = $1 and p.kind = 'other' and p.paid_at >= local_start('month', (select coalesce(f2.timezone, 'Africa/Cairo') from facilities f2 where f2.code = $1))) as other,
       (select coalesce(sum(o.total_amount), 0) from orders o join facilities f on f.id = o.facility_id
         where f.code = $1 and o.status is distinct from 'cancelled' and o.placed_at >= local_start('month', (select coalesce(f2.timezone, 'Africa/Cairo') from facilities f2 where f2.code = $1))) as store_orders`,
    [code]
  );
  const m = mix[0] || {};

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
    retentionRate: totalMembers > 0 ? 100 - churnRate : 0,
    // Where this month's money came from. A gym with no members has no basis
    // for a per-member figure, so it is null and the screen says غير متاح
    // instead of showing a zero that looks like a real answer.
    revenueBreakdown: {
      subscriptions: Number(m.subs || 0),
      ptTraining: Number(m.pt || 0),
      posStore: Number(m.store_pay || 0) + Number(m.store_orders || 0),
      other: Number(m.other || 0)
    },
    arpu: activeMembers > 0
      ? Math.round((Number(row.month_revenue || 0) / activeMembers) * 100) / 100
      : null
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
       (select count(*) from checkins where occurred_at >= local_start('day') and status = 'allowed') as today_checkins,
       (select coalesce(sum(amount), 0) from payments where paid_at >= local_start('day')) as today_revenue,
       (select coalesce(sum(amount), 0) from payments where paid_at >= local_start('month')) as month_revenue,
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
