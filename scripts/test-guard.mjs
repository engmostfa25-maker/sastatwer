// Write tests never touch production.
//
// A test that writes must point at TEST_DATABASE_URL, and that URL is refused
// when it is the production connection in any form: the same string as
// DATABASE_URL, or the production host with the production database name. The
// only exception is a separate database on the same host whose name ends in
// _test, which is where the switch tests run.

const PRODUCTION_HOSTS = [
  process.env.PROD_DB_HOST || 'ep-little-sea-bdfzy2kg-pooler.c-8.us-east-2.aws.neon.tech'
];

export function testDatabaseUrl() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error('TEST_DATABASE_URL is not set: write tests must never fall back to DATABASE_URL');
  }
  if (process.env.DATABASE_URL && url === process.env.DATABASE_URL) {
    throw new Error('refusing to run: TEST_DATABASE_URL is the production DATABASE_URL');
  }
  let parsed;
  try { parsed = new URL(url); } catch { throw new Error('TEST_DATABASE_URL is not a valid URL'); }
  const host = parsed.hostname;
  const db = parsed.pathname.replace(/^\//, '');
  if (PRODUCTION_HOSTS.some((h) => host === h) && !/_test$/.test(db)) {
    throw new Error(`refusing to run: ${host}/${db} is the production database`);
  }
  return url;
}
