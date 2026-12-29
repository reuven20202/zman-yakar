// זמן יקר: מצב כללי, ניווט, גיליונות, הודעות וערכת צבע.
import { render, useMemo, useCallback, useErrorBoundary } from './vendor/preact.js';
import { html, useState, useEffect, useRef, useNow, AppCtx, SheetCtx, Icon } from './ui.js';
import { createStore } from './store.js';
import { compute, newJob, periodKey } from './pay.js';
import { dayKey, MIN } from './calendar.js';
import { paintSky } from './sky.js';
import { NowTab, LiveSheet, DoneSheet } from './now.js';
import { ShiftsTab, ShiftSheet, CopySheet, QuickSheet, DaySheet, ShareSheet } from './shifts.js';
import { PayTab, GoalSheet, TaxSheet } from './payview.js';
import { useCloud } from './cloud.js';
import { OvertimeSheet } from './overtime.js';
import { ReportSheet } from './report.js';
import { WhatIfSheet } from './whatif.js';
import { RemindSheet, useReminders } from './remind.js';
import { SlipSheet } from './slipview.js';
import { WorkTab, OtSheet, BreakSheet, TravelSheet, AbsenceSheet, RoutineSheet, JobSheet, BackupSheet, WelcomeSheet } from './work.js';

const TABS = [['now', 'עכשיו', NowTab], ['shifts', 'משמרות', ShiftsTab], ['pay', 'שכר', PayTab], ['work', 'עבודה', WorkTab]];
const SHEETS = { shift: ShiftSheet, copy: CopySheet, quick: QuickSheet, day: DaySheet, share: ShareSheet, live: LiveSheet, done: DoneSheet, goal: GoalSheet, slip: SlipSheet, tax: TaxSheet, ot: OtSheet, break: BreakSheet, travel: TravelSheet, absence: AbsenceSheet, routine: RoutineSheet, remind: RemindSheet, overtime: OvertimeSheet, report: ReportSheet, whatif: WhatIfSheet, job: JobSheet, backup: BackupSheet, welcome: WelcomeSheet };
const store = createStore(), PLACE = [newJob({ id: 'none', name: 'זמן יקר' })];
const hot = self.claude?.hot, tabOf = h => TABS.find(t => '#' + t[0] === h)?.[0];

function App({ boot }) {
  const [snap, setSnap] = useState([store.state, store.info]), [real, info] = snap;
  useEffect(() => { const f = (s, i) => setSnap([s, i]); const off = store.subscribe(f); f(store.state, store.info); return off; }, []);
  const state = useMemo(() => real.jobs.length ? real : { ...real, jobs: PLACE }, [real]), empty = !real.jobs.length;

  const now = useNow(MIN), gold = state.settings.theme === 'gold', sky = useMemo(() => paintSky(new Date(now), gold), [now, gold]);
  const [tab, setTabRaw] = useState(boot.tab || tabOf(location.hash) || 'now'), [sel, setJob] = useState(boot.job || null), job = state.jobs.find(j => j.id === sel) || state.jobs[0];
  const [mk, setMk] = useState(boot.mk || periodKey(job, dayKey(new Date()))), [only, setOnly] = useState(null), [view, setView] = useState(boot.view || 'list');
  const [sheets, setSheets] = useState([]), [note, setNote] = useState(null), [mute, setMute] = useState(null), n = useRef(0), timer = useRef();
  const results = useMemo(() => compute(state.shifts, state.jobs, now), [state.shifts, state.jobs, now]);

  const setTab = useCallback(t => { setTabRaw(t); scrollTo(0, 0); try { history.replaceState(null, '', '#' + t); } catch { /* מסגרת בלי היסטוריה */ } }, []);
  useEffect(() => { const f = () => { const t = tabOf(location.hash); t && setTabRaw(t); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const open = useCallback((name, props = {}) => setSheets(l => [...l, { name, props, key: ++n.current }]), []);
  const close = useCallback(key => { setSheets(l => l.map(s => s.key === key ? { ...s, out: true } : s)); setTimeout(() => setSheets(l => l.filter(s => s.key !== key)), matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 230); }, []);
  const toast = useCallback((text, act, run) => { clearTimeout(timer.current); setNote({ text, act, run, key: ++n.current }); timer.current = setTimeout(() => setNote(null), act ? 7000 : 3200); }, []);

  const saveFile = useCallback(async (filename, data, type) => {
    try {
      if (self.claude?.use) { const d = await self.claude.use('downloads'); if (!d) throw 0; await d.save({ filename, data }); return true; }
      const file = new File([data], filename, { type });
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return true; }
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: filename }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return true;
    } catch (e) { if (e?.name !== 'AbortError' && e?.code !== 'declined') toast('אי אפשר לשמור קובץ מכאן. אפשר להשתמש בהעתקה.'); return false; }
  }, []);
  const copyText = useCallback(async t => {
    try { await navigator.clipboard.writeText(t); return true; } catch { /* ננסה בדרך הישנה */ }
    const a = Object.assign(document.createElement('textarea'), { value: t, readOnly: true }); a.style.cssText = 'position:fixed;opacity:0'; (document.querySelector('.sheet') || document.body).append(a); a.select(); a.setSelectionRange(0, t.length);
    let ok = false; try { ok = document.execCommand('copy'); } catch { /* נכשל */ } a.remove(); if (!ok) toast('ההעתקה נחסמה כאן.'); return ok;
  }, []);

  useEffect(() => { document.documentElement.dataset.look = state.settings.theme; }, [state.settings.theme]);
  useEffect(() => { document.querySelector('meta[name=theme-color]')?.setAttribute('content', sky.colors[0]); }, [sky]);
  const asked = useRef(false);
  useEffect(() => { if (!empty) { if (asked.current) sheets.filter(s => s.name === 'welcome' && !s.out).forEach(s => close(s.key)); asked.current = false; } else if (info.status === 'ready' && !asked.current && !sheets.length) { asked.current = true; open('welcome'); } }, [info.status, empty, sheets.length]);
  useReminders(real, info.status === 'ready'); useCloud(real, info.status === 'ready');
  hot?.snapshot(() => ({ tab, mk, view, job: sel }));

  const update = store.update, ready = info.status === 'ready';
  const ctx = { state, update, info, ready, results, now, sky, tab, setTab, mk, setMk, only: state.jobs.some(j => j.id === only) ? only : null, setOnly, view, setView, job, setJob, open: empty ? (k, p) => open(['backup', 'welcome'].includes(k) ? k : 'welcome', p) : open, toast, saveFile, copyText };
  const Tab = TABS.find(t => t[0] === tab)[2], warn = info.error || (info.status === 'slow' && 'אין כרגע חיבור לנתונים. מוצג העותק האחרון מהמכשיר.');
  return html`<${AppCtx.Provider} value=${ctx}><main class="app">
      ${warn && warn !== mute && html`<div class="banner" role="alert"><${Icon} n="warn" s=${20} /><p>${warn}</p><button class="round" aria-label="סגירת ההודעה" onClick=${() => setMute(warn)}><${Icon} n="x" s=${18} /></button></div>`}
      <${Guard} key=${tab}><${Tab} /><//>
      <nav class="bar" aria-label="ניווט">${TABS.map(([k, l]) => html`<button aria-current=${tab === k ? 'page' : undefined} onClick=${() => { if (tab === k) { scrollTo({ top: 0, behavior: 'smooth' }); setMk(periodKey(job, dayKey(new Date()))); } else setTab(k); }}><${Icon} n=${tab === k ? k + 'On' : k} s=${24} />${l}</button>`)}</nav>
      ${sheets.map(s => html`<${SheetCtx.Provider} value=${s} key=${s.key}><${SHEETS[s.name]} ...${s.props} onClose=${() => close(s.key)} /><//>`)}
      <div aria-live="polite">${note && html`<div class="toast" key=${note.key}><span>${note.text}</span>${note.act && html`<button onClick=${() => { setNote(null); note.run(); }}>${note.act}</button>`}</div>`}</div>
    </main><//>`;
}
function Guard({ children }) {
  const [err] = useErrorBoundary(e => console.error(e));
  return err ? html`<section class="tab pad" style="padding-top:calc(var(--top) + 40px)"><div class="group empty"><h2>המסך הזה נתקע</h2><p class="hint">הנתונים שמורים. מעבר למסך אחר או פתיחה מחדש אמורים לפתור.</p></div></section>` : children;
}

const start = data => { const root = document.getElementById('root'); root.textContent = ''; render(html`<${App} boot=${data || {}} />`, root); };
hot?.ready ? hot.ready(start) : start(hot?.data);
