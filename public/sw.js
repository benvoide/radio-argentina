/* Service worker de Radio Argentina.
 * - Recursos estáticos (assets con hash, íconos): cache-first.
 * - Navegación: network-first con respaldo del index en caché (uso sin conexión).
 * - Catálogo (stations.json, metadata-capabilities.json, station-format.json): network-first con respaldo en caché.
 * - Estados dinámicos (status.json, manifest.json): network-first; el respaldo solo se usa si tiene < 2 h
 *   (la app además ignora estados vencidos según expiresAt). Nunca se almacena audio.
 */
const VERSION = 'v2';
const STATIC = `ra-static-${VERSION}`;
const DATA = `ra-data-${VERSION}`;
const DYNAMIC_MAX_AGE_MS = 2 * 60 * 60 * 1000;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(STATIC).then((c) => c.addAll(['./', './index.html', './manifest.webmanifest', './icons/icon.svg'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => ![STATIC, DATA].includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

async function stamp(res) {
  const body = await res.clone().blob();
  const headers = new Headers(res.headers);
  headers.set('x-sw-cached-at', String(Date.now()));
  return new Response(body, { status: res.status, statusText: res.statusText, headers });
}

async function networkFirst(req, cacheName, maxAge) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(req);
    if (res.ok) await cache.put(req, await stamp(res));
    return res;
  } catch (err) {
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) {
      const at = Number(hit.headers.get('x-sw-cached-at') || 0);
      if (!maxAge || Date.now() - at < maxAge) return hit;
    }
    throw err;
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) await cache.put(req, res.clone());
  return res;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // streams y logos externos: sin intervención
  if (req.destination === 'audio' || req.headers.has('range')) return;
  if (req.mode === 'navigate') {
    e.respondWith(networkFirst(req, STATIC, 0).catch(() => caches.match('./index.html')));
    return;
  }
  if (/\/data\/(status|manifest)\.json$/.test(url.pathname)) {
    e.respondWith(networkFirst(req, DATA, DYNAMIC_MAX_AGE_MS));
    return;
  }
  if (/\/data\/.+\.json$/.test(url.pathname)) {
    e.respondWith(networkFirst(req, DATA, 0));
    return;
  }
  if (/\/assets\/|\/icons\/|manifest\.webmanifest$/.test(url.pathname)) {
    e.respondWith(cacheFirst(req));
  }
});
