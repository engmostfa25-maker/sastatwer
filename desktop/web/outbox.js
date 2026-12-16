/*
 * Offline outbox — one sync layer for every screen that touches money or
 * attendance.
 *
 * The rule it enforces: a screen writes the operation into a local queue with a
 * key generated on this device, then tries to send it. If the network is down,
 * or the answer never arrives, the same key is re-sent until the server answers.
 * The server claims the key in the database before it writes, so a re-send can
 * never produce a second receipt.
 *
 * Usage:
 *   const op = Outbox.push({ scope: 'payment', path: '/api/payments', payload, label });
 *   Outbox.flush();                       // fire and forget
 *   Outbox.onChange((state) => render(state));
 */
(function () {

  /* Storage: the web view's localStorage in a browser, SQLite in the Windows
   * app. OutboxStore (outbox-storage.js) keeps localStorage as the synchronous
   * cache and mirrors every write into SQLite, so nothing below has to care
   * which one is under it. Falls back to plain localStorage when the store is
   * not loaded, so the browser keeps working exactly as before. */
  function storeGet(key) {
    try {
      if (window.OutboxStore) return window.OutboxStore.get(key);
      return localStorage.getItem(key);
    } catch (e) { return null; }
  }
  function storeSet(key, value) {
    try {
      if (window.OutboxStore) { window.OutboxStore.set(key, value); return; }
      localStorage.setItem(key, value);
    } catch (e) {}
  }
  function storeRemove(key) {
    try {
      if (window.OutboxStore) { window.OutboxStore.remove(key); return; }
      localStorage.removeItem(key);
    } catch (e) {}
  }

  var STORE_KEY = 'sas.outbox.v1';
  var DEVICE_KEY = 'sas.deviceId.v1';
  var FLUSH_MS = 20000;
  var listeners = [];
  var handlers = {};   // localId -> callback, memory only: a reload just skips the receipt
  var flushing = false;

  function read() {
    try {
      var raw = storeGet(STORE_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }

  function write(ops) {
    storeSet(STORE_KEY, JSON.stringify(ops));
    emit();
  }

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = new Uint8Array(16);
    (window.crypto || {}).getRandomValues && crypto.getRandomValues(b);
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    var h = [].map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }

  function deviceId() {
    var id = null;
    id = storeGet(DEVICE_KEY);
    if (!id) {
      id = 'dev-' + uuid();
      storeSet(DEVICE_KEY, id);
    }
    return id;
  }

  function state() {
    var ops = read();
    return {
      deviceId: deviceId(),
      pending: ops.filter(function (o) { return o.status === 'pending'; }).length,
      failed: ops.filter(function (o) { return o.status === 'failed'; }).length,
      ops: ops
    };
  }

  function emit() {
    var s = state();
    listeners.forEach(function (fn) { try { fn(s); } catch (e) {} });
  }

  function onChange(fn) { listeners.push(fn); fn(state()); }

  // Queue an operation. Returns the stored op, whose idempotencyKey the caller
  // can show on screen while it waits.
  function push(op, onDone) {
    var ops = read();
    var record = {
      localId: uuid(),
      idempotencyKey: uuid(),
      deviceId: deviceId(),
      scope: op.scope || 'generic',
      path: op.path,
      payload: op.payload || {},
      label: op.label || '',
      createdAt: new Date().toISOString(),
      attempts: 0,
      status: 'pending',
      lastError: null
    };
    record.payload.idempotencyKey = record.idempotencyKey;
    record.payload.deviceId = record.deviceId;
    if (typeof onDone === 'function') handlers[record.localId] = onDone;
    ops.push(record);
    write(ops);
    return record;
  }

  function update(localId, patch) {
    var ops = read().map(function (o) {
      if (o.localId !== localId) return o;
      var next = Object.assign({}, o, patch);
      return next;
    });
    write(ops);
  }

  function remove(localId) {
    write(read().filter(function (o) { return o.localId !== localId; }));
  }

  function send(op) {
    // The queue replays the same request the screen would have made, so it has
    // to carry the same session: a staff route refuses an anonymous replay.
    var headers = { 'Content-Type': 'application/json', 'X-Idempotency-Key': op.idempotencyKey, 'X-Device-Id': op.deviceId };
    try {
      var token = localStorage.getItem('tatweer_token');
      if (token) headers['Authorization'] = 'Bearer ' + token;
      var session = JSON.parse(localStorage.getItem('fp_session') || '{}');
      if (session && session.facilityId) headers['x-facility-id'] = session.facilityId;
    } catch (e) {}
    return fetch(op.path, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(op.payload)
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        return { res: res, data: data };
      });
    });
  }

  function flush() {
    if (flushing) return Promise.resolve(state());
    var ops = read().filter(function (o) { return o.status === 'pending'; });
    if (!ops.length) return Promise.resolve(state());
    flushing = true;
    var chain = Promise.resolve();
    ops.forEach(function (op) {
      chain = chain.then(function () {
        if (!navigator.onLine) return null;
        update(op.localId, { attempts: (op.attempts || 0) + 1 });
        return send(op).then(function (r) {
          if (r.res.ok && r.data && r.data.success !== false) {
            remove(op.localId);
            var done = handlers[op.localId];
            delete handlers[op.localId];
            if (typeof done === 'function') { try { done(r.data); } catch (e) {} }
            return;
          }
          if (r.res.status === 409) return; // same key still in flight; keep it
          if (r.res.status >= 500 || r.res.status === 429) {
            update(op.localId, { lastError: 'HTTP ' + r.res.status });
            return; // retry later
          }
          // A real refusal (validation, permission, out of stock). Retrying will
          // never fix it, so park it for a human instead of looping forever.
          update(op.localId, { status: 'failed', lastError: (r.data && r.data.message) || ('HTTP ' + r.res.status) });
        }).catch(function () {
          update(op.localId, { lastError: 'network' }); // stays pending, retried on the next tick
        });
      });
    });
    return chain.then(function () { flushing = false; return state(); }, function () { flushing = false; return state(); });
  }

  // Drop a parked operation the cashier has decided not to keep.
  function discard(localId) { delete handlers[localId]; remove(localId); }

  window.addEventListener('online', function () { flush(); });
  setInterval(function () { if (navigator.onLine) flush(); }, FLUSH_MS);

  window.Outbox = {
    push: push, flush: flush, pending: function () { return state().pending; },
    failed: function () { return state().failed; }, state: state, onChange: onChange,
    discard: discard, deviceId: deviceId
  };
})();

/*
 * Mirror — the local copy of members and subscriptions, so a QR scan at the door
 * still answers with no internet. The server is the reference: it sends only the
 * rows whose updated_at moved since this device's last successful pull, and the
 * device never writes into the mirror from its own events.
 */
(function () {
  var KEY = 'sas.mirror.v1';
  var META = 'sas.mirror.meta.v1';
  var PROD = 'sas.mirror.products.v1';

  function readAll() {
    try { return JSON.parse(storeGet(KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  function readMeta() {
    try { return JSON.parse(storeGet(META) || '{}') || {}; } catch (e) { return {}; }
  }
  function writeMeta(m) { storeSet(META, JSON.stringify(m)); }

  function pull(facilityCode) {
    var meta = readMeta();
    var url = '/api/sync/pull?facilityId=' + encodeURIComponent(facilityCode || '')
      + '&since=' + encodeURIComponent(meta.since || '1970-01-01T00:00:00Z');
    return fetch(url, { headers: { Accept: 'application/json' } }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json().then(function (data) {
        if (!data || data.success !== true) throw new Error((data && data.message) || 'pull failed');
        var all = readAll();
        (data.members || []).forEach(function (m) { all[m.code] = m; });
        storeSet(KEY, JSON.stringify(all));
        if (data.products) {
          storeSet(PROD, JSON.stringify(data.products));
        }
        writeMeta({ since: data.serverTime, lastSyncAt: new Date().toISOString(), lastError: null, count: Object.keys(all).length });
        return data;
      });
    }).catch(function (e) {
      writeMeta(Object.assign(readMeta(), { lastError: String(e.message || e) }));
      throw e;
    });
  }

  // The device remembers the last scan per member, so a gym with no internet
  // cannot check the same person in twice on the same day, and the door can show
  // when that member was last seen. The day is the gym's own day (Africa/Cairo),
  // the same clock the server uses, so 11:59 pm and 12:01 am are two days even
  // when the phone is still on UTC.
  function localDay(d) {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d || new Date());
    } catch (e) {
      var n = d || new Date();
      return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
    }
  }
  function markCheckedIn(code, allowed) {
    var at = new Date().toISOString();
    var rec = { day: localDay(), at: at, allowed: allowed !== false };
    storeSet('sas.checkin.' + code, JSON.stringify(rec));
    return rec;
  }
  function lastScan(code) {
    try {
      var raw = storeGet('sas.checkin.' + code);
      if (!raw) return null;
      var rec = JSON.parse(raw);
      if (typeof rec === 'string') rec = { day: rec, at: null, allowed: true };
      return rec;
    } catch (e) { return null; }
  }
  function checkedInToday(code) {
    var rec = lastScan(code);
    return Boolean(rec && rec.day === localDay() && rec.allowed !== false);
  }

  // The door scan: does this member exist locally, and is the subscription valid?
  // Valid means active status and an end date that has not passed. A member with
  // no end date on file answers "unknown" rather than a made-up yes.
  function checkMember(code) {
    var all = readAll();
    var m = all[code];
    if (!m) return { found: false };
    var today = new Date().toISOString().slice(0, 10);
    var valid = null;
    if (m.status && m.endDate) valid = (m.status === 'active' && m.endDate >= today);
    return {
      found: true, name: m.name, status: m.status, endDate: m.endDate,
      daysLeft: m.daysLeft, valid: valid, plan: m.plan, updatedAt: m.updatedAt
    };
  }

  function products() {
    try { return JSON.parse(storeGet(PROD) || '[]') || []; } catch (e) { return []; }
  }

  window.Mirror = {
    pull: pull, checkMember: checkMember, meta: readMeta, products: products,
    markCheckedIn: markCheckedIn, checkedInToday: checkedInToday, lastScan: lastScan, localDay: localDay,
    size: function () { return Object.keys(readAll()).length; }
  };
})();
