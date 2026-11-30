// Udhaar Chase service worker: offline shell + daily nudge notifications.
const SHELL = 'vk-shell-v45';
self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(['./', 'index.html', 'manifest.json', 'icon-192.png', 'icon-512.png'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('vk-shell') && k !== SHELL).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  // Cache our own files and the Firebase SDK, so the app (and sign-in state) opens offline.
  if (u.pathname.endsWith('.mp4')) return; // stream the demo video, never cache it
  if (e.request.method !== 'GET' || !(u.origin === location.origin || (u.hostname === 'www.gstatic.com' && u.pathname.startsWith('/firebasejs/')) || u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com')) return;
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(SHELL).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});
const localISO = d => d.toLocaleDateString('en-CA');
async function maybeNudge() {
  const c = await caches.open('vk-nudge');
  const res = await c.match('nudge.json');
  if (!res) return;
  const n = await res.json();
  if (!n.enabled) return;
  const now = new Date(), today = localISO(now);
  const [h, m] = (n.time || '10:00').split(':').map(Number);
  const key = today + '@' + (n.time || '10:00');
  if (n.last === key || now.getHours() * 60 + now.getMinutes() < h * 60 + m) return;
  await self.registration.showNotification(n.title, { body: n.body, icon: 'icon-192.png', badge: 'icon-192.png', tag: 'daily-nudge', renotify: true, vibrate: [200, 100, 200] });
  n.last = key;
  await c.put('nudge.json', new Response(JSON.stringify(n)));
  (await self.clients.matchAll()).forEach(cl => cl.postMessage('nudge-shown'));
}
// Morning push from the server: show this phone's own summary (no customer data travels).
self.addEventListener('push', e => e.waitUntil((async () => {
  let n = null;
  try { const res = await (await caches.open('vk-nudge')).match('nudge.json'); if (res) n = await res.json(); } catch (err) {}
  if (n && n.enabled === false) return;
  await self.registration.showNotification(n ? n.title : 'Udhaar Chase', { body: n ? n.body : 'See who to chase today.', icon: 'icon-192.png', badge: 'icon-192.png', tag: 'daily-nudge', renotify: true });
  if (n) { const today = localISO(new Date()); n.last = today + '@' + (n.time || '10:00'); await (await caches.open('vk-nudge')).put('nudge.json', new Response(JSON.stringify(n))); }
})()));
self.addEventListener('periodicsync', e => { if (e.tag === 'daily-nudge') e.waitUntil(maybeNudge()); });
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const w = list.find(c => 'focus' in c);
    return w ? w.focus() : self.clients.openWindow('./');
  }));
});
