#!/usr/bin/env node
// How many rows still have no password hash, per table.
//   node scripts/hash-migration-status.mjs
// Env: DATABASE_URL
import { neon } from '@neondatabase/serverless';

const client = neon(process.env.DATABASE_URL);
const rows = await client.query('select table_name, total, awaiting_first_login, migrated from hash_migration_status order by table_name');

const pad = (v, n) => String(v).padEnd(n);
console.log(pad('table', 14) + pad('rows', 8) + pad('no hash yet', 14) + 'hash migrated');
for (const r of rows) {
  console.log(pad(r.table_name, 14) + pad(r.total, 8) + pad(r.awaiting_first_login, 14) + r.migrated);
}
