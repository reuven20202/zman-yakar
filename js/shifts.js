// מסך "משמרות": תמונת החודש, רשימה או לוח, עריכה, משמרות מהירות וייצוא.
import { html, useState, useRef, useApp, Icon, Money, Hours, T, Tier, TierBar, Roofs, Sheet, Field, Block, NumInput, TimeInput, DateInput, Seg, Chips, Row, Calendar, hm, nis, num, dm, dayTitle, tierColor, typeColor, typeName } from './ui.js';
import { HOUR, MIN, parse, stamp, dayKey, addDays, addMonths, weekday, weekStart, eachDay, daysBetween, monthName, monthOf, DAY_LETTER, isRestDay, holiday, hebrewDate } from './calendar.js';
import { compute, summarize, period, periodKey, missingDays, routineShift, absenceDays, sickPct, rateAt, TYPES } from './pay.js';
import { uid } from './store.js';

/* ---------- בחירת חודש ---------- */
export function MonthNav({ children }) {
  const { mk, setMk } = useApp();
  return html`<div class="head"><div class="month"><button class="round" aria-label="החודש הקודם" onClick=${() => setMk(addMonths(mk, -1))}><${Icon} n="right" s=${20} /></button><h1 aria-live="polite">${monthName(mk)}</h1><button class="round" aria-label="החודש הבא" onClick=${() => setMk(addMonths(mk, 1))}><${Icon} n="left" s=${20} /></button></div>${children}</div>`;
}
export const HideBtn = () => { const { state, update } = useApp(), h = state.settings.hide; return html`<button class="round" aria-pressed=${h} aria-label="הסתרת סכומים" onClick=${() => update(s => { s.settings.hide = !h; })}><${Icon} n=${h ? 'eyeoff' : 'eye'} s=${21} /></button>`; };
export const JobPick = () => { const { state, only, setOnly } = useApp(); return state.jobs.length < 2 ? null : html`<${Chips} line label="איזו עבודה להציג" value=${only} onChange=${setOnly} options=${[[null, 'כל העבודות'], ...state.jobs.map(j => [j.id, j.name])]} />`; };

/* ---------- תמונת החודש: עמודה לכל יום, על ציר של שעות ---------- */
function Strip({ from, to, rows, results }) {
  const { open } = useApp(), days = eachDay(from, to), today = dayKey(new Date()), [sel, setSel] = useState(null), box = useRef();
  const by = {}; let lo = 8, hi = 17;
  for (const s of rows) { const r = results.get(s.id), k = r.key; (by[k] ||= []).push(s); if (s.type === 'work') { const a = parse(s.start), h = a.getHours() + a.getMinutes() / 60; lo = Math.min(lo, Math.floor(h)); hi = Math.max(hi, Math.min(24, Math.ceil(h + (parse(s.end) - a) / HOUR))); } }
  lo = Math.max(0, lo - 1); hi = Math.min(24, hi + 1);
  const y = h => (Math.min(hi, h) - lo) / (hi - lo) * 100, step = hi - lo > 14 ? 6 : 3, marks = []; for (let h = Math.ceil(lo / step) * step; h < hi; h += step) if (h > lo) marks.push(h);
  const pickAt = e => { const b = box.current.getBoundingClientRect(), i = Math.floor((b.right - e.clientX) / b.width * days.length); setSel(days[Math.max(0, Math.min(days.length - 1, i))]); };
  const list = sel && by[sel] || [], every = days.length > 1 ? [0, 4, 9, 14, 19, 24, days.length - 1] : [0];
  return html`<div class="group strip">
    <div class="read">${sel ? html`<b style="font-weight:600">${DAY_LETTER[weekday(sel)]} ${dm(sel)}</b>${list.length ? html`<span>${list.map((s, i) => { const r = results.get(s.id); return html`${i ? ', ' : ''}${s.type === 'work' ? html`<${T} s=${s.start} /> עד <${T} s=${s.end} />` : typeName(s.type)} · <${Money} v=${r.pay} />`; })}</span>` : html`<span style="color:var(--ink2)">${holiday(sel)?.name || 'אין רישום'}</span>`}`
      : html`<span class="key"><${Tier} p="100" /><${Tier} p="125" /><${Tier} p="150" /></span>`}</div>
    <div class="plot" onPointerDown=${pickAt} onPointerMove=${e => (e.buttons || e.pointerType === 'touch') && pickAt(e)} onDblClick=${() => sel && open('day', { date: sel })}>
      <div class="cols" ref=${box}><div class="grid">${marks.map(h => html`<i style=${{ top: y(h) + '%' }} />`)}</div>
        ${days.map(k => html`<div class=${'col' + (isRestDay(k) || weekday(k) === 5 ? ' rest' : '') + (k === sel ? ' sel' : '')}>${(by[k] || []).map(s => { const r = results.get(s.id); if (s.type !== 'work') return html`<span class="full" style=${{ background: typeColor(s.type) }} />`;
          const a = parse(s.start), h = a.getHours() + a.getMinutes() / 60, len = (parse(s.end) - a) / HOUR; return html`<span class=${'blk' + (r.planned ? ' plan' : '')} style=${{ top: y(h) + '%', height: y(h + len) - y(h) + '%' }}>${r.segs.map(g => html`<i style=${{ flex: g.to - g.from, background: tierColor(g.pct) }} />`)}</span>`; })}</div>`)}</div>
      <div class="hrs">${marks.map(h => html`<span dir="ltr" style=${{ top: y(h) + '%' }}>${h}</span>`)}</div>
    </div>
    <div class="days" aria-hidden="true">${days.map((k, i) => html`<span class=${k === today ? 'today' : ''}>${every.includes(i) && !(Math.abs(daysBetween(k, today)) < 2 && k !== today) || k === today ? +k.slice(8) : ''}</span>`)}</div>
  </div>`;
}

/* ---------- שורת משמרת ---------- */
export function ShiftRow({ s, r, onClick }) {
  const { state } = useApp(), job = state.jobs.length > 1 && state.jobs.find(j => j.id === s.job), k = r.key;
  const info = s.type === 'work' ? [r.planned && 'מתוכננת', html`<${Hours} ms=${r.net} /> שעות`, r.ot > 0 && html`<${Hours} ms=${r.ot} /> נוספות`, r.cut > 0 && `הפסקה ${Math.round(r.cut / MIN)} דק׳`, s.bonus > 0 && html`בונוס <${Money} v=${s.bonus} />`, job && job.name, s.note]
    : [s.mode === 'hours' ? `${num(r.hours)} שעות${s.type === 'sick' ? ` לפי ${r.pct}%` : ''}` : s.mode === 'sum' ? 'סכום ליום' : 'בלי תשלום', job && job.name, s.note];
  return html`<button class=${'row shift' + (r.planned ? ' plan' : '')} onClick=${onClick}><span class="d"><b>${+k.slice(8)}</b><span>${DAY_LETTER[weekday(k)]}</span></span>
    <span class="m">${s.type === 'work' ? html`<span class="line"><${T} s=${s.start} /><${TierBar} segs=${r.segs} /><${T} s=${s.end} /></span>` : html`<span class="tag" style=${{ '--c': typeColor(s.type) }}><${Icon} n=${s.type} s=${20} />${typeName(s.type)}</span>`}
      <p>${info.filter(Boolean).map((x, i) => html`${i ? ' · ' : ''}${x}`)}</p></span>
    ${s.check ? html`<${Icon} n="warn" s=${20} />` : null}<span class="p"><${Money} v=${r.pay + r.bonus} /></span></button>`;
}

export function ShiftsTab() {
  const { state, update, results, mk, only, open, toast, view, setView, now, ready, job, setTab } = useApp(), sum = summarize(state, mk, { jobId: only, results }), jobs = state.jobs.filter(j => !only || j.id === only);
  const [from, to] = period(jobs[0], mk), today = dayKey(new Date(now));
  const miss = missingDays({ ...state, jobs }, from, today).filter(m => m.key >= from && m.key <= to && (m.key < today || stamp(new Date(now)) >= routineShift(m.job, m.key).end) && !(state.live && state.live.start.slice(0, 10) === m.key)).reverse();
  const items = [...sum.rows.map(s => ({ k: results.get(s.id).key, s })), ...miss.map(m => ({ k: m.key, m }))].sort((a, b) => a.k < b.k ? 1 : a.k > b.k ? -1 : 0), weeks = [];
  for (const it of items) { const w = weekStart(it.k); if (weeks.at(-1)?.w !== w) weeks.push({ w, list: [] }); weeks.at(-1).list.push(it); }
  const addRoutine = m => { const s = { ...routineShift(m.job, m.key), id: uid() }; update(x => { x.shifts.push(s); }); toast(`נוספה משמרת ב-${dm(m.key)}.`, 'ביטול', () => update(x => { x.shifts = x.shifts.filter(y => y.id !== s.id); })); };
  const skip = m => { const key = m.job.id + ':' + m.key; update(x => { x.skips.push(key); }); toast('סומן שלא עבדת.', 'ביטול', () => update(x => { x.skips = x.skips.filter(y => y !== key); })); };
  const planned = sum.rows.filter(s => results.get(s.id).planned).length;
  return html`<section class="tab"><div class="sky"><${MonthNav}><button class="round" aria-label="שיתוף וייצוא" onClick=${() => open('share')}><${Icon} n="share" s=${21} /></button><button class="round solid" aria-label="הוספת משמרת" onClick=${() => open('shift', { date: monthOf(today) === mk ? today : from })}><${Icon} n="plus" s=${22} /></button><//>
      <div class="sum"><${HideBtn} /><p class="big"><${Money} v=${sum.gross} /></p><p><span><${Hours} ms=${sum.net} /> שעות</span><span>${sum.count} משמרות</span>${sum.ot > 0 && html`<span><${Hours} ms=${sum.ot} /> נוספות</span>`}${planned > 0 && html`<span>ועוד ${planned} מתוכננות</span>`}</p></div><${Roofs} h=${64} x=${20} /></div>
    <div class="pad stack" style="padding-top:12px">
      <${JobPick} />
      ${!ready && !state.shifts.length ? html`<div class="skel" /><div class="skel" /><div class="skel" />` : html`
      ${state.live && mk === periodKey(job, today) && html`<div class="group"><${Row} icon="now" label="במשמרת עכשיו" sub=${html`מאז <${T} s=${state.live.start} />, תיכנס לרשימה ביציאה`} onClick=${() => setTab('now')} /></div>`}
      ${sum.rows.length > 0 && html`<${Strip} from=${from} to=${to} rows=${sum.rows} results=${results} />`}
      <${Seg} label="תצוגה" value=${view} onChange=${setView} options=${[['list', 'רשימה'], ['cal', 'לוח שנה']]} />
      ${view === 'cal' ? html`<${MonthCal} from=${from} />` : weeks.length ? weeks.map(({ w, list }) => { const ms = list.reduce((t, i) => t + (i.s && !results.get(i.s.id).planned ? results.get(i.s.id).net : 0), 0);
        return html`<div key=${w}><p class="week"><span>שבוע ${dm(w)} עד ${dm(addDays(w, 6))}</span>${ms > 0 && html`<b><${Hours} ms=${ms} /></b>`}</p><div class="stack" style="gap:8px">${list.map(it => it.s
          ? html`<div class="group" key=${it.s.id}><${ShiftRow} s=${it.s} r=${results.get(it.s.id)} onClick=${() => open('shift', { id: it.s.id })} /></div>`
          : html`<div class="ghost" key=${'g' + it.k}><div class="row shift"><span class="d"><b>${+it.k.slice(8)}</b><span>${DAY_LETTER[weekday(it.k)]}</span></span><span class="txt"><b>לא נרשמה משמרת</b><span><bdi dir="ltr">${it.m.job.routine.start}</bdi> עד <bdi dir="ltr">${it.m.job.routine.end}</bdi> לפי השגרה</span></span></div><div class="two" style="padding:0 12px 12px"><button class="btn sm main" onClick=${() => addRoutine(it.m)}>להוסיף</button><button class="btn sm" onClick=${() => skip(it.m)}>לא עבדתי</button></div></div>`)}</div></div>`; })
      : html`<div class="group empty"><h2>${mk > monthOf(today) ? 'עוד לא תוכננו משמרות' : 'אין משמרות בחודש הזה'}</h2><p class="hint">אפשר לסמן כמה ימים בבת אחת ולתת להם אותן שעות.</p><button class="btn main" onClick=${() => open('shift', { date: from > today ? from : monthOf(today) === mk ? today : from })}>הוספת משמרת</button></div>`}`}
    </div></section>`;
}

function MonthCal() {
  const { state, results, mk, open, only } = useApp(), by = {};
  for (const s of state.shifts) if (!only || s.job === only) { const r = results.get(s.id); if (r) (by[r.key] ||= []).push([s, r]); }
  const cell = k => { const l = by[k], h = holiday(k); if (!l) return h?.rest || h?.eve ? { color: 'var(--holiday)' } : {}; const ms = l.reduce((t, [, r]) => t + r.net, 0), other = l.find(([s]) => s.type !== 'work'); return { text: ms ? hm(ms) : '', color: other ? typeColor(other[0].type) : l.some(([, r]) => r.ot > 0) ? 'var(--p125)' : 'var(--p100)', say: ms ? hm(ms) + ' שעות' : typeName(other[0].type) }; };
  const days = eachDay(mk + '-01', addDays(addMonths(mk, 1) + '-01', -1)), hol = days.filter(k => holiday(k)).reduce((a, k) => { const n = holiday(k).name; a.at(-1)?.n === n ? a.at(-1).to = k : a.push({ n, from: k, to: k }); return a; }, []);
  return html`<div class="stack"><${Calendar} label="לוח החודש" mk=${mk} cell=${cell} onPick=${k => by[k]?.length === 1 ? open('shift', { id: by[k][0][0].id }) : open(by[k] ? 'day' : 'shift', { date: k })} />
    ${hol.length > 0 && html`<p class="hint" style="padding-inline:4px">${hol.map((h, i) => `${i ? ', ' : ''}${h.n} (${dm(h.from)}${h.to !== h.from ? ` עד ${dm(h.to)}` : ''})`)}</p>`}</div>`;
}
export function DaySheet({ date, onClose }) {
  const { state, results, open } = useApp(), list = state.shifts.filter(s => results.get(s.id)?.key === date);
  return html`<${Sheet} title=${dayTitle(date)} onClose=${onClose} footer=${html`<button class="btn main full" onClick=${() => { onClose(); open('shift', { date }); }}><${Icon} n="plus" s=${20} />הוספה ליום הזה</button>`}>
    <p class="hint">${hebrewDate(date).text}${holiday(date) ? ', ' + holiday(date).name : ''}</p>${list.length ? html`<div class="group">${list.map(s => html`<${ShiftRow} s=${s} r=${results.get(s.id)} onClick=${() => { onClose(); open('shift', { id: s.id }); }} />`)}</div>` : html`<p class="hint">אין רישום ליום הזה.</p>`}<//>`;
}

/* ---------- עריכה והוספה ---------- */
const BREAKS = [[null, 'רגיל'], [0, 'בלי'], [15, '15'], [30, '30'], [45, '45'], [60, '60']];
export function ShiftSheet({ id, date, job: jobId, onClose }) {
  const { state, update, toast, open, job: cur } = useApp(), old = id && state.shifts.find(s => s.id === id), J0 = state.jobs.find(j => j.id === (old?.job || jobId)) || cur;
  const init = () => {
    const base = { type: 'work', job: J0.id, start: J0.routine?.start || '08:00', end: J0.routine?.end || '17:00', breakMin: null, pct: 100, rate: null, bonus: null, note: '', noTravel: false, days: [date || dayKey(new Date())], from: date || dayKey(new Date()), to: date || dayKey(new Date()), mode: 'hours', hours: J0.absHours, sum: null, sickDay: 1, sickPct: null, more: false };
    if (!old) return base;
    return old.type === 'work' ? { ...base, ...old, start: old.start.slice(11), end: old.end.slice(11), days: [old.start.slice(0, 10)], breakMin: old.breakMin ?? null, more: !!(old.bonus || old.rate != null || (old.pct || 100) !== 100 || old.noTravel) } : { ...base, ...old, days: [old.date], from: old.date, to: old.date };
  };
  const [d, setD] = useState(init), [cal, setCal] = useState(false), [cm, setCm] = useState(monthOf(d.days[0])), first = useRef(JSON.stringify(d)), set = p => setD(x => ({ ...x, ...p }));
  if (id && !old) return null;
  const job = state.jobs.find(j => j.id === d.job) || J0, over = d.end <= d.start;
  const build = () => {
    const extra = { ...(d.note.trim() && { note: d.note.trim() }) };
    if (d.type === 'work') return d.days.map((k, i) => ({ id: old && !i ? old.id : uid(), type: 'work', job: job.id, start: `${k}T${d.start}`, end: `${over ? addDays(k, 1) : k}T${d.end}`, ...(d.breakMin != null && { breakMin: d.breakMin }), ...(old?.breaks && d.breakMin == null && { breaks: old.breaks }), ...(d.pct !== 100 && { pct: d.pct }), ...(d.rate != null && { rate: d.rate }), ...(d.bonus && { bonus: d.bonus }), ...(d.noTravel && { noTravel: true }), ...extra }));
    const days = old ? [d.from] : absenceDays(d.from, d.to, d.type);
    return days.map((k, i) => ({ id: old && !i ? old.id : uid(), type: d.type, job: job.id, date: k, mode: d.mode, ...(d.mode === 'hours' && { hours: d.hours ?? job.absHours }), ...(d.mode === 'sum' && { sum: d.sum || 0 }), ...(d.type === 'sick' && { sickDay: old ? d.sickDay : i + 1, ...(d.sickPct != null && { sickPct: d.sickPct }) }), ...extra }));
  };
  const recs = build(), others = state.shifts.filter(s => s.id !== id), res = compute([...others, ...recs], state.jobs, Date.now()), rs = recs.map(r => res.get(r.id)), pay = rs.reduce((t, r) => t + r.pay + r.bonus, 0), ms = rs.reduce((t, r) => t + r.net, 0);
  const clash = d.type === 'work' ? others.find(s => s.type === 'work' && recs.some(r => r.start < s.end && s.start < r.end)) : others.find(s => recs.some(r => r.date === (s.date || s.start.slice(0, 10))));
  const err = d.type === 'work' ? (d.start === d.end ? 'שעת היציאה זהה לשעת הכניסה.' : !d.days.length ? 'צריך לבחור יום.' : null) : d.to < d.from ? 'התאריך האחרון מוקדם מהראשון.' : !recs.length ? 'בטווח הזה יש רק סוף שבוע או חג.' : null;
  const save = () => { update(s => { s.shifts = s.shifts.filter(x => x.id !== id).concat(recs); s.skips = s.skips.filter(k => !recs.some(r => k === r.job + ':' + (r.date || r.start.slice(0, 10)))); }); onClose(); toast(old ? 'השינוי נשמר.' : recs.length > 1 ? `נוספו ${recs.length} ימים.` : d.type === 'work' ? 'המשמרת נוספה.' : `נוסף יום ${typeName(d.type)}.`, 'ביטול', () => update(s => { const ids = new Set(recs.map(r => r.id)); s.shifts = s.shifts.filter(x => !ids.has(x.id)); if (old) s.shifts.push(old); })); };
  const del = () => { update(s => { s.shifts = s.shifts.filter(x => x.id !== id); }); onClose(); toast('הרישום נמחק.', 'החזרה', () => update(s => { s.shifts.push(old); })); };
  const oldBreaks = old?.breaks?.length > 0 && d.breakMin == null, shown = d.days.length === 1 ? dayTitle(d.days[0]) : `${d.days.length} ימים נבחרו`;
  return html`<${Sheet} title=${old ? (d.type === 'work' ? 'עריכת משמרת' : `עריכת יום ${typeName(d.type)}`) : 'רישום חדש'} onClose=${onClose} dirty=${JSON.stringify({ ...d, more: false }) !== JSON.stringify({ ...JSON.parse(first.current), more: false })}
    footer=${html`<span class="txt">${err ? html`<span style="color:var(--bad);font-size:15px" role="alert">${err}</span>` : html`<b><${Money} v=${pay} /></b><span>${d.type === 'work' ? html`<${Hours} ms=${ms} /> שעות${recs.length > 1 ? ` ב-${recs.length} ימים` : ''}` : `${recs.length === 1 ? 'יום אחד' : recs.length + ' ימים'}, בלי שישי ושבת`}</span>`}</span><button class="btn main" disabled=${!!err} onClick=${save}>שמירה</button>`}>
    ${!old && html`<${Chips} line label="סוג הרישום" value=${d.type} onChange=${v => set({ type: v })} options=${Object.keys(TYPES).map(t => [t, typeName(t)])} />`}
    ${old?.check && html`<div class="note"><${Icon} n="warn" s=${20} /><p>${old.check}</p></div>`}
    ${d.type === 'work' ? html`
      ${state.templates.length > 0 && html`<${Chips} line label="משמרות מהירות" value=${state.templates.find(t => t.start === d.start && t.end === d.end && (t.pct || 100) === d.pct && (t.rate ?? null) === d.rate)?.id} onChange=${v => { const t = state.templates.find(x => x.id === v); set({ start: t.start, end: t.end, pct: t.pct || 100, rate: t.rate ?? null, breakMin: t.breakMin ?? null }); }} options=${state.templates.map(t => [t.id, html`<${Icon} n="quick" s=${17} />${t.name}`])} />`}
      <div class="group"><button class="row" aria-expanded=${cal} onClick=${() => setCal(!cal)}><${Icon} n="shifts" /><span class="txt"><b>${shown}</b>${!old && html`<span>${cal ? 'אפשר לסמן כמה ימים' : 'לשינוי או לבחירת כמה ימים'}</span>`}</span><${Icon} n="down" s=${16} /></button>
        ${cal && html`<div style="padding:4px 12px 14px"><div class="head" style="padding:0"><button class="round" aria-label="החודש הקודם" onClick=${() => setCm(addMonths(cm, -1))}><${Icon} n="right" s=${18} /></button><b style="flex:1;text-align:center;font-weight:600">${monthName(cm)}</b><button class="round" aria-label="החודש הבא" onClick=${() => setCm(addMonths(cm, 1))}><${Icon} n="left" s=${18} /></button></div>
          <${Calendar} pick label="בחירת ימים" mk=${cm} selected=${new Set(d.days)} cell=${k => others.some(s => (s.date || s.start.slice(0, 10)) === k) ? { color: 'var(--p100)' } : {}} onPick=${k => { if (old) { set({ days: [k] }); setCal(false); } else set({ days: d.days.includes(k) ? d.days.filter(x => x !== k) : [...d.days, k].sort() }); }} /></div>`}</div>
      <div class="two"><${TimeInput} id="s-start" label="כניסה" value=${d.start} onChange=${v => set({ start: v })} /><${TimeInput} id="s-end" label=${over ? 'יציאה, למחרת' : 'יציאה'} value=${d.end} onChange=${v => set({ end: v })} /></div>
      <${Block} label="הפסקה שיורדת מהשכר (בדקות)" hint=${oldBreaks ? `נרשמו במשמרת: ${old.breaks.map(b => `${b.s.slice(11)} עד ${b.e.slice(11)}`).join(', ')}` : d.breakMin == null ? (job.breakMode === 'auto' ? `לפי ההגדרות יורדות ${job.breakMin} דקות במשמרת של יותר מ-${job.breakOver} שעות.` : 'לפי ההגדרות ההפסקה לא יורדת מהשכר.') : null}><${Chips} label="הפסקה" value=${d.breakMin} onChange=${v => set({ breakMin: v })} options=${BREAKS} /><//>
      ${d.more ? html`<div class="two"><${Field} label="שכר לשעה, רק כאן"><${NumInput} id="s-rate" value=${d.rate} placeholder=${num(rateAt(job, d.days[0] || dayKey(new Date())))} unit="₪" onChange=${v => set({ rate: v })} /><//><${Field} label="תוספת למשמרת"><${NumInput} id="s-pct" value=${d.pct - 100 || null} placeholder="0" unit="%" max=${200} onChange=${v => set({ pct: 100 + (v || 0) })} /><//></div>
        <${Field} label="בונוס או טיפים"><${NumInput} id="s-bonus" value=${d.bonus} placeholder="0" unit="₪" onChange=${v => set({ bonus: v })} /><//>
        ${job.travelMode === 'day' && html`<div class="group"><button type="button" class="row" role="switch" aria-checked=${!d.noTravel} onClick=${() => set({ noTravel: !d.noTravel })}><${Icon} n="bus" /><span class="txt"><b>החזר נסיעות ביום הזה</b></span><i class="sw" /></button></div>`}` : html`<button class="link" onClick=${() => set({ more: true })}>תעריף מיוחד, בונוס וטיפים</button>`}
    ` : html`
      ${old ? html`<${DateInput} id="a-date" label="תאריך" value=${d.from} onChange=${v => set({ from: v, to: v })} />` : html`<div class="two"><${DateInput} id="a-from" label="מתאריך" value=${d.from} onChange=${v => set({ from: v, to: v > d.to ? v : d.to })} /><${DateInput} id="a-to" label="עד תאריך" min=${d.from} value=${d.to} onChange=${v => set({ to: v })} /></div>`}
      <${Block} label="תשלום"><${Seg} label="תשלום" value=${d.mode} onChange=${v => set({ mode: v })} options=${[['hours', 'לפי שעות'], ['sum', 'סכום ליום'], ['none', 'בלי תשלום']]} /><//>
      ${d.mode === 'hours' && html`<${Field} label="שעות בתשלום ליום"><${NumInput} id="a-hours" value=${d.hours} unit="שעות" max=${24} onChange=${v => set({ hours: v })} /><//>`}
      ${d.mode === 'sum' && html`<${Field} label="סכום ליום"><${NumInput} id="a-sum" value=${d.sum} unit="₪" placeholder="0" onChange=${v => set({ sum: v })} /><//>`}
      ${d.type === 'sick' && d.mode === 'hours' && (old ? html`<${Block} label="אחוז התשלום ליום הזה"><${Chips} label="אחוז" value=${d.sickPct ?? sickPct(job, d.sickDay)} onChange=${v => set({ sickPct: v })} options=${[[0, '0%'], [50, '50%'], [100, '100%']]} /><//>` : html`<div class="note"><${Icon} n="sick" s=${20} /><p>יום ראשון ${job.sick[0]}%, שני ושלישי ${job.sick[1]}%, מהרביעי ${job.sick.at(-1)}%. אפשר לשנות במסך העבודה.</p></div>`)}
      ${d.type === 'holiday' && html`<div class="note"><${Icon} n="holiday" s=${20} /><p>עובדים לפי שעה זכאים לדמי חגים אחרי שלושה חודשים בעבודה, אם החג לא חל בשישי או בשבת.</p></div>`}
      ${d.type === 'reserve' && html`<div class="note"><${Icon} n="reserve" s=${20} /><p>תגמול מילואים נקבע בביטוח לאומי לפי השכר בשלושת החודשים שלפני השירות. אם הסכום ידוע, אפשר להזין אותו ליום.</p></div>`}
    `}
    ${state.jobs.length > 1 && html`<${Block} label="עבודה"><${Chips} label="עבודה" value=${d.job} onChange=${v => set({ job: v })} options=${state.jobs.map(j => [j.id, j.name])} /><//>`}
    <${Field} label="הערה"><textarea class="inp" id="s-note" rows="2" dir="auto" value=${d.note} onInput=${e => set({ note: e.target.value })} /><//>
    ${clash && html`<div class="note"><${Icon} n="warn" s=${20} /><p>כבר יש רישום באותו זמן: ${clash.type === 'work' ? html`${dm(clash.start.slice(0, 10))}, <${T} s=${clash.start} /> עד <${T} s=${clash.end} />` : `${typeName(clash.type)} ב-${dm(clash.date)}`}.</p></div>`}
    ${old && html`<div class="two"><button class="btn" onClick=${() => { onClose(); open('copy', { id }); }}><${Icon} n="copy" s=${20} />שכפול</button><button class="btn bad" onClick=${del}><${Icon} n="trash" s=${20} />מחיקה</button></div>`}
  <//>`;
}
// שכפול: אותה משמרת, לימים אחרים
export function CopySheet({ id, onClose }) {
  const { state, update, toast } = useApp(), s = state.shifts.find(x => x.id === id), [days, setDays] = useState([]), k0 = s && (s.date || s.start.slice(0, 10)), [cm, setCm] = useState(k0 && monthOf(k0));
  if (!s) return null;
  const save = () => { const recs = days.map(k => s.type === 'work' ? { ...s, id: uid(), start: k + s.start.slice(10), end: addDays(k, daysBetween(k0, s.end.slice(0, 10))) + s.end.slice(10), breaks: undefined, check: undefined, ...(s.breaks && s.breakMin == null && { breakMin: Math.round(s.breaks.reduce((t, b) => t + (parse(b.e) - parse(b.s)), 0) / MIN) }) } : { ...s, id: uid(), date: k }).map(r => JSON.parse(JSON.stringify(r))); update(x => { x.shifts.push(...recs); }); onClose(); toast(recs.length === 1 ? 'המשמרת שוכפלה.' : `נוספו ${recs.length} ימים.`, 'ביטול', () => update(x => { const ids = new Set(recs.map(r => r.id)); x.shifts = x.shifts.filter(y => !ids.has(y.id)); })); };
  return html`<${Sheet} title="שכפול לימים נוספים" onClose=${onClose} footer=${html`<button class="btn main full" disabled=${!days.length} onClick=${save}>${days.length ? `הוספה ל-${days.length === 1 ? 'יום אחד' : days.length + ' ימים'}` : 'צריך לבחור יום'}</button>`}>
    <p class="hint">${s.type === 'work' ? html`<${T} s=${s.start} /> עד <${T} s=${s.end} />` : typeName(s.type)}</p>
    <div><div class="head" style="padding:0"><button class="round" aria-label="החודש הקודם" onClick=${() => setCm(addMonths(cm, -1))}><${Icon} n="right" s=${18} /></button><b style="flex:1;text-align:center;font-weight:600">${monthName(cm)}</b><button class="round" aria-label="החודש הבא" onClick=${() => setCm(addMonths(cm, 1))}><${Icon} n="left" s=${18} /></button></div>
    <${Calendar} pick label="בחירת ימים" mk=${cm} selected=${new Set(days)} cell=${k => state.shifts.some(x => (x.date || x.start.slice(0, 10)) === k) ? { color: 'var(--p100)' } : {}} onPick=${k => setDays(days.includes(k) ? days.filter(x => x !== k) : [...days, k].sort())} /></div><//>`;
}

/* ---------- משמרות מהירות ---------- */
export function QuickSheet({ onClose, manage }) {
  const { state, update, toast, job, open } = useApp(), today = dayKey(new Date()), [edit, setEdit] = useState(null), [day, setDay] = useState(today);
  if (edit) return html`<${TplSheet} tpl=${edit} onClose=${() => setEdit(null)} />`;
  const add = t => { const s = { id: uid(), type: 'work', job: job.id, start: `${day}T${t.start}`, end: `${t.end > t.start ? day : addDays(day, 1)}T${t.end}`, ...(t.breakMin != null && { breakMin: t.breakMin }), ...(t.pct && t.pct !== 100 && { pct: t.pct }), ...(t.rate != null && { rate: t.rate }) }; update(x => { x.shifts.push(s); }); onClose(); toast(`${t.name} נוספה ל${day === today ? 'היום' : dayTitle(day)}.`, 'ביטול', () => update(x => { x.shifts = x.shifts.filter(y => y.id !== s.id); })); };
  const yest = addDays(today, -1), tom = addDays(today, 1);
  return html`<${Sheet} title="משמרות מהירות" onClose=${onClose} footer=${html`<button class="btn full" onClick=${() => setEdit({})}><${Icon} n="plus" s=${20} />משמרת מהירה חדשה</button>`}>
    ${!manage && html`<${Seg} label="לאיזה יום" value=${day} onChange=${setDay} options=${[[yest, 'אתמול'], [today, 'היום'], [tom, 'מחר']]} />`}
    ${state.templates.length ? html`<div class="group">${state.templates.map(t => html`<div class="row"><button class="txt" style="min-height:44px;align-content:center" onClick=${() => manage ? setEdit(t) : add(t)}><b>${t.name}</b><span><bdi dir="ltr">${t.start}</bdi> עד <bdi dir="ltr">${t.end}</bdi>${t.rate != null ? `, ${num(t.rate)} ₪ לשעה` : ''}${t.pct && t.pct !== 100 ? `, תוספת ${t.pct - 100}%` : ''}</span></button><button class="round" aria-label=${'עריכת ' + t.name} onClick=${() => setEdit(t)}><${Icon} n="edit" s=${20} /></button>${!manage && html`<button class="btn sm main" onClick=${() => add(t)}>הוספה</button>`}</div>`)}</div>` : html`<p class="hint">שומרים כאן שעות קבועות, למשל בוקר, ערב או לילה, ומוסיפים משמרת בלחיצה אחת. לכל משמרת אפשר לתת גם שכר או תוספת משלה.</p>`}
  <//>`;
}
function TplSheet({ tpl, onClose }) {
  const { update, job } = useApp(), [t, setT] = useState({ name: '', start: job.routine?.start || '07:00', end: job.routine?.end || '15:00', pct: 100, rate: null, breakMin: null, ...tpl }), set = p => setT({ ...t, ...p }), ok = t.name.trim() && t.start !== t.end;
  const save = () => { const rec = { ...t, id: t.id || uid(), name: t.name.trim() }; update(s => { const i = s.templates.findIndex(x => x.id === rec.id); i < 0 ? s.templates.push(rec) : s.templates[i] = rec; }); onClose(); };
  return html`<${Sheet} title=${tpl.id ? 'עריכת משמרת מהירה' : 'משמרת מהירה חדשה'} onClose=${onClose} footer=${html`${tpl.id && html`<button class="btn bad" onClick=${() => { update(s => { s.templates = s.templates.filter(x => x.id !== tpl.id); }); onClose(); }}>מחיקה</button>`}<button class="btn main" style="flex:1" disabled=${!ok} onClick=${save}>שמירה</button>`}>
    <${Field} label="שם"><input class="inp" id="t-name" maxlength="24" dir="auto" placeholder="בוקר" value=${t.name} onInput=${e => set({ name: e.target.value })} /><//>
    <div class="two"><${TimeInput} id="t-start" label="כניסה" value=${t.start} onChange=${v => set({ start: v })} /><${TimeInput} id="t-end" label="יציאה" value=${t.end} onChange=${v => set({ end: v })} /></div>
    <${Block} label="הפסקה שיורדת מהשכר (בדקות)"><${Chips} label="הפסקה" value=${t.breakMin} onChange=${v => set({ breakMin: v })} options=${BREAKS} /><//>
    <div class="two"><${Field} label="שכר לשעה, אם שונה"><${NumInput} id="t-rate" value=${t.rate} placeholder=${num(rateAt(job, dayKey(new Date())))} unit="₪" onChange=${v => set({ rate: v })} /><//><${Field} label="תוספת למשמרת"><${NumInput} id="t-pct" value=${t.pct - 100 || null} placeholder="0" unit="%" max=${200} onChange=${v => set({ pct: 100 + (v || 0) })} /><//></div><//>`;
}

/* ---------- שיתוף וייצוא ---------- */
export function reportText(state, results, mk, only) {
  const t = summarize(state, mk, { jobId: only, results }), name = only ? state.jobs.find(j => j.id === only).name : state.jobs.length === 1 ? state.jobs[0].name : 'כל העבודות';
  const lines = [...t.rows].reverse().filter(s => !results.get(s.id).planned).map(s => { const r = results.get(s.id); return s.type === 'work' ? `${dm(r.key)} יום ${DAY_LETTER[weekday(r.key)]}  ${s.start.slice(11)} עד ${s.end.slice(11)}  (${hm(r.net)})${s.note ? '  ' + s.note : ''}` : `${dm(r.key)} יום ${DAY_LETTER[weekday(r.key)]}  ${typeName(s.type)}`; });
  return [`שעות ${monthName(mk)}, ${name}`, '', ...lines, '', `סה״כ: ${hm(t.net)} שעות ב-${t.days} ימים`, ...(t.ot > 0 ? [`מתוכן נוספות: ${hm(t.ot)}`] : []), `ברוטו: ${nis(t.gross)}`].join('\n');
}
export function reportCsv(state, results, mk, only) {
  const t = summarize(state, mk, { jobId: only, results }), pcts = Object.keys(t.by).map(Number).sort((a, b) => a - b), q = v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v), safe = v => /^[=+\-@]/.test(v) ? "'" + v : v, h = ms => (ms / HOUR).toFixed(2);
  const head = ['תאריך', 'יום', 'עבודה', 'סוג', 'כניסה', 'יציאה', 'הפסקה (דק׳)', 'שעות', ...pcts.map(p => p + '%'), 'שכר לשעה', 'שכר', 'בונוס', 'נסיעות', 'הערה'];
  const rows = [...t.rows].reverse().filter(s => !results.get(s.id).planned).map(s => { const r = results.get(s.id), j = state.jobs.find(x => x.id === s.job); return [r.key.split('-').reverse().join('/'), DAY_LETTER[weekday(r.key)], safe(j.name), typeName(s.type), s.start?.slice(11) || '', s.end?.slice(11) || '', Math.round(r.cut / MIN) || 0, s.type === 'work' ? h(r.net) : r.hours, ...pcts.map(p => h(r.parts[p] || 0)), r.rate.toFixed(2), r.pay.toFixed(2), r.bonus.toFixed(2), r.travel.toFixed(2), safe(s.note || '')]; });
  rows.push(['סה״כ', '', '', '', '', '', '', h(t.net), ...pcts.map(p => h(t.by[p].ms)), '', (t.base + t.extra + Object.values(t.absence).reduce((a, b) => a + b.pay, 0)).toFixed(2), t.bonus.toFixed(2), t.travel.toFixed(2), 'ברוטו ' + t.gross.toFixed(2)]);
  return '\ufeff' + [head, ...rows].map(r => r.map(q).join(',')).join('\r\n');
}
export function ShareSheet({ onClose }) {
  const { state, results, mk, only, toast, saveFile, copyText, open } = useApp(), text = reportText(state, results, mk, only);
  return html`<${Sheet} title=${'שיתוף ' + monthName(mk)} onClose=${onClose}>
    <pre class="note" style="white-space:pre-wrap;font:inherit;font-size:15px;margin:0;max-height:38dvh;overflow:auto">${text}</pre>
    <div class="stack"><button class="btn main full" onClick=${() => { onClose(); open('report'); }}><${Icon} n="list" s=${20} />דוח נוכחות ב-PDF</button><button class="btn full" onClick=${async () => { if (await copyText(text)) { onClose(); toast('הועתק. אפשר להדביק בוואטסאפ.'); } }}><${Icon} n="copy" s=${20} />העתקת הסיכום</button>
    <button class="btn full" onClick=${async () => { if (await saveFile(`שעות-${mk}.csv`, reportCsv(state, results, mk, only), 'text/csv')) onClose(); }}><${Icon} n="save" s=${20} />קובץ לאקסל</button></div><//>`;
}
