// שומר את האפליקציה במכשיר כדי שתיפתח גם בלי אינטרנט. גרסה חדשה נטענת בפתיחה הבאה.
const V = 'yakar-f2f0a0e682', CORE = ["./", "css/app.css", "fonts/google-sans-hebrew.woff2", "fonts/google-sans-latin.woff2", "icon-180.png", "icon-192.png", "icon.png", "js/calendar.js", "js/icons.js", "js/main.js", "js/now.js", "js/pages.js", "js/pay.js", "js/payview.js", "js/reader.js", "js/shifts.js", "js/sky.js", "js/slipcheck.js", "js/slipview.js", "js/store.js", "js/ui.js", "js/vendor/pdf.min.js", "js/vendor/pdf.worker.min.js", "js/vendor/preact.js", "js/work.js", "manifest.webmanifest"];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('yakar-') && k !== V && k !== 'yakar-ocr').map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const name = u.pathname.includes('/ocr/') ? 'yakar-ocr' : V;
  e.respondWith(caches.open(name).then(async c => {
    const hit = await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true }); if (hit) return hit;
    const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r;
  }));
});
