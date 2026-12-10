-- 005: lazy hash migration.
--
-- A row imported through the API has no password hash, because the API never
-- returns one. Instead of resetting anyone, such a row keeps working: the first
-- successful login is checked against the legacy JSON store and the bcrypt hash
-- is written here. From then on the account lives entirely in Postgres.
--
-- legacy_imported is what makes that safe: only rows the importer marked can
-- use the fallback, so a credential from the JSON store can never authenticate
-- an account created after cutover. hash_migrated_at records the moment.

alter table staff_users alter column password_hash drop not null;

alter table members     add column if not exists legacy_imported  boolean not null default false;
alter table trainers    add column if not exists legacy_imported  boolean not null default false;
alter table staff_users add column if not exists legacy_imported  boolean not null default false;

alter table members     add column if not exists hash_migrated_at timestamptz;
alter table trainers    add column if not exists hash_migrated_at timestamptz;
alter table staff_users add column if not exists hash_migrated_at timestamptz;

-- Readable progress: how many rows in each table still have no hash.
create or replace view hash_migration_status as
  select 'members'::text as table_name,
         count(*)::int as total,
         count(*) filter (where password_hash is null)::int as awaiting_first_login,
         count(*) filter (where hash_migrated_at is not null)::int as migrated
  from members
  union all
  select 'trainers', count(*)::int,
         count(*) filter (where password_hash is null)::int,
         count(*) filter (where hash_migrated_at is not null)::int
  from trainers
  union all
  select 'staff_users', count(*)::int,
         count(*) filter (where password_hash is null)::int,
         count(*) filter (where hash_migrated_at is not null)::int
  from staff_users;
