// "מה אם": אותו חישוב של התחזית על חודש שלם, פעם לפי ההגדרות של היום ופעם לפי השינוי. שום דבר לא נשמר.
import { html, useState, useApp, Icon, Money, Sheet, Block, Field, NumInput, TimeInput, Days, Chips } from './ui.js';
import { monthName, addMonths, addDays, parse, dayKey } from './calendar.js';
import { forecast, net, rateAt, salaryAt, period, fullDays, HOURS_MONTH } from './pay.js';

export function scenario(state, job, mk, { days, start, end, pay, off = 0 } = {}) {
  const key = mk + '-15', monthly = !!salaryAt(job, key), amount = pay ?? (monthly ? salaryAt(job, key) : rateAt(job, key)), r = job.routine;
  const j = { ...job, since: '2000-01-01', rates: [{ from: '2000-01-01', ...(monthly ? { salary: amount, rate: amount / HOURS_MONTH } : { rate: amount }) }], routine: { ...r, on: true, days: days ?? r.days, start: start ?? r.start, end: end ?? r.end } };
  const now = +parse(addDays(period(j, mk)[0], -1)), base = { ...state, jobs: [j], shifts: [], skips: [], live: null }, f0 = forecast(base, mk, now), skip = f0.rows.slice(0, off).map(s => `${j.id}:${s.start.slice(0, 10)}`), f = off ? forecast({ ...base, skips: skip }, mk, now) : f0, n = net(f.gross, f.pensionable, state.tax, mk);
  return { gross: f.gross, net: n.net, days: f.days, full: fullDays(j, key), amount, monthly };
}
export function WhatIfSheet({ onClose }) {
  const { state, job } = useApp(), r = job.routine, next = addMonths(dayKey(new Date()).slice(0, 7), 1), [mk, setMk] = useState(next), cur = scenario(state, job, mk), [d, setD] = useState({ days: r.days, start: r.start, end: r.end, pay: cur.amount, off: 0 }), set = p => setD({ ...d, ...p }), ok = d.days.length > 0 && d.pay > 0 && d.start !== d.end, alt = ok ? scenario(state, job, mk, d) : cur, diff = alt.net - cur.net, dg = alt.gross - cur.gross;
  const col = (name, s) => html`<div><p class="hint">${name}</p><p class="big2"><${Money} v=${s.net} whole /></p><p class="hint">נטו משוער</p><p class="hint">ברוטו <${Money} v=${s.gross} whole /></p><p class="hint">${s.days === 1 ? 'יום אחד' : s.days + ' ימי עבודה'}</p></div>`, changed = Math.abs(dg) > .5 || Math.abs(diff) > .5;
  return html`<${Sheet} title="מה אם?" onClose=${onClose}>
    <div class="group goal"><div class="two">${col('כמו היום', cur)}${col('עם השינוי', alt)}</div>
      <p role="status" class="diff">${!changed ? 'משנים משהו למטה, ורואים כאן את ההפרש.' : html`<b style=${{ color: diff >= 0 ? 'var(--good)' : 'var(--bad)' }}><${Money} v=${Math.abs(diff)} whole /> ${diff >= 0 ? 'יותר' : 'פחות'} נטו בחודש</b>, ו-<${Money} v=${Math.abs(dg)} whole /> ${dg >= 0 ? 'יותר' : 'פחות'} ברוטו`}</p></div>
    <${Chips} line label="חודש לחישוב" value=${mk} onChange=${setMk} options=${[0, 1, 2, 3].map(i => addMonths(next, i)).map(m => [m, monthName(m, false)])} />
    <${Block} label="ימי עבודה בשבוע"><${Days} value=${d.days} onChange=${days => set({ days })} /><//>
    <${Field} label=${cur.monthly ? 'ברוטו לחודש מלא' : 'שכר לשעה, ברוטו'}><${NumInput} id="wi-pay" value=${d.pay} unit="₪" onChange=${pay => set({ pay })} /><//>
    ${!cur.monthly && html`<div class="two"><${TimeInput} id="wi-start" label="כניסה" value=${d.start} onChange=${start => set({ start })} /><${TimeInput} id="wi-end" label="יציאה" value=${d.end} onChange=${end => set({ end })} /></div>`}
    <${Block} label="ימים בלי עבודה ובלי תשלום"><div class="stepper"><button type="button" class="round" aria-label="יום פחות" disabled=${!d.off} onClick=${() => set({ off: d.off - 1 })}><${Icon} n="right" s=${20} /></button><b aria-live="polite">${d.off === 0 ? 'אין' : d.off === 1 ? 'יום אחד' : d.off + ' ימים'}</b><button type="button" class="round" aria-label="עוד יום" disabled=${d.off >= 22} onClick=${() => set({ off: d.off + 1 })}><${Icon} n="left" s=${20} /></button></div><//>
    <p class="hint">חישוב לחודש שלם לפי השגרה, בלי חגים ובלי משמרות שכבר נרשמו. ${cur.monthly ? `ב${monthName(mk, false)} חודש מלא הוא ${cur.full} ימי עבודה. ` : ''}חופשה בתשלום לא משנה את הסכום. שום דבר לא נשמר.</p><//>`;
}
