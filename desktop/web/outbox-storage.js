/*
 * Storage for the outbox and the local mirror.
 *
 * One interface, two backends:
 *   - the browser / the web view of the Windows app: localStorage
 *   - the Windows app with the Tauri SQL plugin: SQLite, so the queue survives a
 *     crash, a power cut and a Windows update, not just a tab close.
 *
 * Nothing above this file knows which backend is in use: outbox.js asks for
 * get/set and the keys are the same either way, so the mobile app can use the
 * same three functions over its own SQLite.
 *
 * The SQLite path is written but NOT run here: there is no Windows machine in
 * this environment. It is the piece that turns on the moment the Tauri shell
 * exists.
 */
(function () {
  var TABLE = 'kv';
  var ready = null;
  var db = null;

  function tauriSql() {
    return (window.__TAURI__ && window.__TAURI__.sql) || null;
  }

  async function open() {
    var s = tauriSql();
    if (!s) return null;
    if (db) return db;
    db = await s.load('sqlite:tatweer.db');
    await db.execute('create table if not exists ' + TABLE + ' (k text primary key, v text not null, updated_at text not null)');
    return db;
  }

  /* A failing SQLite write must not disappear: it would leave the queue in the
   * web view only, which is the thing this file exists to prevent. */
  /* Tauri rejects with a plain string, so e.message is undefined and the real
   * reason never reached the log. Keep whatever we were given. */
  function describe(e) {
    if (e === null || e === undefined) return String(e);
    if (typeof e === 'string') return e;
    if (e.message) return e.message;
    try { return JSON.stringify(e); } catch (err) { return String(e); }
  }

  function fail(message) {
    try {
      if (window.__TAURI__ && window.__TAURI__.core && window.__TAURI__.core.invoke) {
        window.__TAURI__.core.invoke('app_log', { message: 'sqlite-error ' + message });
      } else {
        console.error('sqlite-error ' + message);
      }
    } catch (e) {}
  }

  var Store = {
    backend: function () { return tauriSql() ? 'sqlite' : 'localStorage'; },

    // Synchronous on purpose: outbox.js reads its queue while rendering.
    get: function (key) {
      var raw = null;
      try { raw = localStorage.getItem(key); } catch (e) { raw = null; }
      return raw;
    },

    set: function (key, value) {
      try { localStorage.setItem(key, value); } catch (e) {}
      // Mirror it into SQLite when the shell is there, so the next launch reads
      // the same state even if the web view storage was cleared.
      if (tauriSql()) {
        open().then(function (d) {
          return d.execute(
            'insert into ' + TABLE + ' (k, v, updated_at) values (?, ?, ?) ' +
            'on conflict(k) do update set v = excluded.v, updated_at = excluded.updated_at',
            [key, value, new Date().toISOString()]
          );
        }).catch(function (e) { fail('write ' + describe(e)); });
      }
    },

    remove: function (key) {
      try { localStorage.removeItem(key); } catch (e) {}
      if (tauriSql()) {
        open().then(function (d) { return d.execute('delete from ' + TABLE + ' where k = $1', [key]); }).catch(function (e) { fail('write ' + describe(e)); });
      }
    },

    // Called once at startup by the shell: pulls whatever SQLite holds back into
    // the running app when the web view starts empty.
    hydrate: async function () {
      var d = await open();
      if (!d) return { backend: 'localStorage', restored: 0 };
      var rows = await d.select('select k, v from ' + TABLE);
      var restored = 0;
      (rows || []).forEach(function (r) {
        if (localStorage.getItem(r.k) === null) { localStorage.setItem(r.k, r.v); restored += 1; }
      });
      return { backend: 'sqlite', restored: restored };
    }
  };

  window.OutboxStore = Store;
})();
