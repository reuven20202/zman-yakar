// תזכורות לכניסה וליציאה. הטלפון מחשב את זמני התזכורת, והשרת רק שולח אותן כשהאפליקציה סגורה.
// נשלחים לשרת: כתובת ההתראות של המכשיר ורשימת זמנים. לא נשלחים שכר, שעות, שמות או מקום עבודה.
import { html, useState, useEffect, useApp, Icon, Sheet, Block, Seg, Toggle } from './ui.js';
import { MIN, HOUR, dayKey, addDays, parse, weekday } from './calendar.js';
import { missingDays, routineShift } from './pay.js';

const API = 'https://zman-yakar-reminders.reuven20202.workers.dev', VAPID = 'BBesvIzvPIED2le4b464eRF3KtePZvHMNDiMEnuu85PTR2reh1Nmg7PyXLoQMVFYmFskut2PSvqJzTypto1HU2w', KEY = 'yakar:remind', AHEAD = 45;
export const DEFAULTS = { in: 5, out: 5, again: true };

// הזמנים ל-45 הימים הקרובים, לפי השגרה, בלי חגים, חופשות וימים שכבר נרשמו
export function planReminders(state, p, now = Date.now()) {
  const today = dayKey(new Date(now)), out = [], add = (at, kind) => at > now && out.push([at, kind]), L = state.live, liveDay = L?.start.slice(0, 10);
  if (L) {
    const job = state.jobs.find(j => j.id === L.job), end = job?.routine?.on ? +parse(routineShift(job, liveDay).end) : 0, at = (end > +parse(L.start) && job.routine.days.includes(weekday(liveDay)) ? end : +parse(L.start) + (job?.absHours || 8) * HOUR) + p.out * MIN;
    add(at, 'out'); if (p.again) add(at + 30 * MIN, 'out2');
  }
  for (const { job, key } of missingDays(state, today, addDays(today, AHEAD))) {
    if (key === liveDay) continue; const s = routineShift(job, key), a = +parse(s.start) + p.in * MIN;
    add(a, 'in'); if (p.again) { add(a + 15 * MIN, 'in2'); add(+parse(s.end) + p.out * MIN, 'miss'); }
  }
  return out.sort((a, b) => a[0] - b[0]).slice(0, 280);
}

/* ---------- המכשיר הזה ---------- */
const load = () => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return { ...DEFAULTS }; } }, store = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* בלי אחסון אין תזכורות */ } };
export const canRemind = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const post = async (path, body) => { const r = await fetch(API + path, { method: 'POST', body: JSON.stringify(body), keepalive: true }); if (!r.ok) throw new Error('server ' + r.status); return r.json(); };
async function subscribe() {
  const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(VAPID) }), j = sub.toJSON();
  return { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth };
}
let busy = null, again = null;
// שולח רק כשמשהו השתנה, או פעם ביום כדי להאריך את הרשימה. בלי רשת מנסים שוב כשהיא חוזרת
export async function syncReminders(state, { force = false, test = false } = {}) {
  const p = load(); if (!p.on || !canRemind()) return true;
  if (busy) { again = { state, force, test }; return busy; }
  busy = (async () => {
    try {
      if (Notification.permission !== 'granted') return false;
      const plan = planReminders(state, p), mark = dayKey(new Date()) + JSON.stringify(plan); if (!force && !test && mark === p.mark) return true;
      await post('/plan', { id: p.id, sub: await subscribe(), plan, test }); store({ ...load(), mark, late: false }); return true;
    } catch (e) { console.info('remind', e.message); store({ ...load(), mark: null, late: true }); return false; }
  })();
  const ok = await busy; busy = null; if (again) { const a = again; again = null; return syncReminders(a.state, a); } return ok;
}
export const remindLine = () => { const p = load(); return !p.on ? 'כשלא נרשמה כניסה או יציאה' : globalThis.Notification?.permission !== 'granted' ? 'ההתראות חסומות בטלפון' : p.late ? 'השינוי האחרון עוד לא נשלח, צריך אינטרנט' : 'פועלות'; };
export function useReminders(state, ready) {
  useEffect(() => { if (!ready || self.claude) return; const t = setTimeout(() => syncReminders(state), 400); return () => clearTimeout(t); }, [ready, state.live, state.shifts, state.jobs, state.skips]);
  useEffect(() => { if (!ready || self.claude) return; const f = () => document.visibilityState === 'visible' && syncReminders(state); addEventListener('online', f); document.addEventListener('visibilitychange', f); return () => { removeEventListener('online', f); document.removeEventListener('visibilitychange', f); }; }, [ready, state]);
}

/* ---------- המסך ---------- */
const WHEN = [[0, 'בדיוק'], [5, '5 דק׳'], [10, '10 דק׳'], [15, '15 דק׳']];
export function RemindSheet({ onClose }) {
  const { state, toast, open } = useApp(), [p, setP] = useState(load), [wait, setWait] = useState(false), [err, setErr] = useState(null), routine = state.jobs.some(j => j.routine?.on);
  const set = async x => { const n = { ...load(), ...x }; store(n); setP(n); if (n.on && !await syncReminders(state, { force: true })) setErr('השינוי נשמר, אבל לא הגיע לשרת. הוא יישלח כשיהיה חיבור.'); else setErr(null); };
  const turnOn = async () => {
    setErr(null); const ask = Notification.requestPermission(); setWait(true); // הבקשה חייבת לצאת ישר מהלחיצה
    try {
      if (await ask !== 'granted') return setErr('ההתראות לא אושרו. מאשרים אותן בהגדרות האייפון: עדכונים ← זמן יקר ← אפשר עדכונים. אחר כך חוזרים לכאן.');
      const n = { ...load(), on: true, id: load().id || [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('') }; store(n);
      if (await syncReminders(state, { test: true })) { setP(load()); toast('הופעלו. עכשיו אמורה להגיע התראה לדוגמה.'); } else { store({ ...n, on: false }); setErr('לא הצלחתי להפעיל. צריך חיבור לאינטרנט, ואז אפשר לנסות שוב.'); }
    } finally { setWait(false); }
  };
  const turnOff = async () => { const { id } = load(); store({ ...load(), on: false, mark: null }); setP(load()); try { await post('/off', { id }); const s = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); await s?.unsubscribe(); } catch { setErr('כבוי כאן, אבל אין חיבור לשרת. אם עוד תגיע תזכורת, אפשר לכבות שוב כשיש אינטרנט.'); } };
  return html`<${Sheet} title="תזכורות" onClose=${onClose} footer=${canRemind() && routine && !p.on ? html`<button class="btn main full" disabled=${wait} onClick=${turnOn}><${Icon} n="bell" s=${20} />${wait ? 'מפעיל…' : 'הפעלת תזכורות'}</button>` : null}>
    ${err && html`<div class="note" role="alert"><${Icon} n="warn" s=${22} /><p>${err}</p></div>`}
    ${!canRemind() ? html`<div class="note"><${Icon} n="info" s=${22} /><p>תזכורות עובדות רק כשפותחים את זמן יקר מהאייקון שבמסך הבית, ולא מתוך הדפדפן.</p></div>`
      : !routine ? html`<p class="hint">כדי לדעת מתי להזכיר, צריך להגדיר ימים ושעות קבועים.</p><button class="btn full" onClick=${() => { onClose(); open('routine'); }}>הגדרת השגרה</button>`
      : html`<p class="hint">התראה מגיעה רק אם לא רשמת כניסה או יציאה. לפי השגרה שלך, ובלי חגים, חופשות וימים שלא עובדים בהם.</p>
      ${p.on && html`<div class="group"><${Toggle} icon="bell" on=${true} label="תזכורות פועלות" sub="במכשיר הזה" onChange=${turnOff} /></div>`}
      <${Block} label="אם לא נרשמה כניסה, להזכיר אחרי שעת ההתחלה"><${Seg} label="תזכורת כניסה" value=${p.in} onChange=${v => set({ in: v })} options=${WHEN} /><//>
      <${Block} label="אם לא נרשמה יציאה, להזכיר אחרי שעת הסיום"><${Seg} label="תזכורת יציאה" value=${p.out} onChange=${v => set({ out: v })} options=${WHEN} /><//>
      <div class="group"><${Toggle} icon="repeat" on=${p.again} label="עוד תזכורת אם שכחתי" sub="15 דקות אחרי הכניסה, חצי שעה אחרי היציאה, ובסוף יום שלא נרשם" onChange=${v => set({ again: v })} /></div>
      ${p.on && html`<button class="btn full" onClick=${async () => toast(await syncReminders(state, { test: true }) ? 'נשלחה התראה לדוגמה.' : 'אין כרגע חיבור לשרת.')}>שליחת התראה לדוגמה</button>`}
      <p class="hint">לשרת התזכורות נשלחים רק הזמנים וכתובת ההתראות של הטלפון. השכר, השעות ומקום העבודה נשארים כאן.</p>`}<//>`;
}
