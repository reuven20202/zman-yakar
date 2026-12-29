// רכיבים משותפים: סכומים, שעות, גיליון תחתון, שדות ובחירות.
import { html, createContext, useContext, useState, useEffect, useRef } from './vendor/preact.js';
import { Icon } from './icons.js';
import { ROOFS } from './sky.js';
import { HOUR, MIN, DAY_LETTER, DAYS, MONTHS, weekday, parse, addDays, dayKey, holiday, hebrewDate, isRestDay, monthOf } from './calendar.js';
import { TYPES } from './pay.js';

export const AppCtx = createContext(null), SheetCtx = createContext({ out: false });
export const useApp = () => useContext(AppCtx);

/* ---------- תצוגת מספרים ---------- */
const nf2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
export const fmt = v => nf2.format(Math.round(v * 100) / 100 || 0);
export const nis = v => fmt(v) + ' ₪';
export const hm = ms => { const m = Math.round(ms / MIN); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
export const num = v => String(Math.round(v * 100) / 100);
export function Money({ v, whole, sign }) {
  const { state } = useApp();
  if (state.settings.hide) return html`<bdi class="money" dir="rtl" aria-label="הסכום מוסתר">••• ₪</bdi>`;
  const [a, b] = (whole ? nf0.format(Math.round(v)) : fmt(Math.abs(v))).split('.');
  return html`<bdi class="money" dir="rtl"><bdi dir="ltr">${sign && v > 0 ? '+' : v < 0 ? '−' : ''}${a}${b ? html`<small>.${b}</small>` : ''}</bdi> <small>₪</small></bdi>`;
}
export const Hours = ({ ms }) => html`<bdi dir="ltr">${hm(ms)}</bdi>`;
export const T = ({ s }) => html`<bdi dir="ltr">${s.slice(-5)}</bdi>`;
export const tierColor = p => +p === 100 ? 'var(--p100)' : +p === 125 ? 'var(--p125)' : 'var(--p150)';
export const Tier = ({ p, children }) => html`<span class="tier" style=${{ '--c': tierColor(p) }}><bdi dir="ltr">${p}%</bdi>${children}</span>`;
export const TierBar = ({ segs }) => html`<span class="tb" aria-hidden="true">${segs.map(s => html`<i style=${{ flexGrow: s.to - s.from, background: tierColor(s.pct) }} />`)}</span>`;

export const dayTitle = (key, long = true) => `יום ${long ? DAYS[weekday(key)] : DAY_LETTER[weekday(key)]}, ${+key.slice(8)} ב${MONTHS[+key.slice(5, 7) - 1]}`;
export const dm = key => `${+key.slice(8)}.${+key.slice(5, 7)}`;
export const typeColor = t => `var(--${t})`;

/* ---------- שמיים וגגות ---------- */
export const Roofs = ({ h = 58, x = 180, w = 400 }) => html`<svg class="roofs" style=${{ height: h + 'px' }} viewBox=${`${x} -8 ${w} ${h}`} preserveAspectRatio="xMidYMin slice" aria-hidden="true">
  <g class="far">${ROOFS.far.map(d => html`<path d=${d} />`)}</g><g class="near">${ROOFS.near.map(d => html`<path d=${d} />`)}</g><path class="lights" d=${ROOFS.lights} /></svg>`;

/* ---------- גיליון תחתון ---------- */
export function Sheet({ title, onClose, children, footer, dirty }) {
  const box = useRef(), { out } = useContext(SheetCtx), [ask, setAsk] = useState(false), pull = useRef(null);
  useEffect(() => {
    const back = document.activeElement; box.current.focus({ preventScroll: true });
    return () => { back?.isConnected && back.focus?.({ preventScroll: true }); };
  }, []);
  const close = () => out || (dirty ? setAsk(true) : onClose());
  const last = useRef(); last.current = close;
  useEffect(() => { // Escape סוגר את הגיליון העליון, גם אם הפוקוס אבד
    const f = e => { if (e.key === 'Escape' && [...document.querySelectorAll('.sheet:not(.out)')].at(-1) === box.current) last.current(); };
    document.addEventListener('keydown', f); return () => document.removeEventListener('keydown', f);
  }, []);
  const key = e => {
    if (e.key !== 'Tab') return;
    const f = [...box.current.querySelectorAll('button,input,textarea,select,a[href]')].filter(x => !x.disabled && x.offsetParent), first = f[0], end = f.at(-1);
    if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) { e.preventDefault(); end.focus(); } else if (!e.shiftKey && document.activeElement === end) { e.preventDefault(); first.focus(); }
  };
  const drag = {
    onPointerDown: e => { if (e.target.closest('button')) return; pull.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); },
    onPointerMove: e => { if (pull.current != null) box.current.style.transform = `translateY(${Math.max(0, e.clientY - pull.current)}px)`; },
    onPointerUp: e => { if (pull.current == null) return; const d = e.clientY - pull.current; pull.current = null; box.current.style.transform = ''; if (d > 90) close(); },
    onPointerCancel: () => { pull.current = null; box.current.style.transform = ''; },
  };
  return html`<div class=${'veil' + (out ? ' out' : '')} onClick=${close} />
    <div class=${'sheet' + (out ? ' out' : '')} role="dialog" aria-modal="true" aria-label=${title} tabindex="-1" ref=${box} onKeyDown=${key}>
      <header ...${drag}><h2>${title}</h2><button class="round" aria-label="סגירה" onClick=${close}><${Icon} n="x" s=${20} /></button></header>
      <div class="body">${children}</div>
      ${ask ? html`<footer role="alert"><p class="txt">לצאת בלי לשמור?</p><button class="btn sm bad" onClick=${onClose}>יציאה</button><button class="btn sm main" onClick=${() => setAsk(false)}>להישאר</button></footer>` : footer && html`<footer>${footer}</footer>`}
    </div>`;
}

/* ---------- שדות ---------- */
export const Field = ({ label, hint, err, children }) => html`<label class="field"><span class="lab">${label}</span>${children}${err ? html`<small class="err" role="alert">${err}</small>` : hint ? html`<small>${hint}</small>` : null}</label>`;
export const Block = ({ label, hint, children }) => html`<div class="field" role="group" aria-label=${label}><span class="lab">${label}</span>${children}${hint ? html`<small>${hint}</small>` : null}</div>`;
export function NumInput({ value, onChange, unit, placeholder, id, max = 1e6 }) {
  const show = v => v == null || v === '' ? '' : String(v), [t, setT] = useState(show(value));
  useEffect(() => { if (parseFloat(t) !== value && !(t === '' && (value == null || value === ''))) setT(show(value)); }, [value]);
  const type = e => {
    const raw = e.target.value.replace(/,/g, '.').replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1');
    if (raw !== e.target.value) e.target.value = raw;
    setT(raw); const n = parseFloat(raw); onChange(Number.isFinite(n) ? Math.min(n, max) : null);
  };
  return html`<span class="unit"><input class="inp" id=${id} type="text" inputmode="decimal" autocomplete="off" dir="ltr" value=${t} placeholder=${placeholder} onInput=${type} />${unit && html`<i>${unit}</i>`}</span>`;
}
export const TimeInput = ({ value, onChange, label, id }) => html`<${Field} label=${label}><input class="inp" id=${id} type="time" value=${value} onChange=${e => e.target.value && onChange(e.target.value)} onInput=${e => e.target.value && onChange(e.target.value)} /><//>`;
export const DateInput = ({ value, onChange, label, hint, id, min }) => html`<${Field} label=${label} hint=${hint}><input class="inp" id=${id} type="date" min=${min} value=${value} onChange=${e => e.target.value && onChange(e.target.value)} /><//>`;
export const Seg = ({ value, onChange, options, label }) => html`<div class="seg" role="radiogroup" aria-label=${label}>${options.map(([v, t]) => html`<button type="button" role="radio" aria-checked=${v === value} onClick=${() => onChange(v)}>${t}</button>`)}</div>`;
export const Chips = ({ value, onChange, options, label, line }) => html`<div class=${'chips' + (line ? ' line' : '')} role="radiogroup" aria-label=${label}>${options.map(([v, t]) => html`<button type="button" class="chip" role="radio" aria-checked=${v === value} onClick=${() => onChange(v)}>${t}</button>`)}</div>`;
export const Toggle = ({ on, onChange, label, sub, icon }) => html`<button type="button" class="row" role="switch" aria-checked=${on} onClick=${() => onChange(!on)}>${icon && html`<${Icon} n=${icon} />`}<span class="txt"><b>${label}</b>${sub && html`<span>${sub}</span>`}</span><i class="sw" /></button>`;
export const Row = ({ icon, label, sub, val, onClick, color }) => html`<button type="button" class="row" onClick=${onClick}>${icon && html`<${Icon} n=${icon} />`}<span class="txt"><b style=${color && { color }}>${label}</b>${sub && html`<span>${sub}</span>`}</span>${val != null && html`<span class="val">${val}</span>`}<${Icon} n="left" s=${16} /></button>`;
export const Days = ({ value, onChange }) => html`<div class="seg" role="group" aria-label="ימי עבודה">${DAY_LETTER.map((d, i) => html`<button type="button" role="checkbox" aria-checked=${value.includes(i)} aria-label=${'יום ' + DAYS[i]} onClick=${() => onChange(value.includes(i) ? value.filter(x => x !== i) : [...value, i].sort())}>${d}</button>`)}</div>`;

/* ---------- לוח חודש ---------- */
export function Calendar({ mk, cell, onPick, selected, pick, label }) {
  const first = mk + '-01', lead = weekday(first), today = dayKey(new Date()), days = [];
  for (let k = first; monthOf(k) === mk; k = addDays(k, 1)) days.push(k);
  return html`<div class=${'cal' + (pick ? ' pick' : '')} role="group" aria-label=${label}>${DAY_LETTER.map(d => html`<span class="wd" aria-hidden="true">${d}</span>`)}${Array.from({ length: lead }, () => html`<span />`)}
    ${days.map(k => { const h = holiday(k), c = cell?.(k) || {}, on = selected?.has(k); return html`<button type="button" class=${[k === today && 'today', isRestDay(k) && 'rest', on && 'on'].filter(Boolean).join(' ')} aria-pressed=${pick ? on : undefined} style=${c.color && { '--c': c.color }}
      aria-label=${`${dayTitle(k)}, ${hebrewDate(k).text}${h ? ', ' + h.name : ''}${c.say ? ', ' + c.say : ''}`} onClick=${() => onPick(k)}>${+k.slice(8)}${pick ? null : html`<span class="he">${hebrewDate(k).letter}</span>`}${c.text && html`<span class="h" dir="ltr">${c.text}</span>`}${c.color && !on && html`<i class="bar2" />`}</button>`; })}</div>`;
}
export const typeName = t => TYPES[t].name;
export function useNow(ms, on = true) {
  const [n, set] = useState(Date.now());
  useEffect(() => {
    if (!on) return; let id; const tick = () => { set(Date.now()); id = setTimeout(tick, ms - Date.now() % ms + 5); }; id = setTimeout(tick, ms - Date.now() % ms + 5);
    const wake = () => document.visibilityState === 'visible' && set(Date.now()); document.addEventListener('visibilitychange', wake);
    return () => { clearTimeout(id); document.removeEventListener('visibilitychange', wake); };
  }, [ms, on]);
  return n;
}
export { html, useState, useEffect, useRef, Icon, parse, HOUR };
