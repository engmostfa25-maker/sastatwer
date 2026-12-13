// Staff and exercise library tables. Idempotent.
//
// The console had a full staff screen and an exercise library whose endpoints
// did not exist, so every button there returned 404. These are the rows they
// read; both belong to a facility like everything else.
import { sql } from '../api/db.js';

await sql(`
  create table if not exists employees (
    id uuid primary key default gen_random_uuid(),
    code text unique not null,
    facility_id uuid not null references facilities(id),
    name text not null,
    phone text,
    role text,
    shift text,
    salary numeric default 0,
    permission text,
    status text default 'على رأس العمل',
    created_at timestamptz default now(),
    updated_at timestamptz default now()
  )
`);

await sql(`
  create table if not exists exercises (
    id uuid primary key default gen_random_uuid(),
    code text unique not null,
    facility_id uuid not null references facilities(id),
    name text not null,
    target_muscle text,
    level text,
    equipment text,
    sets_reps text,
    notes text,
    created_at timestamptz default now(),
    updated_at timestamptz default now()
  )
`);

const rows = await sql(`
  select table_name from information_schema.tables
  where table_schema = 'public' and table_name in ('employees', 'exercises')
  order by table_name
`);
console.log(JSON.stringify({ ok: true, tables: rows }, null, 2));
process.exit(0);
