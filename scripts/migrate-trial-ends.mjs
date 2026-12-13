// Adds the trial window column the facility list reads.
// Idempotent: safe to run on every deploy. Existing rows keep trial_ends_at null.
import { sql } from '../api/db.js';

const rows = await sql(`
  alter table facilities add column if not exists trial_ends_at timestamptz
`);
const check = await sql(`
  select column_name, data_type
  from information_schema.columns
  where table_name = 'facilities' and column_name = 'trial_ends_at'
`);
console.log(JSON.stringify({ applied: true, result: rows, column: check }, null, 2));
process.exit(0);
