/*
 * Runs first inside the Windows app, before the console's own scripts.
 *
 * Three jobs, all of them about making the site behave like a desktop program:
 *   1. SQLite instead of browser storage: exposes the small window.__TAURI__.sql
 *      surface that outbox-storage.js already knows how to use, so the queue and
 *      the local member mirror land in a real database file.
 *   2. The same API: relative /api calls go to the production origin, because
 *      the page is served from the app's own protocol, not from the site.
 *   3. Honest online state: navigator.onLine is true whenever a cable is plugged
 *      in, even with no internet, so the app pings the API and reports what is
 *      actually reachable.
 */
(function () {
  var API_ORIGIN = 'https://sas-dusky.vercel.app';

  /* The Tauri global is not always on the page yet when this file runs: the
   * app injects it around document start, and a redirect can beat it. Waiting
   * for it is the difference between the queue reaching SQLite and the app
   * quietly falling back to the web view's own storage. */
  function whenTauri(callback) {
    var tries = 0;
    (function look() {
      if (window.__TAURI__ && window.__TAURI__.core && window.__TAURI__.core.invoke) return callback(true);
      if (++tries > 150) return callback(false);
      setTimeout(look, 20);
    })();
  }

  whenTauri(function (inTauri) {
  window.TatweerDesktop = { shell: inTauri ? 'tauri' : 'browser', apiOrigin: API_ORIGIN };
  if (!inTauri) return; // the browser keeps working exactly as it does today
  var sqlInvoke = window.__TAURI__.core.invoke;
  sqlInvoke('app_log', { message: 'shim-tauri-ready' });

  /* 1. SQLite ------------------------------------------------------------- */
  if (!window.__TAURI__.sql) {
    var db = {
      execute: function (query, values) {
        return sqlInvoke('plugin:sql|execute', { db: 'sqlite:tatweer.db', query: query, values: values || [] });
      },
      select: function (query, values) {
        return sqlInvoke('plugin:sql|select', { db: 'sqlite:tatweer.db', query: query, values: values || [] });
      },
      close: function () {
        return sqlInvoke('plugin:sql|close', { db: 'sqlite:tatweer.db' });
      }
    };
    window.__TAURI__.sql = {
      /* The database has to be opened through the plugin before any query runs:
       * execute and select look the handle up by its path, and answer with an
       * error when nothing opened it. This was the bug the first Windows build
       * found: the queue table existed, and every write failed silently. */
      load: function (path) {
        var name = path || 'sqlite:tatweer.db';
        return sqlInvoke('plugin:sql|load', { db: name }).then(function () { return db; });
      }
    };
  }

  /* 2. The same API ------------------------------------------------------- */
  var toAbsolute = function (url) {
    if (typeof url !== 'string') return url;
    if (url.charAt(0) !== '/') return url;
    if (url.indexOf('//') === 0) return url;
    return API_ORIGIN + url;
  };

  var nativeFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    if (typeof input === 'string') input = toAbsolute(input);
    else if (input && input.url && input.url.indexOf(window.location.origin + '/') === 0) {
      var abs = toAbsolute(input.url.slice(window.location.origin.length));
      if (abs !== input.url) input = new Request(abs, input);
    }
    return nativeFetch(input, init);
  };

  var nativeOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    var args = Array.prototype.slice.call(arguments);
    args[1] = toAbsolute(url);
    return nativeOpen.apply(this, args);
  };

  /* 3. Real online state -------------------------------------------------- */
  var netOk = true;
  try {
    Object.defineProperty(Navigator.prototype, 'onLine', {
      configurable: true,
      get: function () { return netOk; }
    });
  } catch (e) {}

  function probe() {
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 6000) : null;
    return nativeFetch(API_ORIGIN + '/api/health', { method: 'GET', cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
      .then(function (res) { if (timer) clearTimeout(timer); return !!res && res.status < 500; })
      .catch(function () { if (timer) clearTimeout(timer); return false; });
  }

  function setNet(ok) {
    if (ok === netOk) return;
    netOk = ok;
    window.dispatchEvent(new Event(ok ? 'online' : 'offline'));
    log(ok ? 'network: online' : 'network: offline');
  }

  function log(message) {
    try { sqlInvoke('app_log', { message: String(message) }); } catch (e) {}
  }

  window.addEventListener('online', function () { if (!netOk) probe().then(setNet); });

  /* Self-test mode (--selftest on the command line): the console is opened with
   * ?selftest=1, a payment is queued with the network cut, and the row is read
   * back out of SQLite. It exists so a Windows runner can prove the app's own
   * storage path without a person at the keyboard. */
  var selftest = /[?&]selftest=1/.test(window.location.search);
  var selftestVerify = /[?&]selftest=verify/.test(window.location.search);
  if (selftestVerify) {
    /* A crash or a Windows update can take the web view's own storage with it.
     * Wipe it here so whatever comes back can only have come from SQLite. */
    try {
      Object.keys(localStorage).forEach(function (k) { if (k.indexOf('sas.') === 0) localStorage.removeItem(k); });
    } catch (e) {}
  }
  if (selftest) {
    try {
      /* Keep the console on screen instead of bouncing to the login page: the
       * point here is the storage layer, not the sign-in. */
      localStorage.setItem('tatweer_token', 'selftest');
      localStorage.setItem('fp_session', JSON.stringify({ facilityId: 'SELFTEST', role: 'admin', name: 'selftest' }));
    } catch (e) {}
  }
  function showStatus(text) {
    try {
      var el = document.getElementById('status');
      if (el) el.textContent = text;
    } catch (e) {}
  }

  /* One explicit line about the database, with the plugin's own words when it
   * refuses: without it a failing load only shows up as an anonymous error. */
  sqlInvoke('plugin:sql|load', { db: 'sqlite:tatweer.db' })
    .then(function () { log('sql-load ok'); })
    .catch(function (e) {
      log('sql-load failed: ' + (typeof e === 'string' ? e : (e && e.message) || JSON.stringify(e)));
    });

  probe().then(function (ok) {
    netOk = ok;
    if (!ok) window.dispatchEvent(new Event('offline'));
    return ok;
  }).then(function (ok) {
    /* Pull what SQLite holds back into the running page, then drain the queue
     * once so a day's offline work leaves the moment the app sees the network. */
    if (!window.OutboxStore) return;
    return window.OutboxStore.hydrate().then(function (r) {
      log('sqlite-ready backend=' + r.backend + ' restored=' + r.restored + ' online=' + ok);
      if (window.Outbox) {
        window.dispatchEvent(new Event('outbox:hydrated'));
        if (selftest) return runSelftest();
        if (selftestVerify) {
          return sqlInvoke('plugin:sql|select', { db: 'sqlite:tatweer.db', query: 'select v from kv where k = ?', values: ['sas.outbox.v1'] })
            .then(function (rows) {
              var ops = 0;
              try { ops = rows && rows[0] ? JSON.parse(rows[0].v).length : 0; } catch (e) {}
              log('verify-done pending=' + window.Outbox.pending() + ' rows_in_sqlite=' + ops);
            })
            .catch(function (e) { log('verify-failed ' + (typeof e === 'string' ? e : (e && e.message))); });
        }
        if (ok) window.Outbox.flush();
      }
    });
  }).catch(function (e) { log('shim-error ' + (typeof e === 'string' ? e : (e && e.message) || JSON.stringify(e))); });


  function runSelftest() {
    if (!window.Outbox || !window.OutboxStore) { log('selftest-unavailable'); return; }
    /* The network is cut for the payment route only, so the queue has to keep
     * it: this is the underground gym with no signal. */
    var realFetch = window.fetch;
    window.fetch = function (input, init) {
      var url = typeof input === 'string' ? input : (input && input.url) || '';
      if (url.indexOf('/api/payments') > -1) return Promise.reject(new Error('selftest: offline'));
      return realFetch(input, init);
    };
    var op = window.Outbox.push({
      scope: 'payment',
      path: '/api/payments',
      payload: { amount: 250, method: 'cash', memberId: 'SELFTEST-MEMBER', note: 'selftest: offline collection' },
      label: 'selftest'
    });
    log('selftest-queued key=' + op.idempotencyKey);
    /* Read it straight back: the console's own session check sends the page to
     * the login screen a second or two in, and that takes the script context
     * with it. */
    return new Promise(function (resolve) { setTimeout(resolve, 400); }).then(function () {
      return sqlInvoke('plugin:sql|select', {
        db: 'sqlite:tatweer.db',
        query: 'select v from kv where k = ?',
        values: ['sas.outbox.v1']
      }).then(function (rows) {
        var ops = 0;
        try { ops = rows && rows[0] ? JSON.parse(rows[0].v).length : 0; } catch (e) {}
        log('selftest-done pending=' + window.Outbox.pending() + ' rows_in_sqlite=' + ops);
        showStatus('selftest-done pending=' + window.Outbox.pending() + ' rows_in_sqlite=' + ops);
      });
    }).catch(function (e) {
      log('selftest-failed ' + (typeof e === 'string' ? e : (e && e.message) || JSON.stringify(e)));
    });
  }

  setInterval(function () { probe().then(setNet); }, 20000);
  });
})();
