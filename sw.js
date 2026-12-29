// שומר את האפליקציה במכשיר כדי שתיפתח גם בלי אינטרנט. גרסה חדשה נטענת בפתיחה הבאה.
const V = 'yakar-20c9573bf1', CORE = ["./", "css/app.css", "fonts/google-sans-hebrew.woff2", "fonts/google-sans-latin.woff2", "icon-180.png", "icon-192.png", "icon.png", "js/calendar.js", "js/cloud.js", "js/icons.js", "js/main.js", "js/now.js", "js/overtime.js", "js/pages.js", "js/pay.js", "js/payview.js", "js/reader.js", "js/remind.js", "js/report.js", "js/shifts.js", "js/sky.js", "js/slipcheck.js", "js/slipview.js", "js/store.js", "js/ui.js", "js/vendor/pdf.min.js", "js/vendor/pdf.worker.min.js", "js/vendor/preact.js", "js/whatif.js", "js/work.js", "manifest.webmanifest"];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
// הגרסאות הראשונות לא ידעו לרענן את עצמן, ולכן כאן מרעננים אותן מבחוץ. מהגרסה הזאת והלאה הדף עושה את זה לבד
const FIRST = ['yakar-b29fe7cc08', 'yakar-b9654d3013', 'yakar-f2f0a0e682'];
self.addEventListener('activate', e => e.waitUntil((async () => {
  const old = (await caches.keys()).filter(k => k.startsWith('yakar-') && k !== V && k !== 'yakar-ocr'); await Promise.all(old.map(k => caches.delete(k))); await self.clients.claim();
  if (old.some(k => FIRST.includes(k))) for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {});
})()));
self.addEventListener('push', e => {
  let n = {}; try { n = e.data.json().notification; } catch { /* הודעה בלי תוכן */ }
  e.waitUntil(self.registration.showNotification(n.title || 'זמן יקר', { body: n.body, tag: n.tag, renotify: !!n.tag, lang: 'he', dir: 'rtl', icon: 'icon-192.png' }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => { const c = l.find(c => c.url.startsWith(self.registration.scope)); return c ? c.focus() : self.clients.openWindow('./#now'); }));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const name = u.pathname.includes('/ocr/') ? 'yakar-ocr' : V;
  e.respondWith(caches.open(name).then(async c => {
    const hit = await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true }); if (hit) return hit;
    const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r;
  }));
});
