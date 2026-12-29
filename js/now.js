// מסך "עכשיו": חוגת היממה, כניסה ויציאה, הפסקה, והכסף שמצטבר בזמן אמת.
import { html, useState, useRef, useApp, useNow, Icon, Money, Hours, T, Tier, Roofs, Sheet, Field, TimeInput, DateInput, Block, hm, dayTitle, TierBar } from './ui.js';
import { HOUR, MIN, stamp, dayKey, parse, addDays, sunTimes, hebrewDate, holiday, weekday, weekStart, monthName, addMonths } from './calendar.js';
import { compute, summarize, periodKey, missingDays, routineShift } from './pay.js';
import { uid } from './store.js';

const C = 160, RAD = 138, W = 17;
const at = (h, r) => { const a = (h / 24 * 360 + 90) * Math.PI / 180; return [C + r * Math.cos(a), C + r * Math.sin(a)]; }; // 12 בצהריים למעלה, חצות למטה
const arc = (h1, h2, r = RAD) => { const [x1, y1] = at(h1, r), [x2, y2] = at(h2, r); return `M${x1.toFixed(2)} ${y1.toFixed(2)}A${r} ${r} 0 ${h2 - h1 > 12 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`; };
const skyTier = p => `var(--d${p === 100 ? 100 : p === 125 ? 125 : 150})`; // על רקע השמיים: אותם גוונים, בהירים יותר
const hourOf = d => { const x = new Date(d); return x.getHours() + x.getMinutes() / 60 + x.getSeconds() / 3600; };

export function Dial({ now, segs = [], plan, children, day }) {
  const sun = sunTimes(dayKey(new Date(now))), rise = hourOf(sun.rise), set = hourOf(sun.set), h = hourOf(now), [mx, my] = at(h, RAD);
  const span = (a, b) => { const x = hourOf(a); return [x, x + Math.min(23.95, (b - a) / HOUR)]; };
  return html`<div class="dial"><svg viewBox="0 0 320 320" aria-hidden="true">
    <defs><radialGradient id="gl"><stop offset="0" stop-color=${day ? '#ffe9ae' : '#cfdcff'} stop-opacity=".85" /><stop offset="1" stop-color=${day ? '#ffd36b' : '#cfdcff'} stop-opacity="0" /></radialGradient></defs>
    <circle cx=${C} cy=${C} r=${RAD - W / 2 - 5} fill="var(--face)" stroke="var(--rim2)" />
    <circle cx=${C} cy=${C} r=${RAD} fill="none" stroke="var(--track)" stroke-width=${W} />
    <circle cx=${C} cy=${C} r=${RAD + W / 2 + 4} fill="none" stroke="var(--bezel)" stroke-width="1.8" /><path d=${arc(rise, set)} fill="none" stroke="var(--daylight)" stroke-width=${W} />
    ${Array.from({ length: 24 }, (_, i) => { const [a, b] = at(i, 118), [c, d] = at(i, i % 6 ? 114 : 110); return html`<line x1=${a} y1=${b} x2=${c} y2=${d} stroke="var(--tick)" stroke-opacity=${i % 6 ? .4 : 1} stroke-width=${i % 6 ? 1.4 : 2.4} />`; })}
    ${[[6, 6], [12, 12], [18, 18], [0, 24]].map(([i, t]) => { const [x, y] = at(i, 97); return html`<text x=${x} y=${y + 5} text-anchor="middle" fill="var(--num)" font-size="14" font-weight="500">${t}</text>`; })}
    ${plan && html`<path d=${arc(...span(...plan))} fill="none" stroke="var(--plan)" stroke-width=${W - 7} stroke-dasharray="1.6 5.6" />`}
    ${segs.map((s, i) => { const [a, b] = span(s.from, s.to); return b - a > .004 && html`<path d=${arc(a, b)} fill="none" stroke=${skyTier(s.pct)} stroke-width=${W} />${i === 0 && html`<circle cx=${at(a, RAD)[0]} cy=${at(a, RAD)[1]} r=${W / 2} fill=${skyTier(s.pct)} />`}${i === segs.length - 1 && html`<circle cx=${at(b, RAD)[0]} cy=${at(b, RAD)[1]} r=${W / 2} fill=${skyTier(s.pct)} />`}`; })}
    <circle cx=${mx} cy=${my} r="34" fill="url(#gl)" /><circle cx=${mx} cy=${my} r="12" fill=${day ? '#ffe08a' : '#e9eefb'} stroke="#fff" stroke-width="2.5" />${!day && html`<circle cx=${mx - 3} cy=${my - 3} r="2.6" fill="#b9c4de" /><circle cx=${mx + 4} cy=${my + 3} r="1.8" fill="#b9c4de" />`}
  </svg><div class="mid">${children}</div></div>`;
}

function Hold({ live, onDone, onTap }) {
  const [on, setOn] = useState(false), [nudge, setNudge] = useState(false), t = useRef(), done = useRef(false);
  const down = e => { if (e.button) return; e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); done.current = false; setOn(true); t.current = setTimeout(() => { done.current = true; setOn(false); navigator.vibrate?.(30); onDone(); }, 750); };
  const up = () => { clearTimeout(t.current); setOn(false); if (!done.current) { setNudge(true); setTimeout(() => setNudge(false), 500); onTap(); done.current = true; } };
  return html`<button class=${'hold' + (on ? ' on' : '') + (nudge ? ' nudge' : '')} aria-label=${live ? 'יציאה מהמשמרת. לחיצה ארוכה' : 'כניסה למשמרת. לחיצה ארוכה'} onPointerDown=${down} onPointerUp=${up} onPointerCancel=${() => { clearTimeout(t.current); setOn(false); done.current = true; }} onContextMenu=${e => e.preventDefault()}
    onKeyDown=${e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); onTap(); } }}>
    <div class="disc"><svg class="prog" viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="45" /></svg><${Icon} n=${live ? 'stopOn' : 'playOn'} s=${30} /></div><span>${live ? 'להחזיק ליציאה' : 'להחזיק לכניסה'}</span></button>`;
}

export function NowTab() {
  const { state, update, open, toast, job, setJob, results, sky } = useApp(), live = state.live, now = useNow(live ? 1000 : 10000);
  const today = dayKey(new Date(now)), J = live ? state.jobs.find(j => j.id === live.job) || job : job;
  const isBreak = !!live?.breaks?.some(b => !b.e), hol = holiday(today);

  let r = null, end = null, done = null;
  if (live) {
    const from = weekStart(live.start.slice(0, 10)), near = state.shifts.filter(s => s.job === J.id && s.type === 'work' && s.start >= from && s.start < live.start);
    const s = { ...live, type: 'work', live: true, end: null }; r = compute([...near, s], [J], now).get(live.id);
    if (J.routine?.on) { const e = routineShift(J, live.start.slice(0, 10)).end; if (e > stamp(new Date(now)) && e > live.start) { end = e; done = compute([...near, { ...s, end: e, live: false, breaks: (live.breaks || []).filter(b => b.e) }], [J], now).get(live.id); } }
  }
  const curPct = r?.segs.at(-1)?.pct || 100;
  let toOT = null; if (r && curPct === 100 && Number.isFinite(r.limit)) { const used = r.net + state.shifts.filter(s => s.job === J.id && s.type === 'work' && s.start.slice(0, 10) === r.key).reduce((t, s) => t + (results.get(s.id)?.net || 0), 0); toOT = r.limit - used; }

  const start = when => { const id = uid(); update(s => { s.live = { id, job: job.id, start: when, breaks: [] }; }); toast('משמרת טובה!', 'ביטול', () => update(s => { if (s.live?.id === id) s.live = null; })); };
  const stop = when => {
    const t = when || stamp(new Date()), l = state.live;
    if (t <= l.start) { update(s => { s.live = null; }); return toast('המשמרת הייתה קצרה מדקה, אז היא לא נשמרה.', 'ביטול', () => update(s => { s.live = l; })); }
    const breaks = (l.breaks || []).map(b => ({ s: b.s, e: b.e || t })).filter(b => b.e > b.s && b.s < t), rec = { id: l.id, type: 'work', job: l.job, start: l.start, end: t, ...(breaks.length && { breaks }), ...(l.note && { note: l.note }), ...(l.pct && { pct: l.pct }), ...(l.rate != null && { rate: l.rate }) };
    update(s => { s.shifts.push(rec); s.live = null; }); open('done', { id: l.id, live: l });
  };
  const toggleBreak = () => { const t = stamp(new Date()); update(s => { const b = s.live.breaks ||= [], openB = b.find(x => !x.e); if (openB) { openB.e = t; if (openB.e <= openB.s) b.splice(b.indexOf(openB), 1); } else b.push({ s: t, e: null }); }); };

  // הצעה אחת לפי השגרה, במקום לזכור לבד
  const rs = J?.routine?.on && J.routine.days.includes(weekday(today)) && !hol?.rest ? routineShift(J, today) : null, nowS = stamp(new Date(now));
  const hasToday = state.shifts.some(s => (s.date || s.start.slice(0, 10)) === today);
  let offer = null;
  if (live && J.routine?.on) { const e = routineShift(J, live.start.slice(0, 10)).end; if (e > live.start && now - parse(e) > 2 * HOUR) offer = html`<p>עדיין במשמרת? לפי השגרה היציאה הייתה ב-<${T} s=${e} />.</p><button class="btn sm main" onClick=${() => stop(e)}><span>יצאתי ב-<${T} s=${e} /></span></button>`; }
  else if (live && now - parse(live.start) > 14 * HOUR) offer = html`<p>המשמרת פתוחה כבר ${hm(now - parse(live.start))} שעות.</p><button class="btn sm main" onClick=${() => open('live')}>תיקון</button>`;
  else if (!live && rs && !hasToday && nowS > rs.start && nowS < rs.end) offer = html`<p>לפי השגרה התחלת היום ב-<${T} s=${rs.start} />.</p><button class="btn sm main" onClick=${() => start(rs.start)}><span>נכנסתי ב-<${T} s=${rs.start} /></span></button>`;
  else if (!live) {
    const miss = missingDays(state, addDays(today, -7), rs && nowS >= rs.end ? today : addDays(today, -1)).at(-1);
    if (miss) offer = html`<p>${miss.key === today ? 'היום לא נרשמה משמרת.' : `לא נרשמה משמרת ב${dayTitle(miss.key)}.`}</p><button class="btn sm main" onClick=${() => open('shift', { date: miss.key, job: miss.job.id })}>השלמה</button>`;
    else if (+today.slice(8) >= 5 && +today.slice(8) <= 15) { // המעסיק חייב למסור תלוש עד ה-9 בחודש
      const last = addMonths(periodKey(J, today), -1);
      if (!state.slips[`${last}:${J.id}`] && summarize(state, last, { jobId: J.id, results }).count) offer = html`<p>התלוש של ${monthName(last, false)} כבר הגיע?</p><button class="btn sm main" onClick=${() => open('slip', { id: J.id })}>בדיקת תלוש</button>`;
    }
  }

  const mk = periodKey(J, today), sum = summarize(state, mk, { results });
  const plan = live ? (end ? [now, +parse(end)] : null) : rs && !hasToday ? [+parse(rs.start), +parse(rs.end)] : null;
  const segsToday = live ? r.segs : state.shifts.filter(s => s.type === 'work' && s.start.slice(0, 10) === today).flatMap(s => results.get(s.id)?.segs || []);

  return html`<section class="now"><div class="sky">
    <div class="head">${state.jobs.length > 1 && !live
      ? html`<button class="job" onClick=${() => setJob(state.jobs[(state.jobs.indexOf(job) + 1) % state.jobs.length].id)} aria-label=${`העבודה הנבחרת: ${job.name}. מעבר לעבודה הבאה`}><h1>${J?.name}</h1><${Icon} n="repeat" s=${18} /></button>`
      : html`<h1>${J?.name || 'זמן יקר'}</h1>`}<p style="margin-inline-start:auto;padding-inline:6px;text-align:end;font-size:15px;line-height:1.3;font-weight:500">${dayTitle(today)}<br />${hebrewDate(today).text}${hol ? ', ' + hol.name : ''}</p></div>
    <div class="dialbox"><${Dial} now=${now} day=${sky.day} segs=${segsToday} plan=${plan}>
      ${live ? html`<p>${isBreak ? 'בהפסקה' : 'במשמרת'} כבר <${Hours} ms=${Math.max(0, Math.floor((now - parse(isBreak ? live.breaks.find(b => !b.e).s : live.start)) / MIN)) * MIN} /></p><div class="t m"><${Money} v=${r.pay} /></div><p>${isBreak ? 'הסכום מחכה' : html`<${Tier} p=${curPct}>לשעה עכשיו<//>`}</p>`
      : html`<p>לא במשמרת</p><div class="t" dir="ltr">${stamp(new Date(now)).slice(11)}</div><p>${hasToday ? 'היום כבר נרשמה משמרת' : rs ? html`היום <bdi dir="ltr">${J.routine.start}</bdi> עד <bdi dir="ltr">${J.routine.end}</bdi>` : hol?.rest ? hol.name : 'אין משמרת קבועה היום'}</p>`}
    <//></div>
    <${Roofs} h=${96} />
  </div>
  <div class="ground">
    <dl class="facts">${live
      ? html`<div><span>${done ? html`ביציאה ב-<${T} s=${end} />` : 'נטו שעות עבודה'}</span><b>${done ? html`<${Money} v=${done.pay} />` : html`<${Hours} ms=${r.net} />`}</b></div><div><span>${toOT > 0 ? 'שעות נוספות בעוד' : 'שעות נוספות'}</span><b>${toOT > 0 ? html`<${Hours} ms=${toOT} />` : html`<${Hours} ms=${r.ot} />`}</b></div>`
      : html`<div><span>${monthName(mk, false)} עד עכשיו</span><b><${Money} v=${sum.gross} /></b></div><div><span>שעות החודש</span><b><${Hours} ms=${sum.net} /></b></div>`}</dl>
    ${offer && html`<div class="offer">${offer}</div>`}
    <div class="punch">
      ${live ? html`<button class="side" aria-pressed=${isBreak} onClick=${toggleBreak}><i><${Icon} n="coffee" s=${25} /></i>${isBreak ? 'סוף הפסקה' : 'הפסקה'}</button>` : html`<button class="side" onClick=${() => open('shift', { date: today })}><i><${Icon} n="plus" s=${25} /></i>רישום ידני</button>`}
      <${Hold} live=${!!live} onDone=${() => live ? stop() : start(stamp(new Date()))} onTap=${() => toast('להחזיק עד שהטבעת מתמלאת.', live ? 'יציאה עכשיו' : 'כניסה עכשיו', () => live ? stop() : start(stamp(new Date())))} />
      ${live ? html`<button class="side" onClick=${() => open('live')}><i><${Icon} n="edit" s=${25} /></i>תיקון</button>` : html`<button class="side" onClick=${() => open('quick')}><i><${Icon} n="quick" s=${25} /></i>הוספה מהירה</button>`}
    </div>
  </div></section>`;
}

/* ---------- תיקון משמרת פתוחה ---------- */
export function LiveSheet({ onClose }) {
  const { state, update, toast } = useApp(), l = state.live, [d, setD] = useState(l && { date: l.start.slice(0, 10), start: l.start.slice(11), note: l.note || '', breaks: l.breaks || [] });
  if (!l) return null;
  const st = `${d.date}T${d.start}`, bad = st > stamp(new Date()) ? 'שעת הכניסה עוד לא הגיעה.' : Date.now() - parse(st) > 24 * HOUR ? 'משמרת פתוחה יכולה להימשך עד 24 שעות.' : null;
  const save = () => { update(s => { if (s.live) Object.assign(s.live, { start: st, note: d.note.trim(), breaks: d.breaks }); }); onClose(); };
  return html`<${Sheet} title="תיקון המשמרת" onClose=${onClose} dirty=${st !== l.start || d.note !== (l.note || '') || d.breaks.length !== (l.breaks || []).length} footer=${html`<button class="btn main full" disabled=${!!bad} onClick=${save}>שמירה</button>`}>
    <div class="two"><${DateInput} id="live-date" label="תאריך" value=${d.date} onChange=${v => setD({ ...d, date: v })} /><${TimeInput} id="live-start" label="שעת כניסה" value=${d.start} onChange=${v => setD({ ...d, start: v })} /></div>
    ${bad && html`<p class="hint" style="color:var(--bad)" role="alert">${bad}</p>`}
    ${d.breaks.length > 0 && html`<${Block} label="הפסקות"><div class="group">${d.breaks.map((b, i) => html`<div class="row"><${Icon} n="coffee" /><span class="txt"><b><${T} s=${b.s} /> עד ${b.e ? html`<${T} s=${b.e} />` : 'עכשיו'}</b></span><button class="round" aria-label="מחיקת ההפסקה" onClick=${() => setD({ ...d, breaks: d.breaks.filter((_, k) => k !== i) })}><${Icon} n="trash" s=${20} /></button></div>`)}</div><//>`}
    <${Field} label="הערה"><textarea class="inp" id="live-note" rows="2" value=${d.note} onInput=${e => setD({ ...d, note: e.target.value })} /><//>
    <button class="btn bad" onClick=${() => { const keep = state.live; update(s => { s.live = null; }); onClose(); toast('המשמרת בוטלה.', 'החזרה', () => update(s => { s.live = keep; })); }}><${Icon} n="trash" s=${20} />ביטול המשמרת</button>
  <//>`;
}

/* ---------- סיכום ביציאה ---------- */
export function DoneSheet({ id, live, onClose }) {
  const { state, results, update, open } = useApp(), s = state.shifts.find(x => x.id === id), r = results.get(id);
  if (!s || !r) return null;
  const j = state.jobs.find(x => x.id === s.job), m = summarize(state, periodKey(j, r.key), { results });
  return html`<${Sheet} title="המשמרת נשמרה" onClose=${onClose} footer=${html`<button class="btn main full" onClick=${onClose}>סגירה</button>`}>
    <div><p class="big2"><${Money} v=${r.pay} /></p><p class="hint"><${Hours} ms=${r.net} /> שעות, מ-<${T} s=${s.start} /> עד <${T} s=${s.end} />${r.cut > 0 ? html`, אחרי הפסקה של ${Math.round(r.cut / MIN)} דקות` : ''}</p></div>
    <${TierBar} segs=${r.segs} />
    <div class="key">${Object.entries(r.parts).map(([p, ms]) => html`<${Tier} p=${p}><${Hours} ms=${ms} /><//>`)}</div>
    <div class="kv"><span>${monthName(m.mk)} עד עכשיו</span><b><${Money} v=${m.gross} /></b></div>
    <div class="two"><button class="btn" onClick=${() => { onClose(); open('shift', { id }); }}><${Icon} n="edit" s=${20} />עריכה</button><button class="btn" onClick=${() => { update(x => { x.shifts = x.shifts.filter(y => y.id !== id); x.live = live; }); onClose(); }}><${Icon} n="undo" s=${20} />ביטול היציאה</button></div>
  <//>`;
}
