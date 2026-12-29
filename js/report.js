// דוח נוכחות ב-PDF. העמודים מצוירים על קנבס (כך העברית יוצאת נכון בכל קורא) ונארזים ל-PDF כאן, בטלפון.
import { html, useState, useEffect, useRef, useApp, Icon, Sheet, Field, Toggle, hm, fmt } from './ui.js';
import { HOUR, MIN, monthName, dayKey, weekday, DAY_LETTER } from './calendar.js';
import { summarize, TYPES } from './pay.js';
import { overtimeOf } from './overtime.js';

const W = 1240, H = 1754, M = 90, ROW = 42; // A4 ב-150 נקודות לאינץ׳
const dmy = k => k.split('-').reverse().join('/');
// הנתונים של הדוח, בלי הערות אישיות ובלי שכר (אלא אם ביקשו)
export function reportData(state, results, mk, job, { pay = false, now = Date.now() } = {}) {
  const t = summarize(state, mk, { jobId: job.id, results }), o = overtimeOf(state, mk, job, now), extra = new Map((o?.list || []).map(d => [d.key, d.a + d.b])), used = new Set();
  const rows = [...t.rows].reverse().filter(s => !results.get(s.id).planned).map(s => {
    const r = results.get(s.id), work = s.type === 'work', ot = !work ? 0 : o ? (used.has(r.key) ? 0 : extra.get(r.key) || 0) : r.ot; if (work) used.add(r.key);
    return { key: r.key, date: dmy(r.key), day: DAY_LETTER[weekday(r.key)], in: work ? s.start.slice(11) : '', out: work ? s.end.slice(11) : '', cut: r.cut ? hm(r.cut) : '', net: work ? hm(r.net) : '', ot: ot ? hm(ot) : '', what: work ? '' : TYPES[s.type].name, check: !!s.check };
  });
  const ot = o ? o.ms : t.ot, absence = Object.entries(t.absence).map(([k, a]) => [TYPES[k].name, a.days === 1 ? 'יום אחד' : `${a.days} ימים`]);
  return { rows, unsure: rows.filter(r => r.check).length, sums: [['ימי עבודה', String(t.days)], ['שעות עבודה', hm(t.net)], ['מתוכן שעות נוספות', hm(ot)], ...absence, ...(pay ? [['ברוטו משוער', fmt(t.gross) + ' ₪']] : [])] };
}

export function drawReport(d, { month, place, person, made }) {
  const cols = [['תאריך', 'date', 1150], ['יום', 'day', 975], ['כניסה', 'in', 880], ['יציאה', 'out', 750], ['הפסקה', 'cut', 620], ['שעות', 'net', 490], ['נוספות', 'ot', 370], ['הערה', 'what', 240]], pages = [], first = Math.floor((H - 470 - 130) / ROW), next = Math.floor((H - 230 - 130) / ROW), chunks = [];
  let left = d.rows; const tail = d.sums.length + 2; do { const n = chunks.length ? next : first, take = left.length <= n && left.length + tail > n ? Math.max(1, n - tail) : n; chunks.push(left.slice(0, take)); left = left.slice(take); } while (left.length);
  chunks.forEach((rows, i) => {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), F = "'Google Sans',Arial,sans-serif"; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.direction = 'rtl'; g.textBaseline = 'middle';
    const text = (s, x, y, { size = 24, weight = 400, color = '#16161a', align = 'right', dir = 'rtl', max } = {}) => { g.font = `${weight} ${size}px ${F}`; g.fillStyle = color; g.textAlign = align; g.direction = dir; g.fillText(s, x, y, max); }, rule = (y, w = 1, color = '#d9d9de') => { g.fillStyle = color; g.fillRect(M, y, W - M * 2, w); };
    let y = 120;
    if (!i) { text('דוח נוכחות', W - M, y, { size: 50, weight: 700 }); text(month, M, y, { size: 32, weight: 600, align: 'left' }); y += 70; rule(y, 3, '#16161a'); y += 48; if (person) { text(`שם העובד: ${person}`, W - M, y, { size: 27, max: 1050 }); y += 44; } text(`מקום העבודה: ${place}`, W - M, y, { size: 27, max: 1050 }); y += 72; }
    else { text(`דוח נוכחות, ${month}`, W - M, y, { size: 28, weight: 600 }); y += 60; }
    g.fillStyle = '#f1f1f4'; g.fillRect(M, y - ROW / 2, W - M * 2, ROW + 4); for (const [n, , x] of cols) text(n, x, y + 1, { size: 22, weight: 600, align: 'right' }); y += ROW + 6;
    rows.forEach((r, k) => { for (const [, key, x] of cols) if (r[key]) { const num = /\d/.test(r[key]); text(r[key], x, y, { dir: num ? 'ltr' : 'rtl', weight: key === 'net' ? 600 : 400, max: key === 'what' ? 150 : undefined }); } y += ROW; if (k < rows.length - 1) rule(y - ROW / 2); });
    if (!d.rows.length) { text('לא נרשמו משמרות בחודש הזה', W - M, y); y += ROW; }
    if (i === chunks.length - 1) { y += 14; rule(y - ROW / 2, 3, '#16161a'); y += 12; for (const [n, v] of d.sums) { text(n, W - M, y, { size: 26 }); text(v, 700, y, { size: 26, weight: 700, dir: /[א-ת]/.test(v) ? 'rtl' : 'ltr' }); y += ROW; } }
    text(`לפי הרישום של העובד באפליקציית זמן יקר. הופק ב-${made}`, W - M, H - 70, { size: 19, color: '#77777f' }); if (chunks.length > 1) text(`${i + 1} / ${chunks.length}`, M, H - 70, { size: 19, color: '#77777f', align: 'left', dir: 'ltr' });
    pages.push(c);
  });
  return pages;
}
// PDF מינימלי: כל עמוד הוא תמונת JPEG אחת בגודל A4
export function packPdf(images) {
  const enc = new TextEncoder(), parts = [], at = []; let len = 0; const put = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; }, obj = (n, ...body) => { at[n] = len; put(`${n} 0 obj\n`); body.forEach(put); put('\nendobj\n'); };
  put('%PDF-1.4\n'); put(new Uint8Array([37, 226, 227, 207, 211, 10]));
  obj(1, '<</Type/Catalog/Pages 2 0 R/Lang(he)>>'); obj(2, `<</Type/Pages/Count ${images.length}/Kids[${images.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`);
  images.forEach(({ data, w, h }, i) => { const n = 3 + i * 3, s = `q 595.28 0 0 841.89 0 0 cm /I Do Q`; obj(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.28 841.89]/Resources<</XObject<</I ${n + 1} 0 R>>>>/Contents ${n + 2} 0 R>>`); obj(n + 1, `<</Type/XObject/Subtype/Image/Width ${w}/Height ${h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${data.length}>>\nstream\n`, data, '\nendstream'); obj(n + 2, `<</Length ${s.length}>>\nstream\n${s}\nendstream`); });
  const start = len, total = at.length; put(`xref\n0 ${total}\n0000000000 65535 f \n`); for (let n = 1; n < total; n++) put(`${String(at[n]).padStart(10, '0')} 00000 n \n`); put(`trailer\n<</Size ${total}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF\n`);
  const out = new Uint8Array(len); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}
const jpeg = c => new Promise((ok, no) => c.toBlob(b => b ? b.arrayBuffer().then(a => ok({ data: new Uint8Array(a), w: c.width, h: c.height })) : no(new Error('blob')), 'image/jpeg', .92));

export function ReportSheet({ onClose }) {
  const { state, results, mk, job, only, now, update, saveFile, toast } = useApp(), J = state.jobs.find(j => j.id === only) || job, [name, setName] = useState(state.settings.person || ''), [pay, setPay] = useState(false), [file, setFile] = useState(null), box = useRef();
  const d = reportData(state, results, mk, J, { pay, now });
  useEffect(() => { // הקובץ מוכן מראש, כי השיתוף באייפון חייב לצאת ישר מהלחיצה
    let live = true; setFile(null); const t = setTimeout(async () => {
      try { await Promise.all([400, 600, 700].flatMap(w => [document.fonts.load(`${w} 24px 'Google Sans'`, 'אב'), document.fonts.load(`${w} 24px 'Google Sans'`, '12')])); } catch { /* גופן ברירת מחדל */ }
      const pages = drawReport(d, { month: monthName(mk), place: J.name, person: name.trim(), made: dmy(dayKey(new Date())) }), pdf = packPdf(await Promise.all(pages.map(jpeg))); if (!live) return;
      setFile(pdf); box.current?.replaceChildren(...pages.map((c, i) => { c.className = 'page'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', `תצוגה מקדימה, עמוד ${i + 1}`); return c; }));
    }, 250); return () => { live = false; clearTimeout(t); };
  }, [mk, J, name, pay, state.shifts]);
  const send = async () => { if (name.trim() !== (state.settings.person || '')) update(s => { s.settings.person = name.trim(); }); if (await saveFile(`דוח נוכחות ${mk}.pdf`, file, 'application/pdf')) onClose(); };
  return html`<${Sheet} title=${'דוח נוכחות, ' + monthName(mk)} onClose=${onClose} footer=${html`<button class="btn main full" disabled=${!file} onClick=${send}><${Icon} n="share" s=${20} />${file ? 'שליחה או שמירה' : 'מכין את הדוח…'}</button>`}>
    ${d.unsure > 0 && html`<div class="note"><${Icon} n="warn" s=${22} /><p>${d.unsure === 1 ? 'במשמרת אחת השעות עוד לא אושרו' : `ב-${d.unsure} משמרות השעות עוד לא אושרו`}. כדאי לבדוק אותן במסך המשמרות לפני ששולחים.</p></div>`}
    <${Field} label="השם שלך בדוח"><input class="inp" id="rp-name" maxlength="50" dir="auto" autocomplete="name" value=${name} onInput=${e => setName(e.target.value)} /><//>
    <div class="group"><${Toggle} icon="coins" on=${pay} onChange=${setPay} label="להוסיף ברוטו משוער" sub="למעסיק בדרך כלל עדיף בלי" /></div>
    <div class="stack" ref=${box} /><//>`;
}
