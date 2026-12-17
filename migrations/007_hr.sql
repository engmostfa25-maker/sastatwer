-- 007_hr.sql
-- The HR half of the product as schema the repository can build on its own:
-- the employee file, staff attendance, the monthly payroll, and the recurring
-- expenses (rent) that bill themselves.
--
-- The API for these screens was taken from the live deployment, so the tables
-- existed in production and nowhere else: a database built from this repository
-- had no employees table at all, and the attendance, payroll and rent screens
-- could not run. This migration is that missing half. It is written to be safe
-- on a database that already has the tables (create ... if not exists, and
-- columns added one at a time), so running it twice changes nothing.

-- A gym can be in another city than the office that bills it; the attendance and
-- payroll code reads the facility's own timezone and falls back to Cairo.
alter table facilities add column if not exists timezone text default 'Africa/Cairo';

-- Cairo's calendar day. Every "today" in the app means the gym's own day, not
-- the UTC one: rent due on the 1st must not post on the 30th at 23:00 UTC.
create or replace function local_today() returns date
language sql stable as $$ select (now() at time zone 'Africa/Cairo')::date $$;

-- Per-facility document counters: one running number per document kind per year
-- (shifts, expense vouchers, payroll runs).
create table if not exists doc_counters (
  facility_id uuid not null references facilities(id) on delete cascade,
  kind        text not null,
  year        integer not null,
  last_number integer not null default 0,
  primary key (facility_id, kind, year)
);

create or replace function next_doc_number(p_facility uuid, p_kind text, p_year integer)
returns integer
language plpgsql as $$
declare n integer;
begin
  insert into doc_counters (facility_id, kind, year, last_number)
  values (p_facility, p_kind, p_year, 1)
  on conflict (facility_id, kind, year)
    do update set last_number = doc_counters.last_number + 1
  returning last_number into n;
  return n;
end $$;

-- The drawer shift is what an employee's punch is filed against, and the shift
-- screens open one with an opening time and the name of whoever opened it.
alter table cash_shifts add column if not exists opened_at timestamptz;
alter table cash_shifts add column if not exists opened_by text;

-- ---------- the employee file ----------
-- The three rates are the whole basis of a deduction. They stay null when the
-- gym has not entered them, so a payslip can say «غير متاح» instead of inventing
-- a number.
create table if not exists employees (
  id                      uuid primary key default gen_random_uuid(),
  code                    text not null unique,
  facility_id             uuid references facilities(id) on delete restrict,
  name                    text not null,
  phone                   text,
  role                    text,
  shift                   text,
  salary                  numeric(12,2) not null default 0 check (salary >= 0),
  permission              text,
  status                  text not null default 'على رأس العمل',
  work_days_per_week      integer check (work_days_per_week between 1 and 7),
  absence_deduction_per_day numeric(12,2) check (absence_deduction_per_day >= 0),
  late_deduction_per_hour numeric(12,2) check (late_deduction_per_hour >= 0),
  shift_start             time,
  shift_end               time,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);
create index if not exists employees_facility_idx on employees (facility_id, created_at);

-- ---------- staff attendance ----------
-- One row per employee per day, so a punch updates rather than duplicates, and
-- the payroll can count the days someone actually came in.
create table if not exists employee_attendance (
  id               uuid primary key default gen_random_uuid(),
  facility_id      uuid not null references facilities(id) on delete restrict,
  employee_id      uuid not null references employees(id) on delete cascade,
  day              date not null,
  check_in         timestamptz,
  check_out        timestamptz,
  late_minutes     integer,
  overtime_minutes integer not null default 0,
  note             text,
  device_id        text,
  shift_id         uuid references cash_shifts(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (employee_id, day)
);
create index if not exists employee_attendance_day_idx on employee_attendance (facility_id, day desc);

-- ---------- payroll ----------
-- One run per facility per month. Money on a run is the sum of its lines; a run
-- is a draft until somebody approves it, and only approved or paid runs count
-- against profit.
create table if not exists payroll_runs (
  id               uuid primary key default gen_random_uuid(),
  facility_id      uuid not null references facilities(id) on delete restrict,
  month            date not null,
  code             text unique,
  status           text not null default 'draft' check (status in ('draft', 'approved', 'paid')),
  total_base       numeric(12,2) not null default 0,
  total_deductions numeric(12,2) not null default 0,
  total_bonus      numeric(12,2) not null default 0,
  total_net        numeric(12,2) not null default 0,
  note             text,
  paid_at          timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (facility_id, month)
);

create table if not exists payroll_lines (
  id                uuid primary key default gen_random_uuid(),
  run_id            uuid not null references payroll_runs(id) on delete cascade,
  employee_id       uuid not null references employees(id) on delete cascade,
  employee_name     text not null,
  base_salary       numeric(12,2) not null default 0,
  days_present      integer not null default 0,
  late_minutes      integer not null default 0,
  absence_days      integer,
  absence_deduction numeric(12,2) not null default 0,
  absence_unknown   boolean not null default false,
  deduction         numeric(12,2) not null default 0,
  bonus             numeric(12,2) not null default 0,
  net               numeric(12,2) not null default 0,
  rate_missing      boolean not null default false,
  note              text,
  created_at        timestamptz not null default now(),
  unique (run_id, employee_id)
);

-- ---------- recurring expenses (rent) ----------
-- Rent is typed once and then posts its own voucher on its day of the month,
-- once per month, however many times the generator runs.
create table if not exists recurring_expenses (
  id                   uuid primary key default gen_random_uuid(),
  facility_id          uuid not null references facilities(id) on delete cascade,
  title                text not null,
  category             text,
  amount               numeric(12,2) not null check (amount >= 0),
  paid_by              text,
  day_of_month         integer not null default 1 check (day_of_month between 1 and 28),
  active               boolean not null default true,
  last_generated_month date,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

alter table expenses add column if not exists recurring text;
alter table expenses add column if not exists recurring_template_id uuid references recurring_expenses(id) on delete set null;
alter table expenses add column if not exists period_month date;
create unique index if not exists expenses_recurring_period_idx
  on expenses (recurring_template_id, period_month)
  where recurring_template_id is not null;

-- ---------- idempotency ----------
-- A punch or a payroll build that arrives twice from the offline queue has to
-- answer the same thing twice, not write twice.
create table if not exists idempotency_keys (
  facility_id uuid not null references facilities(id) on delete cascade,
  scope       text not null,
  key         text not null,
  device_id   text,
  result      jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (facility_id, scope, key)
);

-- ---------- exercise library ----------
-- The staff screen's other tab, same story: the endpoints are real and the
-- table was only ever in production.
create table if not exists exercises (
  id            uuid primary key default gen_random_uuid(),
  code          text not null unique,
  facility_id   uuid references facilities(id) on delete restrict,
  name          text not null,
  target_muscle text,
  level         text,
  equipment     text,
  sets_reps     text,
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
