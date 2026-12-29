// מסך התלושים: העלאה, הסתרת פרטים, קריאה עם Claude, ממצאים, הודעה למעסיק ותיקון ידני.
import { html, useState, useEffect, useRef, useApp, Icon, Money, Sheet, Field, Block, NumInput, Row, nis, num } from './ui.js';
import { monthName, addMonths, dayKey, HOUR } from './calendar.js';
import { summarize, periodKey, rateAt } from './pay.js';
import { slipPrompt, cleanSlip, emptySlip, checkSlip, slipMessage } from './slipcheck.js';
import { openSlip, slipImages, blackout } from './pages.js';
import { overtimeOf } from './overtime.js';
import { parseSlip, photoWords, stopPhoto } from './reader.js';

const LOCAL = !self.claude; // אפליקציה עצמאית: התלוש נקרא על הטלפון, והמספרים מוצגים לאישור

const OOPS = {
  image_rejected: 'התמונה לא נפתחה. כדאי לנסות צילום אחר או קובץ PDF.', refused: 'Claude לא קרא את התלוש הזה. אפשר להקליד את המספרים.', session_expired: 'צריך להתחבר שוב לחשבון Claude.',
  invalid_json: 'הקריאה לא הצליחה. כדאי לצלם שוב, ישר ובאור טוב.', empty_completion: 'הקריאה לא הצליחה. כדאי לצלם שוב, ישר ובאור טוב.', other: 'הבדיקה נעצרה באמצע. אפשר לנסות שוב.',
};
const GONE = ['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed', 'images_unavailable'];
let sampler; // נבדק פעם אחת: האם אפשר לשלוח מכאן תמונות ל-Claude
const canRead = () => sampler ||= (async () => { try { const s = await self.claude?.use?.('sample'), l = s && await s.limits(); return l?.images ? { ask: s, max: l.images.maxCount || 5, tiers: l.modelTiers } : null; } catch { return null; } })();

/* ---------- תלוש שמור: רק מספרים, והממצאים מחושבים בכל פתיחה מחדש ---------- */
// כך תיקון של משמרת או הגדרה משנה את הבדיקה מיד. תלוש אחד לכל עבודה בכל חודש.
const keyOf = (mk, job) => `${mk}:${job.id}`;
export function slipOf({ state, results }, mk, job) {
  const s = state.slips[keyOf(mk, job)]?.f; if (!s) return null;
  const t = summarize(state, mk, { jobId: job.id, results });
  return { s, t, ...checkSlip(s, { t, mk, job, over: overtimeOf(state, mk, job), tax: state.tax, setup: state.setup, prev: state.slips[keyOf(addMonths(mk, -1), job)]?.f, shifts: state.shifts.filter(x => x.job === job.id) }) };
}
export const slipLine = c => !c ? 'מעלים צילום או PDF, ומקבלים מה כדאי לבדוק' : c.asks ? `${c.asks === 1 ? 'דבר אחד' : c.asks + ' דברים'} לבדוק עם המעסיק` : 'לא נמצא משהו חריג';
export const SlipRow = ({ job }) => { const app = useApp(), c = slipOf(app, app.mk, job); return html`<${Row} icon="scales" label=${app.state.jobs.length > 1 ? 'בדיקת תלוש, ' + job.name : 'בדיקת תלוש'} sub=${slipLine(c)} color=${c?.asks ? 'var(--bad)' : null} onClick=${() => app.open('slip', { id: job.id })} />`; };

// בתחילת חודש מגיע התלוש של החודש הקודם
const guess = (app, job) => { const { mk, state, results } = app, today = dayKey(new Date()), before = addMonths(mk, -1); return !state.slips[keyOf(mk, job)] && mk === periodKey(job, today) && +today.slice(8) <= 20 && summarize(state, before, { jobId: job.id, results }).count ? before : mk; };

export function SlipSheet({ id, onClose }) {
  const app = useApp(), { state, update, toast, copyText } = app, job = state.jobs.find(j => j.id === id) || state.jobs[0];
  const [mk, setMonth] = useState(() => guess(app, job)), saved = slipOf(app, mk, job), [stage, setStage] = useState(saved ? 'result' : 'start'), [doc, setDoc] = useState(null), [err, setErr] = useState(null), [ai, setAi] = useState(undefined), [pw, setPw] = useState(null), [got, setGot] = useState(0);
  const ctl = useRef(), quit = useRef(false), was = useRef(stage), still = pw || was.current !== stage; if (still) was.current = null; // רק הכניסה הראשונה לגיליון מונפשת
  const past = Object.keys(state.slips).filter(k => k.endsWith(':' + job.id)).map(k => k.slice(0, 7)).sort().reverse();
  useEffect(() => { LOCAL || canRead().then(setAi); return () => { ctl.current?.abort(); run.current++; }; }, []);

  const go = (s, e = null) => { setErr(e); setStage(s); };
  const keep = (f, to = mk) => { update(s => { if (stage === 'form' && saved && to !== mk) delete s.slips[keyOf(mk, job)]; s.slips[keyOf(to, job)] = { at: dayKey(new Date()), f }; }); setMonth(to); if (to !== app.mk) app.setMk(to); go('result'); };
  const askPassword = wrong => new Promise(done => setPw({ wrong, done: v => { quit.current = v == null; setPw(null); done(v); } }));
  const pick = async e => {
    const files = [...e.target.files]; e.target.value = ''; if (!files.length) return; quit.current = false; go('open');
    try { const d = { ...await openSlip(files, askPassword), marks: [] }; setDoc(d); if (LOCAL) return readHere(d); go('pages'); } catch { go('start', quit.current ? null : 'הקובץ לא נפתח. כדאי לנסות צילום מסך של התלוש.'); }
  };
  const run = useRef(0), [draft, setDraft] = useState(null);
  const readHere = async d => {
    const id = ++run.current; go('reading'); setGot(0);
    try {
      const words = []; for (const [i, p] of d.pages.entries()) { words.push(d.words[i] || await photoWords(p, v => id === run.current && setGot(Math.round((i + v) / d.pages.length * 100)))); if (id !== run.current) return; }
      const f = cleanSlip(parseSlip(words, mk)); if (!f) return go('start', 'לא הצלחתי לקרוא את המספרים. הכי טוב להעלות את קובץ ה-PDF. אם יש רק נייר, מצלמים ישר מלמעלה, באור טוב.');
      if (!f.earnings.length && !f.deductions.length) f.manual = true; setDraft({ ...f, local: true }); go('check');
    } catch (e) { if (id === run.current) { console.warn(e); go('start', navigator.onLine === false ? 'קריאת צילום בפעם הראשונה צריכה חיבור לאינטרנט. אפשר לנסות שוב אחרי שמתחברים.' : 'הקריאה נעצרה באמצע. אפשר לנסות שוב, או להקליד את המספרים.'); } }
  };
  const stop = () => { if (!LOCAL) return ctl.current?.abort(); run.current++; stopPhoto(); go('start'); };
  const canShare = LOCAL && doc && !!navigator.canShare?.({ files: doc.files });
  const share = async () => { try { await navigator.share({ files: doc.files, text: ask() }); } catch (e) { if (e?.name !== 'AbortError') toast('השיתוף לא נפתח. אפשר לצרף את התלוש ישר בשיחה עם Claude.'); } };
  const read = async () => {
    go('reading'); setGot(0); const c = ctl.current = new AbortController();
    try {
      const a = await canRead(); if (!a) throw { code: 'not_granted' };
      // מה שהושחר נצרב בתמונה, ואז גם הטקסט של ה-PDF לא נשלח
      doc.marks.forEach(m => blackout(doc.pages[m.page], m.box)); const text = doc.marks.length || doc.dark ? '' : doc.text; if (doc.marks.length) setDoc({ ...doc, marks: [], dark: true });
      const f = cleanSlip(await a.ask.json(slipPrompt(mk, text), { images: await slipImages(doc.pages, a.max), signal: c.signal, modelTier: a.tiers && !a.tiers.includes('complex') ? 'default' : 'complex', onText: ({ text }) => setGot((text.match(/"name"/g) || []).length) }));
      if (!f) return go('pages', 'זה לא נראה כמו תלוש שכר. כדאי לבדוק שנבחר הקובץ הנכון.');
      if (f.month && f.month !== mk) toast(`זה התלוש של ${monthName(f.month)}, והוא נשמר שם.`);
      keep(f, f.month || mk); setDoc(null);
    } catch (e) {
      if (e?.code === 'cancelled') return go('pages');
      if (GONE.includes(e?.code)) { setAi(null); return go('start', 'Claude לא זמין כאן כרגע. אפשר להקליד את המספרים, והבדיקה תעבוד אותו דבר.'); }
      go('pages', e?.code === 'rate_limited' ? (e.reason === 'usage_limit' ? 'נגמרה כרגע המכסה שלך ב-Claude. אפשר לנסות מאוחר יותר, או להקליד את המספרים.' : 'יש כרגע יותר מדי בקשות. אפשר לנסות שוב בעוד דקה.') : OOPS[e?.code] || OOPS.other);
    }
  };
  const remove = () => { const k = keyOf(mk, job), old = state.slips[k]; update(s => { delete s.slips[k]; }); onClose(); toast('הבדיקה נמחקה.', 'החזרה', () => update(s => { s.slips[k] = old; })); };
  const upload = (label, cls, icon) => html`<label class=${'btn ' + cls}>${icon && html`<${Icon} n="load" s=${20} />`}${label}<input type="file" id="slip-file" accept="application/pdf,image/*" multiple class="vh" onChange=${pick} /></label>`;
  const ask = () => { const t = summarize(state, mk, { jobId: job.id, results: app.results }); return `צירפתי תלוש שכר של ${monthName(mk)}. תקרא אותו, תשווה למה שרשום אצלי ותגיד מה חריג וכדאי לבדוק עם המעסיק.\nרשום אצלי: ${num(t.net / HOUR)} שעות ב-${t.days} ימים, מתוכן ${num(t.ot / HOUR)} נוספות. שכר לשעה ${num(rateAt(job, mk + '-28'))} ₪. ברוטו צפוי ${nis(t.gross)}.`; };
  const request = async () => { if (await copyText(ask())) toast('הבקשה הועתקה.'); };

  const view = pw ? html`<${Password} ...${pw} />`
    : stage === 'form' ? html`<${SlipForm} f=${saved?.s} mk=${mk} onClose=${onClose} onSave=${keep} />`
    : stage === 'check' && draft ? html`<${SlipForm} f=${draft} doc=${doc} mk=${draft.month || mk} onClose=${onClose} onSave=${keep} onShare=${canShare && share} />`
    : stage === 'result' && saved ? html`<${Result} c=${saved} mk=${mk} onClose=${onClose} onEdit=${() => go('form')} onNew=${() => go('start')} onDelete=${remove} onShare=${canShare && share} />`
    : html`<${Sheet} title=${stage === 'pages' ? 'התלוש' : state.jobs.length > 1 ? 'בדיקת תלוש, ' + job.name : 'בדיקת תלוש'} onClose=${onClose} footer=${stage === 'pages' ? html`${upload('קובץ אחר', '')}<button class="btn main" style="flex:1" onClick=${read}>בדיקת התלוש</button>` : stage === 'reading' ? html`<button class="btn full" onClick=${stop}>עצירה</button>` : null}>
      ${err && html`<div class="note" role="alert"><${Icon} n="warn" s=${22} /><p>${err}</p></div>`}
      ${stage === 'start' && html`
        <p class="hint">${LOCAL ? 'בוחרים את התלוש, והאפליקציה קוראת אותו על הטלפון ומשווה אותו לשעות שלך ולחוק. בסוף מקבלים מה כדאי לבדוק, והודעה מוכנה למעסיק.' : ai === null ? 'כאן אי אפשר לשלוח תמונות ל-Claude. מקלידים כמה מספרים מהתלוש, והאפליקציה משווה אותם לשעות שלך ולחוק. אפשר גם להעתיק בקשה מוכנה, ולצרף אליה את התלוש בשיחה עם Claude.' : 'Claude קורא את התלוש, והאפליקציה משווה אותו לשעות שרשומות אצלך ולחוק. בסוף מקבלים מה כדאי לבדוק, והודעה מוכנה למעסיק.'}</p>
        <${Month} v=${mk} onChange=${setMonth} />
        <div class="stack">${!LOCAL && ai === null ? html`<button class="btn main full" onClick=${request}><${Icon} n="copy" s=${20} />העתקת בקשה ל-Claude</button>` : upload('העלאת תלוש', 'main full', true)}
          <button class="btn full" onClick=${() => go('form')}><${Icon} n="edit" s=${20} />להקליד לבד</button>${canShare && html`<button class="btn full" onClick=${share}><${Icon} n="share" s=${20} />שליחה לבדיקה של Claude</button>`}</div>
        ${LOCAL && html`<div class="note"><${Icon} n="info" s=${22} /><p>התלוש לא נשלח לשום מקום. קובץ PDF נקרא הכי מדויק, וגם צילום ישר ומואר עובד. נשמרים רק המספרים, לא הקובץ.</p></div>`}
        ${!LOCAL && ai !== null && html`<div class="note"><${Icon} n="info" s=${22} /><p>התלוש נשלח ל-Claude בחשבון שלך, ומשתמש במכסה שלו. באפליקציה נשמרים רק המספרים והממצאים, לא הקובץ.</p></div>`}
        ${past.length > 0 && html`<div><p class="lab over">תלושים שנבדקו</p><div class="group">${past.map(k => html`<${Row} icon=${slipOf(app, k, job).asks ? 'warn' : 'check'} label=${monthName(k)} sub=${slipLine(slipOf(app, k, job))} onClick=${() => { setMonth(k); go('result'); }} />`)}</div></div>`}`}
      ${stage === 'open' && html`<p class="hint" role="status">פותח את הקובץ…</p><div class="skel" style="height:240px" />`}
      ${stage === 'pages' && html`<${Pages} doc=${doc} />`}
      ${stage === 'reading' && html`<div class="empty" role="status"><span class="spin" aria-hidden="true" /><h2>${LOCAL ? 'קורא את התלוש' : 'Claude קורא את התלוש'}</h2><p class="hint">${LOCAL ? (got ? `${got}%` : 'בצילום ראשון יורדים כ-8MB, פעם אחת. אחר כך זה עובד גם בלי אינטרנט.') : got ? `${got === 1 ? 'נקראה שורה אחת' : `נקראו ${got} שורות`} של תשלומים וניכויים.` : 'בדרך כלל זה לוקח עד שתי דקות. בפעם הראשונה Claude מבקש אישור.'}</p></div>`}<//>`;
  return html`<div class=${still ? 'still' : ''}>${view}</div>`;
}
const Month = ({ v, onChange }) => html`<${Block} label="החודש של התלוש"><div class="stepper"><button type="button" class="round" aria-label="החודש הקודם" onClick=${() => onChange(addMonths(v, -1))}><${Icon} n="right" s=${20} /></button><b aria-live="polite">${monthName(v)}</b><button type="button" class="round" aria-label="החודש הבא" onClick=${() => onChange(addMonths(v, 1))}><${Icon} n="left" s=${20} /></button></div><//>`;
function Password({ wrong, done }) {
  const [v, setV] = useState('');
  return html`<${Sheet} title="הקובץ מוגן בסיסמה" onClose=${() => done(null)} footer=${html`<button class="btn main full" disabled=${!v} onClick=${() => done(v)}>פתיחה</button>`}><${Field} label="סיסמה" hint="ברוב התלושים זו תעודת הזהות. הסיסמה פותחת את הקובץ במכשיר שלך, ולא נשמרת ולא נשלחת." err=${wrong ? 'הסיסמה לא נכונה.' : null}><input class="inp" id="slip-pass" type="password" dir="ltr" autocomplete="off" value=${v} onInput=${e => setV(e.target.value)} onKeyDown=${e => e.key === 'Enter' && v && done(v)} /><//><//>`;
}

/* ---------- העמודים, עם אפשרות להשחיר פרטים ---------- */
function Pages({ doc }) {
  const [hide, setHide] = useState(false), [n, bump] = useState(0);
  return html`<div class="group"><button type="button" class="row" role="switch" aria-checked=${hide} onClick=${() => setHide(!hide)}><${Icon} n="eyeoff" /><span class="txt"><b>הסתרת פרטים</b><span>${hide ? 'מעבירים אצבע על מה שרוצים להשחיר' : 'למשל תעודת זהות וחשבון בנק'}</span></span><i class="sw" /></button>
      ${doc.marks.length > 0 && html`<button type="button" class="row" onClick=${() => { doc.marks.pop(); bump(n + 1); }}><${Icon} n="undo" /><span class="txt"><b>ביטול ההשחרה האחרונה</b></span></button>`}</div>
    ${doc.pages.map((p, i) => html`<${Page} page=${p} i=${i} hide=${hide} marks=${doc.marks} n=${n} onMark=${box => { doc.marks.push({ page: i, box }); bump(n + 1); }} />`)}`;
}
function Page({ page, i, hide, marks, n, onMark }) {
  const ref = useRef(), from = useRef(null), k = 900 / page.width;
  const show = extra => { const c = ref.current, g = c.getContext('2d'); g.drawImage(page, 0, 0, c.width, c.height); g.fillStyle = '#000'; for (const b of [...marks.filter(m => m.page === i).map(m => m.box), ...(extra ? [extra] : [])]) g.fillRect(...b.map(v => v * k)); };
  useEffect(() => show(), [page, n]);
  const box = e => { const r = ref.current.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * page.width, y = (e.clientY - r.top) / r.height * page.height; if (!from.current) return [x, y]; const [a, b] = from.current; return [Math.min(a, x), Math.min(b, y), Math.abs(x - a), Math.abs(y - b)]; };
  return html`<canvas ref=${ref} class="page" width=${900} height=${Math.round(page.height * k)} style=${{ touchAction: hide ? 'none' : 'auto', cursor: hide ? 'crosshair' : 'default' }} role="img" aria-label=${`עמוד ${i + 1} של התלוש`}
    onPointerDown=${e => { if (!hide) return; ref.current.setPointerCapture(e.pointerId); from.current = box(e); }} onPointerMove=${e => from.current && show(box(e))}
    onPointerUp=${e => { if (!from.current) return; const b = box(e); from.current = null; b[2] > 12 && b[3] > 8 ? onMark(b) : show(); }} onPointerCancel=${() => { from.current = null; show(); }} />`;
}

/* ---------- התוצאה ---------- */
function Fold({ icon, label, sub, children }) {
  const [on, set] = useState(false);
  return html`<button class="row" aria-expanded=${on} onClick=${() => set(!on)}><${Icon} n=${icon} /><span class="txt"><b>${label}</b>${sub && html`<span>${sub}</span>`}</span><${Icon} n="down" s=${16} /></button>${on && children}`;
}
function Result({ c, mk, onClose, onEdit, onNew, onDelete, onShare }) {
  const { state, copyText, toast } = useApp(), { s, t, list, ok } = c, ask = list.filter(x => x.level === 'ask'), notes = list.filter(x => x.level === 'note'), [off, setOff] = useState([]), pick = list.filter(x => x.ask && (x.level === 'ask') !== off.includes(x.id));
  const mask = x => state.settings.hide ? x.replace(/[\d,]+(\.\d+)?(?= ₪)/g, '•••') : x, flip = id => setOff(off.includes(id) ? off.filter(x => x !== id) : [...off, id]);
  const item = x => html`<li class="find"><div><b>${mask(x.title)}</b>${x.amount > 1 && html`<b class="amt"><${Money} v=${x.amount} /></b>`}</div><p>${mask(x.body)}</p>${x.ask && html`<button type="button" class="tick" role="checkbox" aria-checked=${pick.includes(x)} onClick=${() => flip(x.id)}><i><${Icon} n="check" s=${15} /></i>בהודעה למעסיק</button>`}</li>`;
  const line = (a, b, v) => html`<tr><th scope="row"><bdi>${a}</bdi>${b && html`<small>${b}</small>`}</th><td>${v}</td></tr>`, pay = s.toPay ?? s.net;
  return html`<${Sheet} title=${'התלוש של ' + monthName(mk)} onClose=${onClose} footer=${pick.length ? html`<button class="btn main full" onClick=${async () => { if (await copyText(slipMessage(pick, mk))) toast('ההודעה הועתקה. אפשר להדביק בוואטסאפ או במייל.'); }}><${Icon} n="copy" s=${20} />העתקת הודעה למעסיק</button>` : html`<button class="btn main full" onClick=${onClose}>סגירה</button>`}>
    <div><p class="big2">${ask.length ? (ask.length === 1 ? 'דבר אחד לבדוק' : `${ask.length} דברים לבדוק`) : 'לא נמצא משהו חריג'}</p><p class="hint">${s.gross != null && html`ברוטו <${Money} v=${s.gross} />`}${pay != null && html`, נטו <${Money} v=${pay} />`}${t.count ? '' : '. אין משמרות רשומות לחודש הזה, ולכן השעות לא הושוו'}</p></div>
    ${ask.length > 0 && html`<ul class="group">${ask.map(item)}</ul>`}
    ${notes.length > 0 && html`<div><p class="lab over">כדאי לשים לב</p><ul class="group">${notes.map(item)}</ul></div>`}
    <div class="group">
      ${ok.length > 0 && html`<${Fold} icon="check" label=${ok.length === 1 ? 'דבר אחד נבדק ותקין' : `${ok.length} דברים נבדקו ותקינים`}><ul class="oks">${ok.map(x => html`<li><${Icon} n="check" s=${18} />${x}</li>`)}</ul><//>`}
      <${Fold} icon="pay" label="מה נקרא מהתלוש" sub=${s.unclear.length ? 'חלק מהמספרים לא היו ברורים, כדאי להשוות' : null}><div class="slip" style="padding-top:0"><table><tbody>
        ${s.earnings.map(e => line(e.name, e.units ? html`<bdi dir="ltr">${num(e.units)}</bdi> יחידות` : null, html`<${Money} v=${e.amount} />`))}${s.gross != null && line('ברוטו', null, html`<${Money} v=${s.gross} />`)}
        ${s.deductions.map(d => line(d.name, null, html`<${Money} v=${-d.amount} />`))}${pay != null && line('נטו', null, html`<${Money} v=${pay} />`)}
        ${[['שעות עבודה', s.hours], ['שכר לשעה', s.hourlyRate], ['נקודות זיכוי', s.creditPoints], ['יתרת חופשה', s.vacation?.balance], ['יתרת מחלה', s.sick?.balance]].filter(r => r[1] != null).map(([a, v]) => line(a, null, html`<bdi dir="ltr">${num(v)}</bdi>`))}</tbody></table></div><//>
      <${Row} icon="edit" label="תיקון המספרים" onClick=${onEdit} /><${Row} icon="load" label="תלוש אחר" onClick=${onNew} />${onShare && html`<${Row} icon="share" label="בדיקה נוספת של Claude" sub="פותח שיתוף עם הקובץ. בוחרים Claude" onClick=${onShare} />`}</div>
    <p class="hint">הבדיקה היא עזר, ולא ייעוץ משפטי או חשבונאי. לפני שפונים למעסיק, כדאי לוודא שהמספרים נקראו נכון.</p>
    <button class="btn bad" onClick=${onDelete}><${Icon} n="trash" s=${20} />מחיקת הבדיקה</button><//>`;
}

/* ---------- הקלדה ותיקון ---------- */
// בתלוש שנקרא על הטלפון: האם השורות מסתדרות עם הסכומים. זו הבדיקה שמגלה מספר שנקרא לא נכון
export function balance(d) {
  const sum = l => l.reduce((t, x) => t + (x.amount || 0), 0), e = d.gross == null || !d.E.length ? null : d.gross - sum(d.E.filter(x => x.kind !== 'imputed')), n = d.gross == null || d.toPay == null ? null : d.gross - sum(d.D) - d.toPay;
  return { e, n, ok: e != null && n != null && Math.abs(e) <= 1 && Math.abs(n) <= 1.5 };
}
function SlipForm({ f, doc, mk, onClose, onSave, onShare }) {
  const sum = (l, k) => l.filter(x => k.includes(x.kind)).reduce((t, x) => t + x.amount, 0) || null, base = f || emptySlip(), full = !base.manual; // full: תלוש שנקרא, ואז מתקנים שורה שורה
  const [d, setD] = useState({ month: mk, gross: base.gross, toPay: base.toPay ?? base.net, hours: base.hours, hourlyRate: base.hourlyRate, creditPoints: base.creditPoints, ot: sum(base.earnings, ['overtime', 'rest']), travel: sum(base.earnings, ['travel']), tax: sum(base.deductions, ['tax']), ni: sum(base.deductions, ['ni', 'health']), E: base.earnings, D: base.deductions }), first = useRef(JSON.stringify(d)), set = p => setD({ ...d, ...p });
  const N = (id, label, unit) => html`<${Field} label=${label}><${NumInput} id=${'slip-' + id} value=${d[id]} unit=${unit} onChange=${v => set({ [id]: v })} /><//>`, lines = (k, title) => d[k].length > 0 && html`<div><h2 style="padding:0 4px 8px">${title}</h2><div class="stack">${d[k].map((x, i) => html`<${Field} label=${x.name}><${NumInput} id=${`slip-${k}${i}`} value=${x.amount} unit="₪" onChange=${v => set({ [k]: d[k].map((y, j) => j === i ? { ...y, amount: v || 0 } : y) })} /><//>`)}</div></div>`;
  const make = rows => rows.filter(r => r[2] > 0).map(([name, kind, amount]) => ({ name, kind, amount, units: null, rate: null, percent: null }));
  const bal = full && base.local && balance(d), off = v => v != null && Math.abs(v) > 1.5;
  const save = () => onSave({ ...base, gross: d.gross, toPay: d.toPay, net: full ? base.net : d.toPay, hours: d.hours, hourlyRate: d.hourlyRate, creditPoints: d.creditPoints, unclear: full && base.local && !balance(d).ok ? ['lines'] : [],
    earnings: full ? d.E.filter(x => x.amount) : make([['שכר', 'wage', d.gross - (d.ot || 0) - (d.travel || 0)], ['שעות נוספות', 'overtime', d.ot], ['נסיעות', 'travel', d.travel]]),
    deductions: full ? d.D.filter(x => x.amount) : make([['מס הכנסה', 'tax', d.tax], ['ביטוח לאומי ובריאות', 'ni', d.ni]]) }, d.month);
  return html`<${Sheet} title=${doc ? 'המספרים נכונים?' : f ? 'תיקון המספרים' : 'הקלדת תלוש'} onClose=${onClose} dirty=${JSON.stringify(d) !== first.current} footer=${html`<button class="btn main full" disabled=${!d.gross} onClick=${save}>בדיקה</button>`}>
    ${!f && html`<p class="hint">מעתיקים מהתלוש. מה שלא מופיע בו, משאירים ריק.</p>`}
    ${bal && html`<div class="note" role="status"><${Icon} n=${bal.ok ? 'check' : 'warn'} s=${22} /><p>${bal.ok ? 'החשבון של התלוש מסתדר: השורות מתאימות לברוטו ולנטו. כדאי עדיין להציץ בשעות ובשכר לשעה.' : `${off(bal.e) ? `סכום התשלומים לא מתאים לברוטו, הפרש של ${nis(Math.abs(bal.e))}. ` : ''}${off(bal.n) ? `הברוטו פחות הניכויים לא מתאים לנטו, הפרש של ${nis(Math.abs(bal.n))}. ` : ''}${off(bal.e) || off(bal.n) ? 'כנראה מספר אחד לא נקרא נכון, או ששורה חסרה.' : 'חלק מהמספרים לא נמצאו. כדאי להשלים לפי התלוש.'}`}</p></div>`}
    ${doc && !bal && html`<div class="note" role="status"><${Icon} n="warn" s=${22} /><p>נקרא רק חלק מהמספרים. כדאי להשלים לפי התלוש.</p></div>`}
    ${doc && html`<details class="peek"><summary class="btn full">הצגת התלוש</summary>${doc.pages.map((p, i) => html`<${Page} page=${p} i=${i} hide=${false} marks=${[]} n=${0} />`)}</details>`}
    <${Month} v=${d.month} onChange=${month => set({ month })} />
    <div class="two">${N('gross', 'סך הכול ברוטו', '₪')}${N('toPay', 'נטו לתשלום', '₪')}</div><div class="two">${N('hours', 'שעות עבודה')}${N('hourlyRate', 'שכר לשעה', '₪')}</div>
    ${full ? html`${lines('E', 'תשלומים')}${lines('D', 'ניכויים')}` : html`<div class="two">${N('ot', 'שעות נוספות', '₪')}${N('travel', 'נסיעות', '₪')}</div><div class="two">${N('tax', 'מס הכנסה', '₪')}${N('ni', 'ביטוח לאומי ובריאות', '₪')}</div>`}
    ${N('creditPoints', 'נקודות זיכוי')}${onShare && html`<button class="btn full" onClick=${onShare}><${Icon} n="share" s=${20} />שליחה לבדיקה של Claude</button>`}<//>`;
}
