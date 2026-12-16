// Service worker for the employee app. The gym is underground and the phone
// loses signal at the door, so the shell itself has to open with no network:
// the page, the offline queue and the manifest are cached on first visit and
// served from the device after that. API calls are never cached — a stale
// attendance list read as live would be worse than no list at all.
const CACHE = 'sas-staff-v1';
const SHELL = ['/staff.html', '/outbox.js', '/manifest.json', '/logo.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return; // never serve an API answer from cache

  const isShell = SHELL.includes(url.pathname) || url.pathname === '/' || url.pathname === '/staff';
  if (!isShell) return;

  event.respondWith(
    caches.match(request).then((hit) => {
      const network = fetch(request).then((res) => {
        if (res && res.ok) caches.open(CACHE).then((cache) => cache.put(request, res.clone()));
        return res;
      }).catch(() => hit);
      return hit || network;
    })
  );
});
