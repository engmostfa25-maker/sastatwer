-- Tatweer SAS: initial Postgres schema
-- Target: Neon (serverless Postgres 16+)
-- Rule: every table keeps a legacy `code` so the API can return the same `id` strings.

create extension if not exists pgcrypto;

-- ---------- shared helpers ----------
create or replace function set_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

-- ---------- facilities ----------
create table if not exists facilities (
  id                    uuid primary key default gen_random_uuid(),
  code                  text not null unique,
  name                  text not null,
  city                  text,
  address               text,
  phone                 text,
  manager_name          text,
  logo_url              text,
  plan                  text,
  status                text not null default 'active'
                        check (status in ('active','suspended')),
  monthly_fee           numeric(12,2) not null default 0 check (monthly_fee >= 0),
  lat                   numeric(9,6),
  lng                   numeric(9,6),
  amenities             jsonb not null default '[]'::jsonb,
  offers                jsonb not null default '[]'::jsonb,
  working_hours         jsonb,
  rating                numeric(2,1) not null default 0,
  reviews_count         integer not null default 0,
  active_members_count  integer not null default 0,
  password_rotated_at   timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index if not exists facilities_status_idx on facilities (status);
create trigger facilities_touch before update on facilities
  for each row execute function set_updated_at();

-- ---------- staff users (superadmin, facility admins, employees) ----------
create table if not exists staff_users (
  id                   uuid primary key default gen_random_uuid(),
  code                 text not null unique,
  facility_id          uuid references facilities(id) on delete restrict,
  name                 text not null,
  username             text not null unique,
  password_hash        text not null,
  role                 text not null default 'employee'
                       check (role in ('superadmin','facility_admin','employee','cashier')),
  phone                text,
  status               text not null default 'active'
                       check (status in ('active','disabled')),
  session_epoch        integer not null default 1,
  password_rotated_at  timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint staff_superadmin_has_no_facility
    check (role <> 'superadmin' or facility_id is null)
);
create index if not exists staff_users_facility_idx on staff_users (facility_id);
create trigger staff_users_touch before update on staff_users
  for each row execute function set_updated_at();

-- ---------- trainers ----------
create table if not exists trainers (
  id                     uuid primary key default gen_random_uuid(),
  code                   text not null unique,
  facility_id            uuid references facilities(id) on delete restrict,
  name                   text not null,
  username               text not null unique,
  phone                  text,
  role                   text,
  specialty              text,
  status                 text not null default 'active'
                         check (status in ('active','inactive')),
  experience_years       integer not null default 0,
  sessions_count         integer not null default 0,
  active_clients         integer not null default 0,
  rating                 numeric(2,1) not null default 0,
  pt_earned_this_month   numeric(12,2) not null default 0,
  password_hash          text not null,
  password_rotated_at    timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index if not exists trainers_facility_idx on trainers (facility_id);
create trigger trainers_touch before update on trainers
  for each row execute function set_updated_at();

-- ---------- plans ----------
create table if not exists plans (
  id             uuid primary key default gen_random_uuid(),
  code           text not null unique,
  name           text not null,
  price          numeric(12,2) not null default 0 check (price >= 0),
  duration_days  integer not null default 30 check (duration_days > 0),
  features       jsonb not null default '[]'::jsonb,
  active         boolean not null default true,
  created_at     timestamptz not null default now()
);

-- ---------- members ----------
create table if not exists members (
  id                   uuid primary key default gen_random_uuid(),
  code                 text not null unique,
  facility_id          uuid not null references facilities(id) on delete restrict,
  name                 text not null,
  phone                text,
  username             text not null unique,
  password_hash        text not null,
  password_rotated_at  timestamptz,
  session_epoch        integer not null default 1,
  role                 text not null default 'member',
  plan                 text,
  price                numeric(12,2) not null default 0,
  status               text not null default 'active'
                       check (status in ('active','expired','frozen')),
  start_date           date,
  end_date             date,
  days_left            integer not null default 0,
  pt_sessions_left     integer not null default 0,
  trainer_id           uuid references trainers(id) on delete set null,
  trainer_name         text,
  qr_token             text unique,
  inbody               jsonb,
  inbody_history       jsonb not null default '[]'::jsonb,
  must_reset_password  boolean not null default false,
  duplicate_flag       boolean not null default false,
  duplicate_of         uuid references members(id) on delete set null,
  duplicate_note       text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
-- the constraint that was missing: one member per facility per phone,
-- while today's flagged duplicate rows are allowed to stay.
create unique index if not exists members_facility_phone_uniq
  on members (facility_id, phone)
  where duplicate_flag = false and phone is not null and phone <> '';
create index if not exists members_facility_status_idx on members (facility_id, status);
create index if not exists members_phone_idx on members (phone);
create trigger members_touch before update on members
  for each row execute function set_updated_at();

-- ---------- memberships ----------
create table if not exists memberships (
  id          uuid primary key default gen_random_uuid(),
  member_id   uuid not null references members(id) on delete restrict,
  plan_id     uuid references plans(id) on delete set null,
  facility_id uuid not null references facilities(id) on delete restrict,
  start_date  date not null,
  end_date    date not null,
  price       numeric(12,2) not null default 0 check (price >= 0),
  status      text not null default 'active'
              check (status in ('active','expired','frozen','cancelled')),
  created_at  timestamptz not null default now()
);
create index if not exists memberships_member_idx on memberships (member_id);

-- ---------- orders ----------
create table if not exists orders (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique,
  facility_id     uuid references facilities(id) on delete restrict,
  member_id       uuid references members(id) on delete set null,
  customer_name   text,
  customer_phone  text,
  payment_method  text,
  delivery_type   text,
  status          text not null default 'pending'
                  check (status in ('pending','confirmed','delivered','cancelled')),
  total_amount    numeric(12,2) not null default 0 check (total_amount >= 0),
  lat             numeric(9,6),
  lng             numeric(9,6),
  address         text,
  notes           text,
  google_maps_url text,
  placed_at       timestamptz not null default now()
);
create index if not exists orders_placed_idx on orders (placed_at desc);

create table if not exists order_items (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references orders(id) on delete cascade,
  product_id    uuid,
  name_snapshot text not null,
  unit_price    numeric(12,2) not null default 0 check (unit_price >= 0),
  qty           integer not null check (qty > 0),
  line_total    numeric(12,2) not null default 0 check (line_total >= 0)
);
create index if not exists order_items_order_idx on order_items (order_id);

-- ---------- payments (ledger) ----------
create table if not exists payments (
  id             uuid primary key default gen_random_uuid(),
  facility_id    uuid not null references facilities(id) on delete restrict,
  member_id      uuid references members(id) on delete set null,
  order_id       uuid references orders(id) on delete set null,
  membership_id  uuid references memberships(id) on delete set null,
  kind           text not null check (kind in ('membership','product','pt','other')),
  amount         numeric(12,2) not null check (amount >= 0),
  method         text,
  paid_at        timestamptz not null default now(),
  note           text
);
create index if not exists payments_paid_idx on payments (paid_at desc);
create index if not exists payments_facility_idx on payments (facility_id, paid_at desc);

-- ---------- checkins ----------
create table if not exists checkins (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  facility_id uuid references facilities(id) on delete restrict,
  member_id   uuid references members(id) on delete set null,
  member_name text not null,
  gate        text,
  status      text not null check (status in ('allowed','rejected')),
  reason      text,
  occurred_at timestamptz not null default now()
);
create index if not exists checkins_occurred_idx on checkins (occurred_at desc);
create index if not exists checkins_facility_idx on checkins (facility_id, occurred_at desc);

-- ---------- classes and bookings ----------
create table if not exists classes (
  id           uuid primary key default gen_random_uuid(),
  code         text not null unique,
  facility_id  uuid not null references facilities(id) on delete restrict,
  title        text not null,
  trainer_id   uuid references trainers(id) on delete set null,
  trainer_name text,
  days         text,
  time_label   text,
  capacity     integer not null default 0 check (capacity >= 0),
  booked_count integer not null default 0 check (booked_count >= 0),
  price        numeric(12,2) not null default 0,
  intensity    text,
  location     text,
  created_at   timestamptz not null default now(),
  constraint classes_booked_within_capacity check (booked_count <= capacity or capacity = 0)
);
create index if not exists classes_facility_idx on classes (facility_id);

create table if not exists class_bookings (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  class_id    uuid not null references classes(id) on delete restrict,
  member_id   uuid references members(id) on delete set null,
  member_name text,
  phone       text,
  facility_id uuid references facilities(id) on delete restrict,
  status      text not null default 'confirmed'
              check (status in ('confirmed','cancelled','attended')),
  booked_at   timestamptz not null default now()
);
create unique index if not exists class_bookings_one_per_member
  on class_bookings (class_id, member_id)
  where member_id is not null and status <> 'cancelled';

-- ---------- pt sessions ----------
create table if not exists pt_sessions (
  id            uuid primary key default gen_random_uuid(),
  member_id     uuid not null references members(id) on delete restrict,
  trainer_id    uuid references trainers(id) on delete set null,
  facility_id   uuid references facilities(id) on delete restrict,
  sessions_total integer not null default 0 check (sessions_total >= 0),
  sessions_used  integer not null default 0 check (sessions_used >= 0),
  package_price  numeric(12,2) not null default 0,
  purchased_at   timestamptz not null default now(),
  expires_at     timestamptz,
  constraint pt_used_within_total check (sessions_used <= sessions_total)
);
create index if not exists pt_sessions_member_idx on pt_sessions (member_id);

-- ---------- products ----------
create table if not exists products (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  name        text not null,
  brand       text,
  category    text,
  description text,
  image_url   text,
  price       numeric(12,2) not null default 0 check (price >= 0),
  orig_price  numeric(12,2) not null default 0,
  discount    integer not null default 0 check (discount between 0 and 100),
  badge       text,
  stock       integer not null default 0 check (stock >= 0),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

-- ---------- expenses ----------
create table if not exists expenses (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  facility_id uuid references facilities(id) on delete restrict,
  title       text not null,
  category    text,
  paid_by     text,
  notes       text,
  amount      numeric(12,2) not null check (amount >= 0),
  spent_on    date not null default current_date,
  created_at  timestamptz not null default now()
);
create index if not exists expenses_facility_idx on expenses (facility_id, spent_on desc);

-- ---------- cash shifts ----------
create table if not exists cash_shifts (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique,
  facility_id     uuid references facilities(id) on delete restrict,
  cashier_name    text,
  shift_type      text,
  status          text not null default 'closed',
  opening_balance numeric(12,2) not null default 0,
  total_sales     numeric(12,2) not null default 0,
  total_expenses  numeric(12,2) not null default 0,
  expected_cash   numeric(12,2) not null default 0,
  actual_cash     numeric(12,2) not null default 0,
  difference      numeric(12,2) not null default 0,
  closed_at       timestamptz,
  notes           text,
  created_at      timestamptz not null default now()
);
create index if not exists cash_shifts_facility_idx on cash_shifts (facility_id, closed_at desc);

-- ---------- leads ----------
create table if not exists leads (
  id            uuid primary key default gen_random_uuid(),
  code          text unique,
  name          text not null,
  phone         text,
  business_type text,
  city          text,
  status        text not null default 'new',
  notes         text,
  created_at    timestamptz not null default now()
);

-- ---------- notifications ----------
create table if not exists notifications (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  body       text,
  kind       text,
  target     text not null default 'ALL',
  read       boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_created_idx on notifications (created_at desc);

-- ---------- otps ----------
create table if not exists otps (
  id         uuid primary key default gen_random_uuid(),
  target     text not null unique,
  code_hash  text not null,
  expires_at timestamptz not null,
  attempts   integer not null default 0,
  created_at timestamptz not null default now()
);

-- ---------- audit log ----------
create table if not exists audit_log (
  id          uuid primary key default gen_random_uuid(),
  actor_type  text not null check (actor_type in ('user','agent','system')),
  actor_id    uuid,
  actor_label text,
  action      text not null,
  entity      text not null,
  entity_id   uuid,
  before      jsonb,
  after       jsonb,
  ip          inet,
  created_at  timestamptz not null default now()
);
create index if not exists audit_log_entity_idx on audit_log (entity, entity_id, created_at desc);
create index if not exists audit_log_created_idx on audit_log (created_at desc);

-- ---------- stats as a view (same shape /api/stats returns) ----------
create or replace view v_stats as
select
  (select count(*) from checkins c
     where c.occurred_at >= date_trunc('day', now())
       and c.status = 'allowed')                                   as today_checkins,
  (select coalesce(sum(p.amount), 0) from payments p
     where p.paid_at >= date_trunc('day', now()))                  as today_revenue,
  (select coalesce(sum(p.amount), 0) from payments p
     where p.paid_at >= date_trunc('month', now()))                as month_revenue,
  (select count(*) from members m where m.status = 'active')       as active_members;
