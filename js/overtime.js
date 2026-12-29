// מעקב שעות נוספות במשכורת חודשית: סופר לפי החוק בצד, בלי לשנות את השכר שמוצג.
import { html, useState, useApp, Icon, Money, Hours, Sheet, Toggle, Row, nis, num, fmt, hm } from './ui.js';
import { HOUR, weekday, DAY_LETTER, monthName } from './calendar.js';
import { compute, summarize, salaryAt, rateAt, OT_PRESETS } from './pay.js';

export const tracks = (job, key) => !!salaryAt(job, key) && job.ot === 'none' && !job.otIn;
const presetOf = job => job.routine?.on && job.routine.days.length > 5 ? 'law6' : 'law5';
// ימים עם שעות נוספות, והשווי שלהן לפי משכורת חלקי 182. שבת וחג לא נספרים כאן, כי התוספת שלהם אחרת
export function overtimeOf(state, mk, job, now = Date.now()) {
  if (!tracks(job, mk + '-28')) return null;
  const shadow = { ...job, ot: presetOf(job) }, mine = state.shifts.filter(s => s.job === job.id && s.type === 'work'), results = compute(mine, [shadow], now), t = summarize({ ...state, jobs: [shadow], shifts: mine }, mk, { results }), days = new Map();
  for (const s of t.rows) {
    const r = results.get(s.id); if (r.planned || r.rest || !r.ot) continue;
    const d = days.get(r.key) || { key: r.key, a: 0, b: 0, value: 0 }; d.a += r.parts[125] || 0; d.b += r.parts[150] || 0; d.value += ((r.parts[125] || 0) * 1.25 + (r.parts[150] || 0) * 1.5) / HOUR * r.rate; days.set(r.key, d);
  }
  const list = [...days.values()].sort((x, y) => x.key < y.key ? -1 : 1), sum = k => list.reduce((n, d) => n + d[k], 0);
  return { list, a: sum('a'), b: sum('b'), ms: sum('a') + sum('b'), value: sum('value'), rate: rateAt(job, mk + '-28'), limit: OT_PRESETS[presetOf(job)] };
}
const short = k => `יום ${DAY_LETTER[weekday(k)]} ${+k.slice(8)}/${+k.slice(5, 7)}`;

export function OvertimeRow({ job }) {
  const { state, mk, now, open } = useApp(), o = overtimeOf(state, mk, job, now); if (!o?.ms) return null;
  return html`<div class="group"><${Row} icon="clock" label="שעות נוספות שהצטברו" sub=${html`<${Hours} ms=${o.ms} /> שעות, שווי משוער <${Money} v=${o.value} whole />. לא נכלל בשכר למעלה`} onClick=${() => open('overtime', { id: job.id })} /></div>`;
}
export function OvertimeSheet({ id, onClose }) {
  const { state, mk, now, update, copyText, toast, open } = useApp(), job = state.jobs.find(j => j.id === id) || state.jobs[0], [first] = useState(() => overtimeOf(state, mk, job, now)), o = overtimeOf(state, mk, job, now) || first, lim = hm(o.limit.day * HOUR);
  const text = () => [`שלום, רציתי להבין איך מחושבות השעות הנוספות שלי. לפי הרישום שלי ב${monthName(mk)} עבדתי ${hm(o.ms)} שעות נוספות, מעבר ל-${lim} שעות ביום:`, '', ...o.list.map(d => `${short(d.key)}: ${hm(d.a + d.b)}`), '', 'האם הן כלולות במשכורת, או שמגיע עליהן תשלום נפרד? תודה!'].join('\n');
  return html`<${Sheet} title=${'שעות נוספות, ' + monthName(mk)} onClose=${onClose} footer=${html`<button class="btn" onClick=${() => open('report')}><${Icon} n="list" s=${20} />דוח</button><button class="btn main" style="flex:1" onClick=${async () => { if (await copyText(text())) toast('ההודעה הועתקה.'); }}><${Icon} n="copy" s=${20} />העתקת שאלה למעסיק</button>`}>
    <div><p class="big2"><${Hours} ms=${o.ms} /> שעות</p><p class="hint">שווי משוער <${Money} v=${o.value} /> ברוטו. זה לא נכלל בשכר שהאפליקציה מציגה.</p></div>
    <div class="group slip"><table><caption class="vh">שעות נוספות לפי יום</caption><tbody>
      ${o.list.map(d => html`<tr><th scope="row">${short(d.key)}<small>${d.a ? html`<bdi dir="ltr">${hm(d.a)}</bdi> ב-125%` : ''}${d.b ? html`, <bdi dir="ltr">${hm(d.b)}</bdi> ב-150%` : ''}</small></th><td><${Money} v=${d.value} /></td></tr>`)}</tbody></table></div>
    <div class="note"><${Icon} n="info" s=${22} /><p>ההערכה סופרת מה שמעבר ל-<bdi dir="ltr">${lim}</bdi> שעות ביום או ${o.limit.week} בשבוע, לפי ${fmt(o.rate)} ₪ לשעה (המשכורת חלקי 182). הפסקה בלי תשלום תוריד מזה.</p></div>
    <p class="hint">גם במשכורת חודשית בדרך כלל מגיע תשלום על שעות נוספות. יש חריגים, למשל תפקידי הנהלה או אמון, וחוזה שקובע תוספת קבועה על שעות נוספות. כדאי לבדוק מה כתוב אצלך.</p>
    <div class="group"><${Toggle} icon="coins" on=${!!job.otIn} label="המשכורת שלי כוללת שעות נוספות" sub="המעקב יוסתר. מחזירים אותו בעבודה, שעות נוספות" onChange=${v => { update(s => { s.jobs.find(j => j.id === job.id).otIn = v; }); if (v) onClose(); }} /></div><//>`;
}
