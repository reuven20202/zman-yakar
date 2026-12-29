// מסך "עבודה": פרטי העבודה, כללי החישוב, השגרה, המשמרות המהירות, הגיבוי והתצוגה.
import { html, useState, useApp, Icon, Money, Roofs, Sheet, Field, Block, NumInput, TimeInput, Seg, Chips, Days, Row, Toggle, num, fmt } from './ui.js';
import { dayKey, DAY_LETTER } from './calendar.js';
import { newJob, rateAt, salaryAt, dailyAt, HOURS_MONTH, OT_PRESETS } from './pay.js';
import { remindLine } from './remind.js';
import { cloud, setCloud, cloudLine, newCode, cleanCode, saveCloud, loadCloud, dropCloud } from './cloud.js';
import { uid, packBackup, readBackup, emptyState } from './store.js';

const listDays = d => { const s = [...d].sort(); return s.length > 2 && s.every((x, i) => !i || x === s[i - 1] + 1) ? `${DAY_LETTER[s[0]]} עד ${DAY_LETTER[s.at(-1)]}` : s.map(x => DAY_LETTER[x]).join(', '); };
const OTNAME = { law5: 'לפי החוק, 5 ימים בשבוע', law6: 'לפי החוק, 6 ימים בשבוע', custom: 'לפי שעות שקבעתי', none: 'לא מחושבות' };

export function WorkTab() {
  const { state, job, setJob, open, update, info } = useApp(), st = state.setup, today = dayKey(new Date());
  const todo = [!st.break && ['coffee', 'האם ההפסקה יורדת מהשכר?', 'משנה את הסכום של כל משמרת ארוכה', 'break'], !st.travel && ['bus', 'מגיע החזר נסיעות?', 'עד 22.60 ₪ ליום, לפי צו ההרחבה', 'travel'], !st.tax && ['soldier', 'נקודות זיכוי ופנסיה', 'כדי שהנטו יהיה קרוב לתלוש', 'tax'], !job.routine.on && ['repeat', 'ימים ושעות קבועים', 'כדי לקבל הצעות, השלמות ותחזית', 'routine']].filter(Boolean);
  return html`<section class="tab"><div class="sky"><div class="head"><h1>${job.name}</h1><button class="round" aria-label="עריכת העבודה" onClick=${() => open('job', { id: job.id })}><${Icon} n="edit" s=${21} /></button></div>
      <div class="sum"><p class="big"><${Money} v=${salaryAt(job, today) || rateAt(job, today)} /></p><p><span>${salaryAt(job, today) ? html`לחודש מלא, <${Money} v=${dailyAt(job, today)} /> ליום` : 'לשעה'}</span>${job.monthStart > 1 && html`<span>החודש מתחיל ב-${job.monthStart}</span>`}</p></div><${Roofs} h=${64} x=${180} /></div>
    <div class="pad stack wide" style="padding-top:14px">
      ${state.jobs.length > 1 && html`<${Chips} line label="עבודה" value=${job.id} onChange=${setJob} options=${state.jobs.map(j => [j.id, j.name])} />`}
      ${todo.length > 0 && html`<div><div class="h2row"><h2>עוד ${todo.length === 1 ? 'פרט אחד' : todo.length + ' פרטים'} לחישוב מדויק</h2></div><div class="group">${todo.map(([i, l, s, k]) => html`<${Row} icon=${i} label=${l} sub=${s} onClick=${() => open(k)} />`)}</div></div>`}
      <div><div class="h2row"><h2>איך מחושב השכר</h2></div><div class="group">
        <${Row} icon="percent" label="שעות נוספות" sub=${job.ot === 'custom' ? `אחרי ${num(job.otDay)} שעות ביום` : OTNAME[job.ot]} onClick=${() => open('ot')} />
        <${Row} icon="night" label="שבת וחג" sub=${job.rest ? '150% מכניסת שבת או חג ועד צאתם' : 'כמו יום רגיל'} onClick=${() => open('ot')} />
        <${Row} icon="coffee" label="הפסקה" sub=${job.breakMode === 'auto' ? `יורדות ${job.breakMin} דקות במשמרת של יותר מ-${num(job.breakOver)} שעות` : 'לא יורדת מהשכר'} onClick=${() => open('break')} />
        <${Row} icon="bus" label="נסיעות" sub=${job.travelMode === 'day' ? `${fmt(job.travelDay)} ₪ ליום עבודה` : job.travelMode === 'month' ? `${fmt(job.travelMonth)} ₪ לחודש` : 'לא מחושבות'} onClick=${() => open('travel')} />
        <${Row} icon="sick" label="מחלה וחופשה" sub=${`${num(job.absHours)} שעות ליום, מחלה ${job.sick.map(x => x + '%').join(', ')}`} onClick=${() => open('absence')} />
        <${Row} icon="soldier" label="נקודות זיכוי ופנסיה" sub="לחישוב הנטו" onClick=${() => open('tax')} /></div></div>
      <div><div class="h2row"><h2>קיצורים</h2></div><div class="group">
        <${Row} icon="repeat" label="השגרה שלי" sub=${job.routine.on ? html`${listDays(job.routine.days)}, <bdi dir="ltr">${job.routine.start}</bdi> עד <bdi dir="ltr">${job.routine.end}</bdi>` : 'לא הוגדרה'} onClick=${() => open('routine')} />
        ${!self.claude && html`<${Row} icon="bell" label="תזכורות" sub=${remindLine()} onClick=${() => open('remind')} />`}
        <${Row} icon="quick" label="משמרות מהירות" sub=${state.templates.length ? state.templates.map(t => t.name).join(', ') : 'הוספה בלחיצה אחת, גם עם שכר משלהן'} onClick=${() => open('quick', { manage: true })} />
        <${Row} icon="work" label="עבודה נוספת" sub="כל העבודות נספרות יחד" onClick=${() => open('job', {})} /></div></div>
      <div><div class="h2row"><h2>האפליקציה</h2></div><div class="group"><div class="row" style="flex-wrap:wrap"><${Icon} n="theme" /><span class="txt"><b>מראה</b></span><div style="flex:1 1 230px"><${Seg} label="מראה" value=${state.settings.theme} onChange=${v => update(s => { s.settings.theme = v; })} options=${[['gold', 'זהב'], ['dark', 'שמיים'], ['light', 'בהיר']]} /></div></div>
        <${Row} icon="save" label="גיבוי ושחזור" sub=${info.where === 'claude' ? 'הנתונים שמורים בחשבון שלך' : cloudLine()} onClick=${() => open('backup')} /></div></div>
      <p class="hint" style="padding-inline:4px">זמן יקר, בלי פרסומות ובלי תשלום. החישובים הם הערכה לפי ההגדרות כאן, והתלוש הוא שקובע.</p>
    </div></section>`;
}

const useJobDraft = () => { const { job, update } = useApp(), [d, setD] = useState(job); return [d, p => setD({ ...d, ...p }), (extra, done) => { update(s => { Object.assign(s.jobs.find(j => j.id === job.id), d); extra && (s.setup[extra] = true); }); done(); }, JSON.stringify(d) !== JSON.stringify(job)]; };
const Save = ({ onClick, disabled }) => html`<button class="btn main full" disabled=${disabled} onClick=${onClick}>שמירה</button>`;

export function OtSheet({ onClose }) {
  const [d, set, save, dirty] = useJobDraft(), p = OT_PRESETS[d.ot];
  return html`<${Sheet} title="שעות נוספות ושבת" onClose=${onClose} dirty=${dirty} footer=${html`<${Save} onClick=${() => save('ot', onClose)} />`}>
    <${Block} label="מתי מתחילות שעות נוספות"><div class="group" role="radiogroup">${Object.entries(OTNAME).map(([k, n]) => html`<button type="button" class="row" role="radio" aria-checked=${d.ot === k} onClick=${() => set({ ot: k })}><span class="txt"><b>${n}</b>${k === 'law5' ? html`<span>אחרי 8:36 שעות ביום או 42 בשבוע</span>` : k === 'law6' ? html`<span>אחרי 8 שעות ביום או 42 בשבוע</span>` : k === 'none' ? html`<span>כל השעות לפי 100%</span>` : null}</span>${d.ot === k && html`<${Icon} n="check" s=${22} />`}</button>`)}</div><//>
    ${d.ot === 'custom' && html`<${Field} label="שעות רגילות ביום"><${NumInput} id="ot-day" value=${d.otDay} unit="שעות" max=${24} onChange=${v => set({ otDay: v || 0 })} /><//>`}
    ${d.ot === 'law5' && html`<${Block} label="יום מקוצר (7:36 שעות), אם נקבע"><${Chips} label="יום מקוצר" value=${d.shortDay} onChange=${v => set({ shortDay: v })} options=${[[null, 'אין'], ...[0, 1, 2, 3, 4].map(i => [i, DAY_LETTER[i]])]} /><//>`}
    ${p && html`<div class="note"><${Icon} n="info" s=${22} /><p>השעתיים הנוספות הראשונות בכל יום הן 125%, ומהשלישית 150%. במשמרת לילה, ביום שישי ובערב חג היום הרגיל הוא 7 שעות.</p></div>`}
    <div class="group"><${Toggle} icon="night" on=${d.rest} onChange=${v => set({ rest: v })} label="150% בשבת ובחג" sub="שעות נוספות בשבת: 175% ו-200%" />${d.ot === 'none' && salaryAt(d, dayKey(new Date())) && html`<${Toggle} icon="clock" on=${!d.otIn} onChange=${v => set({ otIn: !v })} label="מעקב שעות נוספות" sub="נספרות בצד לפי החוק, בלי לשנות את השכר" />`}</div><//>`;
}
export function BreakSheet({ onClose }) {
  const [d, set, save, dirty] = useJobDraft();
  return html`<${Sheet} title="הפסקה" onClose=${onClose} dirty=${dirty} footer=${html`<${Save} onClick=${() => save('break', onClose)} />`}>
    <${Block} label="מה קורה עם זמן ההפסקה"><${Seg} label="הפסקה" value=${d.breakMode} onChange=${v => set({ breakMode: v })} options=${[['none', 'לא יורדת מהשכר'], ['auto', 'יורדת אוטומטית']]} /><//>
    ${d.breakMode === 'auto' && html`<div class="two"><${Field} label="כמה יורד"><${NumInput} id="br-min" value=${d.breakMin} unit="דקות" max=${240} onChange=${v => set({ breakMin: v || 0 })} /><//><${Field} label="במשמרת של יותר מ"><${NumInput} id="br-over" value=${d.breakOver} unit="שעות" max=${24} onChange=${v => set({ breakOver: v || 0 })} /><//></div>`}
    <div class="note"><${Icon} n="info" s=${22} /><p>מעסיק לא חייב לשלם על זמן ההפסקה, אלא אם דרש להישאר במקום העבודה. אם לא ברור מה נהוג אצלך, התלוש הראשון יראה: משווים את מספר השעות שבו למה שרשום כאן.</p></div>
    <p class="hint">הפסקה שנרשמת בזמן המשמרת, בכפתור הקפה, יורדת תמיד לפי הזמן שנמדד.</p><//>`;
}
export function TravelSheet({ onClose }) {
  const [d, set, save, dirty] = useJobDraft();
  return html`<${Sheet} title="החזר נסיעות" onClose=${onClose} dirty=${dirty} footer=${html`<${Save} onClick=${() => save('travel', onClose)} />`}>
    <${Seg} label="נסיעות" value=${d.travelMode} onChange=${v => set({ travelMode: v })} options=${[['none', 'אין'], ['day', 'לפי יום'], ['month', 'חופשי חודשי']]} />
    ${d.travelMode === 'day' && html`<${Field} label="סכום ליום עבודה"><${NumInput} id="tr-day" value=${d.travelDay} unit="₪" onChange=${v => set({ travelDay: v || 0 })} /><//>`}
    ${d.travelMode === 'month' && html`<${Field} label="סכום לחודש"><${NumInput} id="tr-month" value=${d.travelMonth} unit="₪" onChange=${v => set({ travelMonth: v || 0 })} /><//>`}
    <div class="note"><${Icon} n="info" s=${22} /><p>לפי צו ההרחבה משלמים את הזול מבין השניים: מחיר הנסיעה באוטובוס, עד 22.60 ₪ ליום, או חופשי חודשי. ההחזר מגיע גם למי שנוסע ברכב פרטי, ולא מגיע בימים של הסעה מהעבודה.</p></div><//>`;
}
export function AbsenceSheet({ onClose }) {
  const [d, set, save, dirty] = useJobDraft(), s = [0, 1, 2, 3].map(i => d.sick[i] ?? d.sick.at(-1));
  return html`<${Sheet} title="מחלה וחופשה" onClose=${onClose} dirty=${dirty} footer=${html`<${Save} onClick=${() => save('absence', onClose)} />`}>
    <${Field} label="שעות ליום חופשה, מחלה או חג"><${NumInput} id="ab-hours" value=${d.absHours} unit="שעות" max=${24} onChange=${v => set({ absHours: v || 0 })} /><//>
    <${Block} label="תשלום על ימי מחלה" hint="ברירת המחדל לפי החוק: 0%, 50%, 50%, ומהיום הרביעי 100%."><div class="two">${['יום ראשון', 'יום שני', 'יום שלישי', 'מהיום הרביעי'].map((n, i) => html`<${Field} label=${n}><${NumInput} id=${'sick' + i} value=${s[i]} unit="%" max=${100} onChange=${v => set({ sick: s.map((x, k) => k === i ? v || 0 : x) })} /><//>`)}</div><//><//>`;
}
export function RoutineSheet({ onClose }) {
  const [d, set, save, dirty] = useJobDraft(), r = d.routine, up = p => set({ routine: { ...r, ...p } });
  return html`<${Sheet} title="השגרה שלי" onClose=${onClose} dirty=${dirty} footer=${html`${d.routine.on && html`<button class="btn" onClick=${() => up({ on: false })}>בלי שגרה</button>`}<button class="btn main" style="flex:1" disabled=${r.start === r.end || !r.days.length} onClick=${() => save('routine', onClose)}>שמירה</button>`}>
    <div class="group"><${Toggle} icon="repeat" on=${r.on} onChange=${v => up({ on: v })} label="יש לי ימים ושעות קבועים" sub="לפי זה מגיעות ההצעות והתחזית" /></div>
    ${r.on && html`<${Block} label="ימים"><${Days} value=${r.days} onChange=${v => up({ days: v })} /><//>
    <div class="two"><${TimeInput} id="ro-start" label="כניסה" value=${r.start} onChange=${v => up({ start: v })} /><${TimeInput} id="ro-end" label="יציאה" value=${r.end} onChange=${v => up({ end: v })} /></div>`}<//>`;
}

/* ---------- עבודה: פרטים ושכר ---------- */
export function JobSheet({ id, onClose }) {
  const { state, update, toast, setJob } = useApp(), old = id && state.jobs.find(j => j.id === id), today = dayKey(new Date()), mon = !!old && !!salaryAt(old, today), was = old && (salaryAt(old, today) || rateAt(old, today));
  const [d, setD] = useState({ name: old?.name || '', rate: was ?? null, month: mon, from: today, start: old?.monthStart || 1 }), [sure, setSure] = useState(false), set = p => setD({ ...d, ...p }), changed = old && (d.rate !== was || d.month !== mon), entry = from => d.month ? { from, rate: d.rate / HOURS_MONTH, salary: d.rate } : { from, rate: d.rate }, used = old && state.shifts.some(s => s.job === old.id);
  const save = () => {
    const nid = old?.id || uid();
    update(s => {
      if (!old) return void s.jobs.push(newJob({ id: nid, name: d.name.trim(), rates: [entry('2000-01-01')], monthStart: d.start, ...(d.month && { ot: 'none' }) }));
      const j = s.jobs.find(x => x.id === id); j.name = d.name.trim(); j.monthStart = d.start;
      if (changed) j.rates = d.from === 'all' ? [entry('2000-01-01')] : [...j.rates.filter(r => r.from < d.from), entry(d.from)];
      if (d.month && !mon) j.ot = 'none'; // המשכורת כבר כוללת את היום כולו
    });
    if (!old) setJob(nid); onClose();
  };
  const del = () => { const keep = JSON.parse(JSON.stringify(state)); update(s => { s.jobs = s.jobs.filter(j => j.id !== id); s.shifts = s.shifts.filter(x => x.job !== id); for (const k in s.slips) if (k.endsWith(':' + id)) delete s.slips[k]; if (s.live?.job === id) s.live = null; }); onClose(); toast('העבודה נמחקה.', 'החזרה', () => update(s => Object.assign(s, keep))); };
  return html`<${Sheet} title=${old ? 'פרטי העבודה' : 'עבודה חדשה'} onClose=${onClose} dirty=${old ? d.name !== old.name || changed || d.start !== old.monthStart : !!d.name} footer=${html`<${Save} disabled=${!d.name.trim() || !d.rate} onClick=${save} />`}>
    <${Field} label="שם"><input class="inp" id="job-name" maxlength="40" dir="auto" value=${d.name} onInput=${e => set({ name: e.target.value })} /><//>
    <${Block} label="איך משלמים לך"><${Seg} label="איך משלמים לך" value=${d.month} onChange=${v => v !== d.month && set({ month: v, rate: v === mon ? was : null, from: 'all' })} options=${[[false, 'לפי שעה'], [true, 'משכורת חודשית']]} /><//>
    <${Field} label=${d.month ? 'ברוטו לחודש מלא' : 'שכר לשעה, ברוטו'} hint=${d.month ? 'חודש מלא הוא ימים א׳ עד ה׳, בלי חגים. על כל יום שלא עובדים יורד שכר של יום אחד. שעות נוספות לא נספרות, ואפשר לשנות את זה במסך העבודה.' : null}><${NumInput} id="job-rate" value=${d.rate} unit="₪" placeholder=${d.month ? '9000' : '35.40'} onChange=${v => set({ rate: v })} /><//>
    ${changed && d.rate > 0 && html`<${Block} label="ממתי השכר החדש?" hint=${d.from === 'all' ? 'כל המשמרות יחושבו מחדש.' : 'משמרות מלפני התאריך הזה יישארו לפי השכר הקודם.'}><${Seg} label="ממתי" value=${d.from === 'all' ? 'all' : 'date'} onChange=${v => set({ from: v === 'all' ? 'all' : today })} options=${[['date', 'מתאריך מסוים'], ['all', 'תיקון לכולן']]} />${d.from !== 'all' && html`<input class="inp" type="date" id="job-from" aria-label="תאריך התחלה" value=${d.from} onChange=${e => e.target.value && set({ from: e.target.value })} />`}<//>`}
    <${Field} label="היום שבו מתחיל חודש השכר" hint=${d.start > 1 ? `מה-${d.start} עד ה-${d.start - 1} בחודש שאחריו.` : 'מתחילת החודש ועד סופו.'}><${NumInput} id="job-start" value=${d.start} max=${28} onChange=${v => set({ start: Math.max(1, Math.round(v || 1)) })} /><//>
    ${old && state.jobs.length > 1 && (sure ? html`<div class="note"><${Icon} n="warn" s=${22} /><p>${used ? 'גם כל המשמרות של העבודה הזאת יימחקו.' : 'למחוק את העבודה?'}</p><button class="btn sm bad" onClick=${del}>מחיקה</button></div>` : html`<button class="btn bad" onClick=${() => setSure(true)}><${Icon} n="trash" s=${20} />מחיקת העבודה</button>`)}<//>`;
}

/* ---------- גיבוי ---------- */
// גיבוי אוטומטי: מציגים קוד, מוודאים שנשמר, ורק אז מפעילים
function AutoBackup() {
  const { state, toast, copyText } = useApp(), [c, setC] = useState(cloud), [code, setCode] = useState(null), [ok, setOk] = useState(false), [show, setShow] = useState(false), [wait, setWait] = useState(false), [err, setErr] = useState(null), fresh = () => setC(cloud());
  const turnOn = async () => { setWait(true); setErr(null); setCloud({ on: true, code, mark: null, last: null }); if (await saveCloud(state)) { setCode(null); toast('הגיבוי הראשון נשמר.'); } else { setCloud({ on: false }); setErr('הגיבוי לא נשמר. צריך חיבור לאינטרנט, ואז אפשר לנסות שוב.'); } fresh(); setWait(false); };
  const turnOff = () => { const old = cloud().code; setCloud({ on: false, mark: null }); fresh(); toast('הגיבוי האוטומטי כבוי.', 'מחיקת העותקים', () => dropCloud(old).then(() => { setCloud({ code: null }); toast('העותקים נמחקו מהשרת.'); }, () => toast('אין חיבור. העותקים לא נמחקו.'))); };
  const box = v => html`<p class="code" dir="ltr">${v}</p><button class="btn full" onClick=${async () => { if (await copyText('קוד השחזור של זמן יקר: ' + v)) toast('הקוד הועתק. עכשיו מדביקים אותו בפתקים.'); }}><${Icon} n="copy" s=${20} />העתקת הקוד</button>`;
  return html`<${Block} label="גיבוי אוטומטי">
    ${err && html`<p class="hint" style="color:var(--bad)" role="alert">${err}</p>`}
    ${c.on ? html`<div class="group"><${Toggle} icon="save" on=${true} label="פועל" sub=${cloudLine()} onChange=${turnOff} /><${Row} icon=${show ? 'eyeoff' : 'eye'} label=${show ? 'הסתרת קוד השחזור' : 'הצגת קוד השחזור'} onClick=${() => setShow(!show)} /></div>${show && box(c.code)}`
    : code ? html`<div class="note"><${Icon} n="warn" s=${22} /><p>זה קוד השחזור שלך. שומרים אותו בפתקים או בסיסמאות של האייפון. בלי הקוד אי אפשר לפתוח את הגיבוי, וגם אי אפשר לשחזר אותו.</p></div>${box(code)}
      <button type="button" class="tick" role="checkbox" aria-checked=${ok} onClick=${() => setOk(!ok)}><i><${Icon} n="check" s=${15} /></i>שמרתי את הקוד</button><button class="btn main full" disabled=${!ok || wait} onClick=${turnOn}>${wait ? 'שומר…' : 'הפעלה'}</button>`
    : html`<button class="btn main full" onClick=${() => setCode(c.code || newCode())}><${Icon} n="save" s=${20} />הפעלת גיבוי אוטומטי</button><p class="hint">אחרי כל שינוי נשמר באינטרנט עותק נעול, ואפשר לחזור עד עשרה ימי שימוש אחורה. רק הקוד שלך פותח אותו.</p>`}<//>`;
}
function CodeRestore({ onFound }) {
  const [v, setV] = useState(''), [wait, setWait] = useState(false), [err, setErr] = useState(null), [days, setDays] = useState(null), [day, setDay] = useState(null), code = cleanCode(v.replace(/^[^A-Za-z0-9]*/, ''));
  const get = async d => { setWait(true); setErr(null); try { const r = await loadCloud(code, d); setDays(r.days); setDay(r.day); onFound(r.data, code.match(/.{4}/g).join('-')); } catch (e) { setErr(/[א-ת]/.test(e.message) ? e.message : e.name === 'OperationError' ? 'הגיבוי לא נפתח. כדאי לבדוק את הקוד.' : 'אין חיבור כרגע. אפשר לנסות שוב.'); } finally { setWait(false); } };
  return html`<${Block} label="שחזור לפי קוד"><input class="inp" id="bk-code" dir="ltr" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" aria-label="קוד שחזור" value=${v} onInput=${e => { setV(e.target.value); setDays(null); }} />
    ${v.length > 0 && html`<button class="btn full" disabled=${!code || wait} onClick=${() => get()}>${wait ? 'מחפש…' : 'חיפוש הגיבוי'}</button>`}${err && html`<p class="hint" style="color:var(--bad)" role="alert">${err}</p>`}
    ${days?.length > 1 && html`<${Chips} line label="גיבוי מיום" value=${day} onChange=${get} options=${days.map(x => [x.day, `${+x.day.slice(8)}/${+x.day.slice(5, 7)}`])} />`}<//>`;
}
export function BackupSheet({ onClose }) {
  const { state, update, toast, saveFile, copyText, info } = useApp(), [text, setText] = useState(''), [err, setErr] = useState(null), [found, setFound] = useState(null), [wipe, setWipe] = useState(false), local = info.where !== 'claude', [from, setFrom] = useState(null);
  const read = t => { setText(t); setFrom(null); if (!t.trim()) { setErr(null); return setFound(null); } try { setFound(readBackup(t)); setErr(null); } catch (e) { setErr(e.message); setFound(null); } };
  const load = () => { const keep = JSON.parse(JSON.stringify(state)); update(s => { Object.assign(s, found); }); if (from) setCloud({ on: true, code: from, mark: null, late: false }); onClose(); toast('הנתונים שוחזרו.', 'ביטול', () => update(s => Object.assign(s, keep))); };
  return html`<${Sheet} title="גיבוי ושחזור" onClose=${onClose}>
    <p class="hint">${info.where === 'claude' ? 'הנתונים נשמרים בחשבון שלך ומופיעים בכל מכשיר שמחובר אליו.' : 'הנתונים נשמרים בטלפון הזה. גיבוי אוטומטי שומר עליהם גם אם הטלפון נאבד או שהאפליקציה נמחקה.'}</p>
    ${local && state.jobs[0]?.id !== 'none' && html`<${AutoBackup} />`}
    <div class="stack" hidden=${state.jobs[0]?.id === 'none'}><button class="btn full" onClick=${() => saveFile(`גיבוי-משמרות-${dayKey(new Date())}.json`, packBackup(state), 'application/json')}><${Icon} n="save" s=${20} />שמירת קובץ גיבוי</button><button class="btn full" onClick=${async () => { if (await copyText(packBackup(state))) toast('הגיבוי הועתק.'); }}><${Icon} n="copy" s=${20} />העתקת הגיבוי</button></div>
    ${local && html`<${CodeRestore} onFound=${(d, code) => { setErr(null); setText(''); setFound(d); setFrom(code); }} />`}
    <${Block} label="שחזור מקובץ"><label class="btn full"><${Icon} n="load" s=${20} />בחירת קובץ<input type="file" id="bk-file" accept=".json,application/json" class="vh" onChange=${async e => { const f = e.target.files[0]; e.target.value = ''; if (f) read(await f.text()); }} /></label><textarea class="inp" id="bk-text" rows="2" dir="ltr" placeholder="או הדבקה של גיבוי שהועתק" aria-label="הדבקת גיבוי" value=${text.length > 400 ? text.slice(0, 400) + '…' : text} onInput=${e => read(e.target.value)} /><//>
    ${err && html`<p class="hint" style="color:var(--bad)" role="alert">${err}</p>`}
    ${found && html`<div class="note" role="status"><${Icon} n="check" s=${22} /><p><b>${found.shifts.length} רישומים, ${found.jobs.map(j => j.name).join(', ')}.</b> השחזור מחליף את מה שיש כאן עכשיו.${from ? ' הגיבוי האוטומטי ימשיך עם אותו קוד.' : ''}</p></div><button class="btn main full" onClick=${load}>שחזור</button>`}
    ${wipe ? html`<div class="note"><${Icon} n="warn" s=${22} /><p>כל המשמרות וההגדרות יימחקו. כדאי לשמור גיבוי קודם.</p><button class="btn sm bad" onClick=${() => { const keep = JSON.parse(JSON.stringify(state)); update(s => Object.assign(s, emptyState())); onClose(); toast('הכול נמחק.', 'החזרה', () => update(s => Object.assign(s, keep))); }}>מחיקה</button></div>` : html`<button class="btn bad" onClick=${() => setWipe(true)}>מחיקת כל הנתונים</button>`}<//>`;
}

/* ---------- פתיחה ראשונה ---------- */
export function WelcomeSheet({ onClose }) {
  const { update, open, setJob } = useApp(), [d, setD] = useState({ name: '', rate: 35.4, days: [0, 1, 2, 3, 4], start: '08:00', end: '17:00' }), set = p => setD({ ...d, ...p });
  const save = () => { const id = uid(); update(s => { s.jobs.push(newJob({ id, name: d.name.trim(), rates: [{ from: '2000-01-01', rate: d.rate }], since: dayKey(new Date()), routine: { on: true, days: d.days, start: d.start, end: d.end } })); s.templates.push({ id: uid(), name: 'רגילה', start: d.start, end: d.end, pct: 100, rate: null, breakMin: null }); }); setJob(id); onClose(); };
  return html`<${Sheet} title="זמן יקר" onClose=${onClose} footer=${html`<button class="btn main full" disabled=${!d.name.trim() || !d.rate || d.start === d.end} onClick=${save}>מתחילים</button>`}>
    <div class="hello"><img src="icon.png" alt="" width="64" height="64" /><p class="hint">ארבעה פרטים, וזהו. הכול ניתן לשינוי אחר כך.</p></div>
    <${Field} label="איפה עובדים?"><input class="inp" id="w-name" maxlength="40" dir="auto" value=${d.name} onInput=${e => set({ name: e.target.value })} /><//>
    <${Field} label="שכר לשעה, ברוטו" hint="שכר המינימום לשעה הוא 35.40 ₪ מאפריל 2026."><${NumInput} id="w-rate" value=${d.rate} unit="₪" onChange=${v => set({ rate: v })} /><//>
    <${Block} label="ימים קבועים"><${Days} value=${d.days} onChange=${v => set({ days: v })} /><//>
    <div class="two"><${TimeInput} id="w-start" label="כניסה" value=${d.start} onChange=${v => set({ start: v })} /><${TimeInput} id="w-end" label="יציאה" value=${d.end} onChange=${v => set({ end: v })} /></div>
    <button class="link" onClick=${() => open('backup')}>יש לי גיבוי</button><//>`;
}
