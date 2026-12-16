/*
 * Proves the storage layer the Windows app uses, without a Windows machine:
 * the real outbox.js and outbox-storage.js, loaded as they are, with a real
 * SQLite file behind the same `window.__TAURI__.sql` surface the app provides.
 *
 * What it checks:
 *   1. A payment queued with no network is written into SQLite (the kv table).
 *   2. The web view's own storage is wiped and the queue comes back from SQLite
 *      on the next launch (OutboxStore.hydrate), so a crash or a Windows update
 *      does not lose a day's work.
 *   3. When the network returns, every queued operation is delivered exactly
 *      once, and a second flush sends nothing (no duplicate receipt).
 */
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..');
const DB = join(tmpdir(), 'tatweer-offline-test.db');
rmSync(DB, { force: true });
rmSync(DB + '-wal', { force: true });
rmSync(DB + '-shm', { force: true });

const results = [];
const check = (name, ok, detail) => {
  results.push({ name, ok, detail });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (detail ? '  [' + detail + ']' : ''));
};

/* The SQLite the app talks to, behind the same invoke surface Tauri exposes. */
const db = new DatabaseSync(DB);
db.exec('create table if not exists kv (k text primary key, v text not null, updated_at text not null)');

const invoke = async (cmd, args) => {
  if (cmd === 'plugin:sql|execute') {
    const stmt = db.prepare(args.query);
    stmt.run(...(args.values || []));
    return { rowsAffected: 1 };
  }
  if (cmd === 'plugin:sql|select') {
    return db.prepare(args.query).all(...(args.values || []));
  }
  if (cmd === 'plugin:sql|close') return null;
  return null;
};

/* A launch of the app: its own storage (which we can wipe), the shim's SQLite
 * surface, and a network we control. */
function launch({ online, fetchImpl, wipeStorage }) {
  const store = new Map();
  const listeners = {};
  const sandbox = {
    console,
    JSON,
    Date,
    Math,
    Promise,
    Object,
    Array,
    String,
    Number,
    Error,
    Uint8Array,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    Event: class { constructor(t) { this.type = t; } },
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k)
    },
    navigator: { onLine: online },
    crypto: { randomUUID: () => crypto.randomUUID() },
    fetch: fetchImpl,
    addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); },
    dispatchEvent: (e) => { (listeners[e.type] || []).forEach((fn) => fn(e)); return true; },
    /* Exactly what desktop-shim.js installs in the app before any page script
     * runs: the small sql surface outbox-storage.js expects. */
    __TAURI__: {
      core: { invoke },
      sql: {
        load: () => Promise.resolve({
          execute: (query, values) => invoke('plugin:sql|execute', { db: 'sqlite:tatweer.db', query, values: values || [] }),
          select: (query, values) => invoke('plugin:sql|select', { db: 'sqlite:tatweer.db', query, values: values || [] }),
          close: () => invoke('plugin:sql|close', { db: 'sqlite:tatweer.db' })
        })
      }
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  for (const file of ['outbox-storage.js', 'outbox.js']) {
    vm.runInContext(readFileSync(join(root, file), 'utf8'), sandbox, { filename: file });
  }
  return { sandbox, store, wiped: wipeStorage ? store.size : null };
}

const tick = (ms = 250) => new Promise((r) => setTimeout(r, ms));

/* ---- 1. offline: three collections queued, nothing reaches the network ---- */
let sentWhileOffline = 0;
const offlineFetch = () => { sentWhileOffline += 1; return Promise.reject(new Error('offline')); };
const first = launch({ online: false, fetchImpl: offlineFetch });

const amounts = [300, 450, 1200];
for (const amount of amounts) {
  first.sandbox.Outbox.push({ scope: 'payment', path: '/api/payments', payload: { amount, method: 'cash' }, label: 'تحصيل ' + amount });
}
await tick();

const queued = first.sandbox.Outbox.pending();
check('three offline collections sit in the queue', queued === 3, 'pending=' + queued);
check('nothing was sent while offline', sentWhileOffline === 0, 'attempts=' + sentWhileOffline);

const kvRows = db.prepare('select k, v from kv').all();
const queueRow = kvRows.find((r) => r.k === 'sas.outbox.v1');
const inSqlite = queueRow ? JSON.parse(queueRow.v) : [];
check('the queue is in SQLite, not just the web view', inSqlite.length === 3, 'rows in kv=' + kvRows.length + ', ops=' + inSqlite.length);
check('each operation carries a device-generated idempotency key', inSqlite.every((o) => /^[0-9a-f-]{36}$/.test(o.idempotencyKey || '')), 'keys=' + inSqlite.map((o) => o.idempotencyKey.slice(0, 8)).join(','));

/* ---- 2. relaunch with the web view storage wiped ------------------------- */
const receipts = new Map();
let accepted = 0;
const onlineFetch = async (path, init) => {
  const key = (init && init.headers && init.headers['X-Idempotency-Key']) || 'none';
  if (receipts.has(key)) return { ok: false, status: 409, json: async () => ({ success: false, message: 'duplicate' }) };
  receipts.set(key, true);
  accepted += 1;
  return { ok: true, status: 201, json: async () => ({ success: true, receipt: 'R-' + accepted }) };
};

const second = launch({ online: true, fetchImpl: onlineFetch, wipeStorage: true });
const restored = await second.sandbox.OutboxStore.hydrate();
const afterRestart = second.sandbox.Outbox.pending();
check('after a relaunch the queue is restored from SQLite', restored.backend === 'sqlite' && afterRestart === 3, 'backend=' + restored.backend + ', restored keys=' + restored.restored + ', pending=' + afterRestart);

/* ---- 3. the network comes back ----------------------------------------- */
await second.sandbox.Outbox.flush();
const left = second.sandbox.Outbox.pending();
check('every queued collection was delivered', accepted === 3, 'accepted=' + accepted);
check('the queue is empty after the sync', left === 0, 'pending=' + left);
check('no operation was sent twice', receipts.size === 3, 'keys seen by the server=' + receipts.size);

await second.sandbox.Outbox.flush();
check('a second sync sends nothing', accepted === 3, 'accepted=' + accepted);

const finalRows = db.prepare('select v from kv where k = ?').all('sas.outbox.v1');
const finalOps = finalRows[0] ? JSON.parse(finalRows[0].v) : [];
check('SQLite holds the drained queue too', finalOps.length === 0, 'ops in sqlite=' + finalOps.length);

const failed = results.filter((r) => !r.ok);
console.log('\n' + (results.length - failed.length) + '/' + results.length + ' checks passed');
db.close();
process.exit(failed.length ? 1 : 0);
