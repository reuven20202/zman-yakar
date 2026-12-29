// שמירת הנתונים.
// בתוך Claude: מסד הנתונים הפרטי של מי שמחובר (data/users/<id>), והעותק במכשיר משמש רק לפתיחה מהירה.
// כאפליקציה עצמאית או בלי חיבור לחשבון: על המכשיר בלבד, עם עותק יומי ל-7 ימים אחורה.
import { newTax } from './pay.js';

const KEY = 'yakar:v1', BAK = 'yakar:bak:';
export const emptyState = () => ({ v: 1, jobs: [], shifts: [], live: null, templates: [], settings: { theme: 'gold', hide: false, goal: 0 }, tax: newTax(), slips: {}, skips: [], setup: {} });
const fix = s => { const e = emptyState(); return { ...e, ...s, settings: { ...e.settings, ...s?.settings }, tax: { ...e.tax, ...s?.tax } }; };
const profileOf = ({ shifts, live, ...rest }) => rest;
const clone = x => JSON.parse(JSON.stringify(x));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const disk = {
  read(k = KEY) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  write(v, k = KEY) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  backup(v) {
    const day = new Date().toLocaleDateString('sv');
    try {
      localStorage.setItem(BAK + day, JSON.stringify(v));
      Object.keys(localStorage).filter(k => k.startsWith(BAK)).sort().slice(0, -7).forEach(k => localStorage.removeItem(k));
    } catch { /* אין מקום או אין גישה: הגיבוי היומי הוא תוספת, לא תנאי */ }
  },
};

export function createStore() {
  const cached = disk.read(), subs = new Set();
  let state = fix(cached), first = true;
  // status: loading → ready | slow (יש רק עותק מהמכשיר). where: claude | device
  let info = { status: 'loading', where: self.claude?.use ? 'claude' : 'device', error: null, fresh: !cached };
  const emit = () => subs.forEach(f => f(state, info));
  const setInfo = p => { info = { ...info, ...p }; emit(); };
  let remote = null, waiting = []; // שינויים בהגדרות שנעשו לפני שהגיעה תשובה מהשרת

  function update(fn) {
    const next = clone(state); fn(next);
    if (remote) remote.push(state, next, fn); else if (info.where === 'claude' && info.status !== 'ready') waiting.push(fn);
    state = next;
    if (!disk.write(state) && info.where === 'device') info = { ...info, error: 'אין גישה לאחסון של המכשיר. כדאי לייצא גיבוי עכשיו.' };
    if (info.where === 'device') { if (first) disk.backup(state); first = false; }
    emit();
  }

  function device(error = null) {
    remote = null; waiting = [];
    navigator.storage?.persist?.().catch(() => {});
    addEventListener('storage', e => { if (e.key === KEY && e.newValue) { state = fix(JSON.parse(e.newValue)); emit(); } });
    setInfo({ status: 'ready', where: 'device', error, fresh: !state.jobs.length });
  }

  async function claude() {
    const slow = setTimeout(() => info.status === 'loading' && setInfo({ status: 'slow' }), 10000);
    const [db, user] = await Promise.all([self.claude.use('db'), self.claude.use('user')]);
    const id = db && await user?.id?.();
    if (!db || !id) { clearTimeout(slow); return device('אין כרגע חיבור לחשבון, אז הנתונים נשמרים רק במכשיר הזה.'); }

    const base = `data/users/${id}`, refs = { profile: db.doc(base + '/profile'), live: db.doc(base + '/live') }, shifts = refs.profile.collection('shifts');
    const got = { profile: false, live: false, shifts: false }, queue = new Map();
    let exists = false;

    // כתיבה אחת בכל רגע לכל מסמך. אם משהו השתנה בזמן הכתיבה, נשלחת רק הגרסה האחרונה.
    async function write(key, ref, value) {
      const q = queue.get(key) || {}; q.value = value; q.dirty = true; queue.set(key, q);
      if (q.busy) return;
      q.busy = true;
      for (let tries = 0; q.dirty;) {
        const v = q.value; q.dirty = false;
        try { await (v === null ? ref.delete() : ref.set(v)); tries = 0; if (info.error) setInfo({ error: null }); }
        catch (e) {
          if (q.dirty) continue;
          if (e?.code === 'unavailable' && tries++ < 4) { q.dirty = true; await new Promise(r => setTimeout(r, 600 * 2 ** tries + Math.random() * 400)); }
          else setInfo({ error: e?.code === 'quota_exceeded' ? 'אין יותר מקום לשמירה. כדאי לייצא גיבוי ולמחוק חודשים ישנים.' : 'השמירה לחשבון לא הצליחה. השינוי נשמר במכשיר הזה, וכדאי לייצא גיבוי.' });
        }
      }
      queue.delete(key);
    }
    const pending = key => queue.has(key);

    remote = {
      push(prev, next, fn) {
        if (!same(prev.live, next.live)) write('live', refs.live, { live: next.live });
        const old = new Map(prev.shifts.map(s => [s.id, s]));
        for (const s of next.shifts) { if (!same(old.get(s.id), s)) write('s:' + s.id, shifts.doc(s.id), s); old.delete(s.id); }
        for (const sid of old.keys()) write('s:' + sid, shifts.doc(sid), null);
        if (!same(profileOf(prev), profileOf(next))) got.profile ? write('profile', refs.profile, profileOf(next)) : waiting.push(fn);
      },
    };
    const settle = () => {
      if (!got.profile || !got.live || !got.shifts) return;
      clearTimeout(slow);
      if (waiting.length) { const list = waiting; waiting = []; const prev = state; const next = clone(state); list.forEach(f => f(next)); state = next; remote.push(prev, next, () => {}); }
      info = { ...info, status: 'ready', fresh: !exists && !state.jobs.length };
    };
    const apply = (part, patch, confirmed) => { state = fix({ ...state, ...patch }); if (confirmed) { got[part] = true; settle(); } disk.write(state); emit(); };
    const dead = () => { clearTimeout(slow); setInfo({ status: 'slow', error: 'החיבור לנתונים נותק. סגירה ופתיחה של האפליקציה תחבר אותו שוב.' }); };

    refs.profile.onSnapshot(s => {
      if (s.exists) exists = true;
      if (pending('profile')) return void (s.metadata.fromCache || (got.profile = true, settle(), emit()));
      apply('profile', s.exists ? s.data() : {}, !s.metadata.fromCache);
    }, dead);
    refs.live.onSnapshot(s => apply('live', pending('live') ? {} : { live: s.exists ? s.data().live ?? null : null }, !s.metadata.fromCache), dead);
    shifts.onSnapshot(q => {
      const mine = new Map(state.shifts.map(s => [s.id, s]));
      const list = q.docs.map(d => pending('s:' + d.id) && mine.has(d.id) ? mine.get(d.id) : { ...d.data(), id: d.id }).filter(s => !(pending('s:' + s.id) && !mine.has(s.id)));
      const ids = new Set(list.map(s => s.id));
      for (const s of state.shifts) if (!ids.has(s.id) && pending('s:' + s.id)) list.push(s);
      apply('shifts', { shifts: list }, !q.metadata.fromCache);
    }, dead);
  }

  if (info.where === 'claude') claude().catch(() => device('אין כרגע חיבור לחשבון, אז הנתונים נשמרים רק במכשיר הזה.')); else queueMicrotask(() => device());
  return { get state() { return state; }, get info() { return info; }, update, subscribe(f) { subs.add(f); return () => subs.delete(f); } };
}

/* ---------- גיבוי ---------- */
export const packBackup = state => JSON.stringify({ app: 'zman-yakar', v: 1, saved: new Date().toISOString(), data: state });
export function readBackup(text) {
  let j; try { j = JSON.parse(text); } catch { throw new Error('זה לא קובץ גיבוי של האפליקציה.'); }
  const d = j?.data;
  if (j?.app !== 'zman-yakar' || !Array.isArray(d?.jobs) || !Array.isArray(d?.shifts)) throw new Error('זה לא קובץ גיבוי של האפליקציה.');
  const okTime = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/, okDay = /^\d{4}-\d\d-\d\d$/;
  if (!d.shifts.every(s => typeof s.id === 'string' && (s.type === 'work' ? okTime.test(s.start) && okTime.test(s.end) : okDay.test(s.date)))) throw new Error('הגיבוי פגום: יש בו משמרת בלי תאריך תקין.');
  return fix(d);
}
