/* Кеш для швидкого повторного запуску й роботи без мережі. Ресурси (модель, бібліотеки, мітка) – cache-first,
   код сторінки – network-first. При оновленні змініть номер версії. */
const V = "karpaty-ar-v3";
self.addEventListener("install", e => { self.skipWaiting(); });
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url); if (r.method !== "GET" || u.origin !== location.origin || u.pathname.endsWith("/info.json")) return;
  const heavy = /\/(assets|vendor)\/|marker\.png$/.test(u.pathname);
  if (heavy) e.respondWith(caches.open(V).then(c => c.match(r).then(h => h || fetch(r).then(n => { if (n.ok) c.put(r, n.clone()); return n; }))));
  else e.respondWith(fetch(r).then(n => { if (n.ok) { const k = n.clone(); caches.open(V).then(c => c.put(r, k)); } return n; }).catch(() => caches.match(r)));
});
