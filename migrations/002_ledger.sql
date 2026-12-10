-- Tatweer SAS: dues, receipts and the cash-drawer reconciliation.
-- This is the part a gym owner actually buys: who paid, who owes, what is in the drawer.

-- ---------- dues schedule ----------
-- One row per amount owed on a date. A membership can produce several rows
-- (monthly instalments), a PT package one, a shop order one if unpaid.
create table if not exists member_dues (
  id             uuid primary key default gen_random_uuid(),
  facility_id    uuid not null references facilities(id) on delete restrict,
  member_id      uuid not null references members(id) on delete restrict,
  membership_id  uuid references memberships(id) on delete set null,
  kind           text not null default 'membership'
                 check (kind in ('membership','pt','product','joining_fee','other')),
  description    text,
  amount         numeric(12,2) not null check (amount > 0),
  due_date       date not null,
  status         text not null default 'unpaid'
                 check (status in ('unpaid','partial','paid','waived')),
  amount_paid    numeric(12,2) not null default 0 check (amount_paid >= 0),
  waived_reason  text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint dues_paid_within_amount check (amount_paid <= amount),
  constraint dues_status_matches_amount check (
    (status = 'paid'    and amount_paid = amount) or
    (status = 'partial' and amount_paid > 0 and amount_paid < amount) or
    (status = 'unpaid'  and amount_paid = 0) or
    (status = 'waived')
  )
);
create index if not exists dues_member_idx on member_dues (member_id, due_date);
create index if not exists dues_open_idx on member_dues (facility_id, due_date)
  where status in ('unpaid','partial');
create trigger dues_touch before update on member_dues
  for each row execute function set_updated_at();

-- ---------- receipt numbering ----------
-- Per facility, per calendar year, gap-free enough for a paper trail.
create table if not exists receipt_counters (
  facility_id uuid not null references facilities(id) on delete restrict,
  year        integer not null,
  last_number integer not null default 0,
  primary key (facility_id, year)
);

create or replace function next_receipt_number(p_facility uuid, p_year integer)
returns integer as $$
declare
  n integer;
begin
  insert into receipt_counters (facility_id, year, last_number)
  values (p_facility, p_year, 1)
  on conflict (facility_id, year)
    do update set last_number = receipt_counters.last_number + 1
  returning last_number into n;
  return n;
end;
$$ language plpgsql;

-- ---------- receipts ----------
-- Every payment gets exactly one receipt. Voiding keeps the row and the number,
-- because a number that disappears is worse than a voided one.
create table if not exists receipts (
  id           uuid primary key default gen_random_uuid(),
  facility_id  uuid not null references facilities(id) on delete restrict,
  member_id    uuid references members(id) on delete set null,
  due_id       uuid references member_dues(id) on delete set null,
  payment_id   uuid not null references payments(id) on delete restrict,
  shift_id     uuid references cash_shifts(id) on delete set null,
  number       integer not null,
  year         integer not null,
  amount       numeric(12,2) not null check (amount > 0),
  method       text,
  issued_by    uuid references staff_users(id) on delete set null,
  issued_label text,
  issued_at    timestamptz not null default now(),
  voided_at    timestamptz,
  void_reason  text,
  printed_count integer not null default 0,
  unique (payment_id),
  unique (facility_id, year, number)
);
create index if not exists receipts_member_idx on receipts (member_id, issued_at desc);
create index if not exists receipts_shift_idx on receipts (shift_id);

-- ---------- the three questions, as views ----------

-- Who owes me, and how late.
create or replace view v_overdue_dues as
select
  d.id                as due_id,
  d.facility_id,
  f.name              as facility_name,
  d.member_id,
  m.code              as member_code,
  m.name              as member_name,
  m.phone             as member_phone,
  d.kind,
  d.description,
  d.amount,
  d.amount_paid,
  (d.amount - d.amount_paid) as outstanding,
  d.due_date,
  (current_date - d.due_date) as days_late,
  d.status
from member_dues d
join members m on m.id = d.member_id
join facilities f on f.id = d.facility_id
where d.status in ('unpaid','partial')
  and d.due_date < current_date;

-- A member's balance = dues minus payments. Must equal sum(outstanding) above.
create or replace view v_member_balance as
select
  m.id as member_id,
  m.code as member_code,
  m.name as member_name,
  m.facility_id,
  coalesce((select sum(d.amount) from member_dues d
             where d.member_id = m.id and d.status <> 'waived'), 0) as total_due,
  coalesce((select sum(r.amount) from receipts r
             where r.member_id = m.id and r.voided_at is null), 0) as total_paid,
  coalesce((select sum(d.amount - d.amount_paid) from member_dues d
             where d.member_id = m.id and d.status in ('unpaid','partial')), 0) as outstanding
from members m;

-- What is in the drawer: receipts issued during the shift, against the counted cash.
create or replace view v_shift_reconciliation as
select
  s.id as shift_id,
  s.facility_id,
  s.code as shift_code,
  s.cashier_name,
  s.status,
  s.opening_balance,
  coalesce((select sum(r.amount) from receipts r
             where r.shift_id = s.id and r.voided_at is null), 0) as receipts_total,
  coalesce((select sum(e.amount) from expenses e
             where e.facility_id = s.facility_id
               and e.spent_on = coalesce(s.closed_at::date, current_date)), 0) as expenses_total,
  s.opening_balance
    + coalesce((select sum(r.amount) from receipts r
                 where r.shift_id = s.id and r.voided_at is null), 0)
    - coalesce((select sum(e.amount) from expenses e
                 where e.facility_id = s.facility_id
                   and e.spent_on = coalesce(s.closed_at::date, current_date)), 0) as expected_cash,
  s.actual_cash,
  s.actual_cash - (
    s.opening_balance
    + coalesce((select sum(r.amount) from receipts r
                 where r.shift_id = s.id and r.voided_at is null), 0)
    - coalesce((select sum(e.amount) from expenses e
                 where e.facility_id = s.facility_id
                   and e.spent_on = coalesce(s.closed_at::date, current_date)), 0)
  ) as variance
from cash_shifts s;

-- ---------- the one write path that keeps all of it honest ----------
-- Record a payment: creates the payment, the receipt, applies it to a due and
-- moves the due's status. All in one transaction, so a receipt can never exist
-- without its money, and a due can never be marked paid without a receipt.
create or replace function record_payment(
  p_facility_code text,
  p_member_code   text,
  p_amount        numeric,
  p_method        text,
  p_due_id        uuid default null,
  p_shift_id      uuid default null,
  p_issued_by     uuid default null,
  p_issued_label  text default null
) returns table (receipt_id uuid, receipt_number integer, receipt_year integer, payment_id uuid, due_status text)
as $$
declare
  v_facility uuid;
  v_member   uuid;
  v_payment  uuid;
  v_number   integer;
  v_year     integer := extract(year from current_date)::int;
  v_receipt  uuid;
  v_due      member_dues%rowtype;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'المبلغ يجب أن يكون أكبر من صفر';
  end if;

  select id into v_facility from facilities where code = p_facility_code;
  if v_facility is null then raise exception 'الفرع غير موجود'; end if;

  select id into v_member from members where code = p_member_code;
  if v_member is null then raise exception 'العضو غير موجود'; end if;

  insert into payments (facility_id, member_id, kind, amount, method)
  values (v_facility, v_member, 'membership', p_amount, p_method)
  returning id into v_payment;

  v_number := next_receipt_number(v_facility, v_year);

  insert into receipts (facility_id, member_id, due_id, payment_id, shift_id, number, year, amount, method, issued_by, issued_label)
  values (v_facility, v_member, p_due_id, v_payment, p_shift_id, v_number, v_year, p_amount, p_method, p_issued_by, p_issued_label)
  returning id into v_receipt;

  if p_due_id is not null then
    select * into v_due from member_dues where id = p_due_id for update;
    if v_due.id is null then raise exception 'المستحق غير موجود'; end if;
    if v_due.member_id <> v_member then raise exception 'المستحق لا يخص هذا العضو'; end if;

    update member_dues
       set amount_paid = least(amount, amount_paid + p_amount),
           status = case
                      when least(amount, amount_paid + p_amount) >= amount then 'paid'
                      when amount_paid + p_amount > 0 then 'partial'
                      else 'unpaid'
                    end
     where id = p_due_id;
  end if;

  return query
    select v_receipt, v_number, v_year, v_payment,
           (select status from member_dues where id = p_due_id);
end;
$$ language plpgsql;
