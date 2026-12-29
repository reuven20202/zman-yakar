// מסך "שכר": תלוש חי, נטו משוער, תחזית ויעד, בדיקת תלוש, השוואה בין חודשים ומחיר בשעות עבודה.
import { html, useState, useApp, Icon, Money, Hours, Tier, Roofs, Sheet, Field, NumInput, Row, nis, num, fmt } from './ui.js';
import { HOUR, monthName, addMonths, dayKey, MONTHS } from './calendar.js';
import { summarize, forecast, net, periodKey, taxPoints, soldierActive, rateAt, salaryAt, dailyAt, fullDays, TYPES } from './pay.js';
import { MonthNav, HideBtn, JobPick } from './shifts.js';
import { SlipRow } from './slipview.js';
import { OvertimeRow } from './overtime.js';

const label = (p, t) => p === 100 ? (t.by[100].days ? 'ימי עבודה' : 'שעות רגילות') : p >= 175 ? 'נוספות בשבת וחג' : p === 125 || !t.rest ? 'שעות נוספות' : t.ot ? 'שבת, חג ונוספות' : 'שבת וחג';

export function PayTab() {
  const { state, results, mk, setMk, only, open, now, update } = useApp(), t = summarize(state, mk, { jobId: only, results }), n = net(t.gross, t.pensionable, state.tax, mk);
  const cur = periodKey(state.jobs[0], dayKey(new Date(now))), isCur = mk === cur, scope = only ? { ...state, jobs: state.jobs.filter(j => j.id === only) } : state, f = mk >= cur ? forecast(scope, mk, now) : null, H = ms => num(ms / HOUR);
  const line = (name, sub, v, cls) => html`<tr class=${cls || ''}><th scope="row">${name}${sub && html`<small>${sub}</small>`}</th><td><${Money} v=${v} /></td></tr>`;
  const mono = scope.jobs.length === 1 && salaryAt(scope.jobs[0], mk + '-28') && scope.jobs[0], rates = b => b.days ? '' : b.rates.size === 1 ? html` × <bdi dir="ltr">${fmt([...b.rates][0])}</bdi> ₪` : ', לפי כמה תעריפים';
  const tax = state.tax, pts = taxPoints(tax, mk), sold = soldierActive(tax, mk);
  return html`<section class="tab"><div class="sky"><${MonthNav} />
      <div class="sum"><${HideBtn} /><p class="big"><${Money} v=${t.gross} /></p><p><span>ברוטו</span><span>נטו משוער <${Money} v=${n.net} whole /></span></p></div><${Roofs} h=${64} x=${330} /></div>
    <div class="pad stack wide" style="padding-top:14px">
      <${JobPick} />
      <div class="group slip"><table><caption class="vh">פירוט השכר של ${monthName(mk)}</caption><tbody>
        ${Object.keys(t.by).map(Number).sort((a, b) => a - b).map(p => line(html`<${Tier} p=${p}>${label(p, t)}<//>`, p === 100 && mono && t.by[p].days ? html`${t.by[p].days.size === 1 ? 'יום אחד' : t.by[p].days.size + ' ימים'} מתוך ${fullDays(mono, mk + '-15')}, <${Money} v=${dailyAt(mono, mk + '-28')} /> ליום` : html`<bdi dir="ltr">${H(t.by[p].ms)}</bdi> שעות${rates(t.by[p])}`, t.by[p].pay))}
        ${Object.entries(t.absence).map(([k, a]) => line(TYPES[k].name, a.days === 1 ? 'יום אחד' : `${a.days} ימים`, a.pay))}
        ${t.bonus > 0 && line('בונוסים וטיפים', null, t.bonus)}${t.travel > 0 && line('החזר נסיעות', state.jobs.some(j => j.travelMode === 'month') ? null : `${t.days} ימי עבודה`, t.travel)}
        ${!t.gross && html`<tr><th scope="row">עוד אין שכר לחודש הזה</th><td /></tr>`}
        ${line('ברוטו', null, t.gross, 'tot')}
        ${line('מס הכנסה', `${num(pts)} נקודות זיכוי${sold ? ', כולל חייל משוחרר' : ''}`, -n.income, 'minus')}${line('ביטוח לאומי ומס בריאות', null, -(n.ni + n.health), 'minus')}${tax.pension && line('פנסיה', `${num(tax.pensionPct)}% מהשכר הרגיל`, -n.pension, 'minus')}
        ${line('נטו משוער', null, n.net, 'tot')}
      </tbody></table></div>
      ${scope.jobs.map(j => html`<${OvertimeRow} job=${j} />`)}
      <div class="group">${scope.jobs.map(j => html`<${SlipRow} job=${j} />`)}
        <${Row} icon="soldier" label="נקודות זיכוי ופנסיה" sub=${state.setup.tax ? 'לדיוק הנטו' : 'כמה פרטים קצרים, והנטו מדויק יותר'} onClick=${() => open('tax')} /></div>
      ${f && html`<${Goal} t=${t} f=${f} n=${net(f.gross, f.pensionable, state.tax, mk)} isCur=${isCur} />`}
      ${state.jobs.some(j => j.routine?.on) && html`<div class="group"><${Row} icon="calc" label="מה אם?" sub="עוד יום בשבוע, העלאה או ימים בלי עבודה: כמה זה משנה" onClick=${() => open('whatif')} /></div>`}
      <${Year} />
      <${Price} />
    </div></section>`;
}

function Goal({ t, f, n, isCur }) {
  const { state, open, mk } = useApp(), goal = state.settings.goal || 0, max = Math.max(goal, f.gross, t.gross, 1), pct = v => Math.min(100, v / max * 100) + '%', left = goal - f.gross, rate = rateAt(state.jobs[0], dayKey(new Date()));
  const has = f.added > 0 || f.gross > t.gross + .5;
  if (!has && !goal) return html`<div class="group"><${Row} icon="target" label="יעד לחודש" sub="קובעים סכום, והאפליקציה מראה כמה נשאר" onClick=${() => open('goal')} /></div>`;
  return html`<div><div class="h2row"><h2>${isCur ? 'סוף החודש' : 'התוכנית ל' + monthName(mk, false)}</h2><button class="link" onClick=${() => open('goal')}>${goal ? 'שינוי היעד' : 'קביעת יעד'}</button></div>
    <div class="group goal"><p class="big2"><${Money} v=${f.gross} whole /></p>
    <p class="hint">${has ? html`ברוטו צפוי, בערך <${Money} v=${n.net} whole /> נטו. ${f.added > 0 ? `כולל ${f.added === 1 ? 'יום עבודה אחד שנשאר' : f.added + ' ימי עבודה שנשארו'} לפי השגרה.` : 'כולל המשמרות המתוכננות.'}` : 'לא נשארו משמרות בחודש הזה.'}</p>
    <div class="track" role="img" aria-label=${`עד עכשיו ${nis(t.gross)}, צפוי ${nis(f.gross)}${goal ? `, יעד ${nis(goal)}` : ''}`}><i class="fc" style=${{ width: pct(f.gross) }} /><i style=${{ width: pct(t.gross) }} />${goal > 0 && html`<u style=${{ insetInlineStart: `calc(${pct(goal)} - 3px)` }} />`}</div>
    ${goal > 0 && html`<div class="kv"><span>${left > 0 ? html`חסרים <${Money} v=${left} whole /> ליעד` : 'היעד בהישג יד'}</span><b>${left > 0 ? `בערך ${Math.ceil(left / rate)} שעות` : html`<${Money} v=${goal} whole />`}</b></div>`}</div></div>`;
}

function Year() {
  const { state, results, mk, setMk } = useApp(), y = mk.slice(0, 4), list = Array.from({ length: 12 }, (_, i) => { const k = `${y}-${String(i + 1).padStart(2, '0')}`; return { k, t: summarize(state, k, { results }) }; }), max = Math.max(...list.map(x => x.t.gross), 1), sum = list.reduce((a, x) => a + x.t.gross, 0), hrs = list.reduce((a, x) => a + x.t.net, 0), n = list.filter(x => x.t.gross > 0).length;
  if (n < 2) return null; // עמודה אחת לא אומרת כלום
  return html`<div><div class="h2row"><h2>שנת ${y}</h2><span class="hint"><${Money} v=${sum} whole />, <${Hours} ms=${hrs} /> שעות</span></div>
    <div class="group year">${list.map(({ k, t }, i) => html`<button class=${k === mk ? 'on' : ''} aria-label=${`${MONTHS[i]}: ${nis(t.gross)}`} aria-current=${k === mk ? 'true' : undefined} onClick=${() => { setMk(k); scrollTo({ top: 0, behavior: 'smooth' }); }}><i style=${{ height: t.gross / max * 100 + '%', opacity: t.gross ? undefined : .2 }} />${i + 1}</button>`)}</div></div>`;
}

function Price() {
  const { state, mk } = useApp(), [v, setV] = useState(null), rate = rateAt(state.jobs[0], dayKey(new Date())), g = rate * 182, keep = net(g, g, state.tax, mk).net / g, hours = v / (rate * keep), day = state.jobs[0].absHours || 8;
  return html`<div><div class="h2row"><h2>כמה זה בשעות עבודה?</h2></div><div class="group goal"><${Field} label="מחיר"><${NumInput} id="price" value=${v} unit="₪" placeholder="למשל 1,200" onChange=${setV} /><//>
    <p class="hint">${v > 0 ? html`<b style="color:var(--ink);font-weight:600">${hours < 1 ? `${Math.ceil(hours * 60)} דקות עבודה` : `${num(Math.round(hours * 10) / 10)} שעות עבודה`}</b>${hours > day * 1.5 ? `, שהן ${num(Math.round(hours / day * 10) / 10)} ימים` : ''}. לפי ${fmt(rate * keep)} ₪ נטו לשעה.` : 'לפי השכר לשעה אחרי מס משוער במשרה מלאה.'}</p></div></div>`;
}

/* ---------- גיליונות ---------- */
export function GoalSheet({ onClose }) {
  const { state, update } = useApp(), [v, setV] = useState(state.settings.goal || null), save = x => { update(s => { s.settings.goal = x || 0; }); onClose(); };
  return html`<${Sheet} title="יעד לחודש" onClose=${onClose} dirty=${(v || 0) !== (state.settings.goal || 0)} footer=${html`${state.settings.goal > 0 && html`<button class="btn" onClick=${() => save(0)}>בלי יעד</button>`}<button class="btn main" style="flex:1" disabled=${!v} onClick=${() => save(v)}>שמירה</button>`}><${Field} label="ברוטו לחודש"><${NumInput} id="goal" value=${v} unit="₪" placeholder="7000" onChange=${setV} /><//><//>`;
}
export function TaxSheet({ onClose }) {
  const { state, update, mk } = useApp(), [d, setD] = useState(state.tax), set = p => setD({ ...d, ...p }), active = soldierActive(d, mk);
  return html`<${Sheet} title="נקודות זיכוי ופנסיה" onClose=${onClose} dirty=${JSON.stringify(d) !== JSON.stringify(state.tax)} footer=${html`<button class="btn main full" disabled=${d.soldier > 0 && !d.soldierEnd} onClick=${() => { update(s => { s.tax = d; s.setup.tax = true; }); onClose(); }}>שמירה</button>`}>
    <${Field} label="נקודות זיכוי" hint="תושב ישראל: 2.25. תושבת: 2.75. תואר, ילדים ועלייה מוסיפים נקודות."><${NumInput} id="tax-points" value=${d.points} max=${30} onChange=${v => set({ points: v ?? 0 })} /><//>
    <div class="group"><button type="button" class="row" role="switch" aria-checked=${d.soldier > 0} onClick=${() => set({ soldier: d.soldier ? 0 : 2 })}><${Icon} n="soldier" /><span class="txt"><b>חייל משוחרר</b><span>2 נקודות נוספות ל-36 חודשים</span></span><i class="sw" /></button></div>
    ${d.soldier > 0 && html`<${Field} label="החודש שבו נגמר שירות החובה" hint=${!d.soldierEnd ? 'מי שהמשיך לקבע סופר מסוף שירות החובה, לא מסוף הקבע.' : active ? `ההטבה בתוקף עד ${monthName(addMonths(d.soldierEnd, 36))}. צריך לרשום אותה בטופס 101 אצל המעסיק.` : `לפי התאריך הזה ההטבה לא חלה על ${monthName(mk)}.`}><input class="inp" id="tax-soldier" type="month" placeholder="2025-04" value=${d.soldierEnd} onInput=${e => set({ soldierEnd: /^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value) ? e.target.value : '' })} /><//>`}
    <div class="group"><button type="button" class="row" role="switch" aria-checked=${d.pension} onClick=${() => set({ pension: !d.pension })}><${Icon} n="pension" /><span class="txt"><b>יורדת לי פנסיה מהשכר</b><span>מי שהגיע בלי קופה פעילה מתחיל אחרי חצי שנה</span></span><i class="sw" /></button></div>
    ${d.pension && html`<${Field} label="אחוז שיורד מהעובד"><${NumInput} id="tax-pension" value=${d.pensionPct} unit="%" max=${20} onChange=${v => set({ pensionPct: v ?? 0 })} /><//>`}
    <p class="hint">הנטו הוא הערכה לפי מדרגות המס ונקודת הזיכוי של 2026, שנשארות גם ב-2027, ולפי תקרות ביטוח לאומי של 2026. הוא לא כולל קרן השתלמות, תיאום מס או ניכויים אישיים.</p><//>`;
}
