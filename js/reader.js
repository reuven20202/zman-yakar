// קריאת תלוש על המכשיר עצמו, בלי שרת ובלי AI: מילים עם מיקום → שורות → שדות.
// PDF: הטקסט שבקובץ. צילום: זיהוי כתב (Tesseract) שרץ בדפדפן. המספרים מוצגים לאישור לפני הבדיקה.
const H = /[א-ת]/, NUM = /^[-+]?₪?(\d{1,3}(,\d{3})+|\d+)(\.\d+)?-?₪?$/, PCT = /^\d+(\.\d+)?%$|^%\d+(\.\d+)?$/, TIME = /^\d{1,3}:\d\d$/, DATE = /^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/, MONTH = /^(0?[1-9]|1[0-2])[/.-](20)?\d\d$/;
const clean = s => s.replace(/["'`´״׳”“’‘]/g, '').replace(/[|:_*()[\]]/g, ' ').replace(/\./g, ' ').replace(/\s+/g, ' ').trim();
const val = t => { const n = parseFloat(t.replace(/[^\d.]/g, '')); return t.includes('-') ? -n : n; };
const r2 = v => Math.round(v * 100) / 100, near = (a, b, d = .06) => Math.abs(a - b) <= d;
const KNOWN = /שכר|ברוטו|נטו|מס|לאומי|בריאות|שעות|עבודה|ניכוי|תשלום|חופשה|מחלה|זיכוי|סכום/, MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];

/* ---------- שורות וקטעים ---------- */
// words: {t, x, w, y, h}, y הוא מרכז המילה וגדל כלפי מטה. קטע = תווית ואחריה המספרים שמשמאלה
export function toRows(words) {
  let W = words.filter(w => w.t.trim());
  const flip = s => [...s].reverse().join(''), hits = f => W.filter(w => KNOWN.test(f(w.t))).length;
  if (hits(flip) > hits(s => s)) W = W.map(w => H.test(w.t) ? { ...w, t: flip(w.t) } : w); // יש קובצי PDF שבהם העברית שמורה הפוך
  const rows = [];
  for (const w of W.sort((a, b) => a.y - b.y)) { const r = rows.findLast(r => Math.abs(r.y - w.y) < Math.min(r.h, w.h) * .55); r ? r.list.push(w) : rows.push({ y: w.y, h: w.h, list: [w] }); }
  for (const r of rows) {
    r.list.sort((a, b) => b.x + b.w - a.x - a.w); r.segs = []; let cur = null, last = null;
    for (const w of r.list) {
      const t = w.t.trim(), tok = { t, x: w.x, w: w.w };
      if (NUM.test(t) || TIME.test(t) || DATE.test(t) || MONTH.test(t)) { cur ? cur.vals.push(tok) : r.segs.push(cur = { label: '', x: w.x, w: w.w, vals: [tok] }); }
      else if (PCT.test(t) && cur) { cur.pct = val(t); }
      else if (/[א-תa-z]/i.test(t)) {
        const gap = last ? last.x - w.x - w.w : 0;
        if (cur && cur.label && !cur.vals.length && gap < w.h * .85) { cur.label += ' ' + t; cur.w = cur.x + cur.w - w.x; cur.x = w.x; } else r.segs.push(cur = { label: t, x: w.x, w: w.w, vals: [] });
      } else continue;
      last = w;
    }
    r.segs.forEach(s => { s.label = clean(s.label); });
  }
  return rows;
}

/* ---------- שדות ---------- */
const FIELD = {
  gross: [[/^(סהכ|סך הכל|סך כל) ?ה?תשלומים/, /^(סהכ|סך הכל|סך)? ?(שכר )?ברוטו( לתשלום| כולל)?$/, /ברוטו/], /מס|לאומי|בל|בריאות|מצטבר|פנסי|שווי|קצבה|השתלמות/],
  taxableGross: [[/(ברוטו|שכר|הכנסה).*(למס|מס הכנסה|חייב)/], /לאומי|בל|מצטבר/],
  toPay: [[/נטו לתשלום/, /(סכום|סהכ|יתרה)? ?לתשלום$/, /(העברה|סכום).*בנק/], /ברוטו|תשלומים/],
  net: [[/^(סהכ )?(שכר )?נטו$/, /נטו/], /לתשלום|חודש/],
  hours: [[/^(סהכ |סך )?שעות (עבודה|בפועל|נוכחות|בתשלום)/, /(סהכ|סך) שעות|שע עבודה/], /תקן|נוספות|ליום|משרה/],
  hourlyRate: [[/(שכר|ערך|תעריף|מחיר) ?(ל|ה)?שעה|(תעריף|שכר) שעתי/], /מינימום/],
  days: [[/ימי (עבודה|נוכחות|עב)|ימים בפועל/], /תקן|חופשה|מחלה/],
  creditPoints: [[/(נקודות|נקודת|נק|נקז|נ) ?ה?זיכוי|^נ ?ז$/], /שווי|סכום/],
};
const EARN = [['imputed', /זקיפ|^שווי|גילום/], ['completion', /השלמ.*(מינימום|שכר)/], ['overtime', /נוספות|גמול|שנ ?\d|^שנ$/], ['rest', /שבת|שעות חג|עבודה בחג/], ['holiday', /דמי חג|^חגים?$/], ['travel', /נסיע/], ['havraa', /הברא/], ['reserve', /מילואים/], ['sick', /(דמי|ימי|תשלום|ניצול) מחלה/], ['vacation', /(דמי|ימי|תשלום|ניצול|תמורת) חופש/], ['wage', /היעדר|העדר|חיסור/], ['retro', /הפרש(?!ות)|רטרו/], ['bonus', /בונוס|מענק|פרמי|תמריץ|עמל/], ['wage', /יסוד|משכורת|שכר (שעות|רגיל|עבודה|חודשי|שעתי|בסיס)|שעות (רגילות|עבודה|100)|^שכר$|^עבודה$|בסיס/]];
const DED = [['tax', /^מס הכנסה|^מה$/], ['ni', /(ביטוח|בט|ביט|ב) ?לאומי|^ב ?ל$/], ['health', /(מס|ביטוח|בט) בריאות|^בריאות$/], ['pension', /פנסי|תגמולי|גמל/], ['study', /השתלמות/], ['union', /ועד|הסתדרות|ארגון|טיפול מקצועי/], ['loan', /הלווא|הלוואה/], ['advance', /מקדמ|מפרע/]];
const SKIP = /20\d\d|לחודש|סהכ|סך|נטו|ברוטו|יתר|תקן|מצטבר|זיכוי|חייב|מינימום|טלפון|תיק|חשבון|סניף|עמוד|כתובת|רחוב|מספר|אחוז|מעסיק|מעביד|פיצוי|תאריך|וותק|ותק|משרה/;

export function parseSlip(pages, mk) {
  const all = pages.map(toRows), rows = all.flat(), segs = rows.flatMap(r => r.segs.map(s => ({ ...s, r })));
  const nums = s => s.vals.filter(v => NUM.test(v.t)).map(v => val(v.t)), hour = v => TIME.test(v.t) ? r2(+v.t.split(':')[0] + +v.t.split(':')[1] / 60) : NUM.test(v.t) ? val(v.t) : null;
  // הערך של תווית: המספר שמשמאלה, ואם אין, המספר שמתחתיה בטבלה
  const under = (s, ok) => { const page = all.find(p => p.includes(s.r)); let best = null; for (const r of page) { const dy = r.y - s.r.y; if (dy <= s.r.h * .5 || dy > s.r.h * 4) continue; for (const v of r.segs.flatMap(g => g.vals)) { const dx = Math.abs(v.x + v.w / 2 - s.x - s.w / 2); if (ok(v) != null && dx < (s.w + v.w) / 2 + s.r.h * .8 && (!best || dy < best.dy - 2 || (Math.abs(dy - best.dy) <= 2 && dx < best.dx))) best = { dy, dx, v }; } } return best && ok(best.v); };
  const find = (name, ok = v => NUM.test(v.t) ? val(v.t) : null) => { const [want, not] = FIELD[name]; for (const re of want) for (const s of segs) { if (!re.test(s.label) || not.test(s.label)) continue; const side = s.vals.map(ok).find(v => v != null), v = side ?? under(s, ok); if (v != null && v >= 0) return v; } return null; };
  const out = { isPayslip: true, month: null, payType: null, earnings: [], deductions: [], absent: [], unclear: [], notes: [], seen: [] };
  for (const k of Object.keys(FIELD)) out[k] = k === 'hours' ? find(k, hour) : find(k);
  if (out.days > 31) out.days = null; if (out.hours > 400) out.hours = null; if (out.creditPoints > 20) out.creditPoints = null; if (out.hourlyRate > 1500) out.hourlyRate = null;

  // חודש ותחילת עבודה
  const ym = t => { const [m, y] = t.split(/[/.-]/); return `${y.length === 2 ? '20' + y : y}-${m.padStart(2, '0')}`; }, months = segs.flatMap(s => s.vals.filter(v => MONTH.test(v.t) && !NUM.test(v.t)).map(v => ym(v.t))), text = rows.map(r => r.segs.map(s => s.label + ' ' + s.vals.map(v => v.t).join(' ')).join(' ')).join('\n');
  MONTHS.forEach((n, i) => { for (const m of text.matchAll(new RegExp(n + ' (20\\d\\d)', 'g'))) months.push(`${m[1]}-${String(i + 1).padStart(2, '0')}`); });
  if (!months.length) { const i = MONTHS.findIndex(n => rows.slice(0, 8).some(r => r.segs.some(s => new RegExp(`(לחודש|חודש|שכר|תלוש).*${n}`).test(s.label)))); if (i >= 0) { const m = String(i + 1).padStart(2, '0'), y = +mk.slice(0, 4); months.push([y, y - 1, y + 1].map(v => `${v}-${m}`).sort((a, b) => Math.abs((+a.slice(0, 4) - y) * 12 + i + 1 - +mk.slice(5)) - Math.abs((+b.slice(0, 4) - y) * 12 + i + 1 - +mk.slice(5)))[0]); } }
  out.month = months.find(m => m === mk) || months.filter(m => Math.abs((+m.slice(0, 4) - +mk.slice(0, 4)) * 12 + +m.slice(5) - +mk.slice(5)) <= 24)[0] || null;
  const day = v => { if (!DATE.test(v.t)) return null; const [d, m, y] = v.t.split(/[/.-]/); return `${y.length === 2 ? '20' + y : y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`; };
  for (const s of segs) if (/תחיל|התחל/.test(s.label) && !out.startDate) out.startDate = s.vals.map(day).find(Boolean) || under(s, day);

  // תשלומים וניכויים. שורה: תווית, ומשמאלה כמות, תעריף וסכום
  const line = s => { const n = nums(s); let pct = s.pct ?? null; if (n.length > 2 && [125, 150, 175, 200].includes(n[0])) pct = n.shift(); for (let i = 0; i + 2 < n.length; i++) if (n[i + 2] && [1, (pct || 100) / 100].some(k => near(n[i] * n[i + 1] * k, Math.abs(n[i + 2]), Math.max(.06, Math.abs(n[i + 2]) * .001)))) return { units: n[i], rate: n[i + 1], amount: n[i + 2], percent: pct }; return { units: null, rate: null, amount: n.at(-1), percent: pct }; };
  const spare = [], seen = new Set(), used = new Set();
  for (const s of segs) {
    if (!nums(s).length || !H.test(s.label) || s.label.length < 2) continue;
    const L = s.label, title = /ינואר|פברואר|אוגוסט|ספטמבר|אוקטובר|נובמבר|דצמבר/.test(L), e = EARN.find(x => x[1].test(L)), d = DED.find(x => x[1].test(L)), x = { name: L, ...line(s) }, bal = L.match(/^(ימי )?(חופשה|מחלה)$/);
    if (bal) { const n = nums(s), k = bal[2] === 'חופשה' ? 'vacation' : 'sick'; out[k] ||= n.length === 4 ? { start: n[0], accrued: n[1], used: n[2], balance: near(n[3] / 100, n[0] + n[1] - n[2], .011) ? n[3] / 100 : n[3] } : { balance: n.at(-1) }; continue; }
    if (/היעדר|העדר|חיסור/.test(L)) x.amount = -Math.abs(x.amount); if (!x.amount || title || SKIP.test(L) || Object.values(FIELD).some(([w]) => w.slice(0, -1).some(re => re.test(L))) && x.units == null) continue;
    const kind = x.units != null && e ? e[0] : d ? d[0] : e?.[0], key = kind + ':' + L;
    if (!kind || seen.has(key) || (d && kind === d[0] && ['tax', 'ni', 'health'].includes(kind) && used.has(kind))) { spare.push({ ...x, kind: kind || 'other' }); continue; }
    seen.add(key); used.add(kind); (d && kind === d[0] ? out.deductions : out.earnings).push({ ...x, kind });
  }
  if (/פנסי|תגמולי|פיצויי|קרן|גמל/.test(text)) out.seen.push('pension');

  // שורות שלא זוהו בשם נכנסות רק אם הן סוגרות את החשבון בדיוק: סכום השורות לברוטו, והברוטו פחות הניכויים לנטו
  const fit = (gap, pool) => { if (near(gap, 0)) return []; const p = pool.slice(0, 14); let best = null; for (let m = 1; m < 1 << p.length; m++) { const l = p.filter((_, i) => m >> i & 1); if (l.length <= 4 && (!best || l.length < best.length) && near(l.reduce((t, x) => t + x.amount, 0), gap)) best = l; } return best; };
  const sum = l => l.reduce((t, x) => t + x.amount, 0), paid = () => sum(out.earnings.filter(e => e.kind !== 'imputed')); let rest = spare;
  if (out.gross != null) { const f = fit(out.gross - paid(), rest); if (f?.length) { out.earnings.push(...f.map(x => ({ ...x, kind: EARN.find(e => e[1].test(x.name))?.[0] || 'other' }))); rest = rest.filter(x => !f.includes(x)); } }
  const pay = out.toPay ?? out.net; let netOk = false;
  if (out.gross != null && pay != null) { const f = fit(out.gross - sum(out.deductions) - pay, rest.map(x => ({ ...x, amount: Math.abs(x.amount) }))); netOk = !!f; if (f?.length) out.deductions.push(...f.map(x => ({ ...x, kind: DED.find(e => e[1].test(x.name))?.[0] || 'other' }))); }
  if (out.hours == null) { const w = out.earnings.filter(e => ['wage', 'overtime', 'rest'].includes(e.kind) && e.units > 1 && e.rate > 20 && e.rate < 500 && e.amount > 0); if (w.length) out.hours = r2(sum(w.map(e => ({ amount: e.units })))); }
  if (out.hourlyRate == null) out.hourlyRate = out.earnings.find(e => e.kind === 'wage' && e.units > 1 && e.rate > 20 && e.rate < 500)?.rate ?? null;
  out.payType = /שעתי/.test(text) ? 'hourly' : /חודשי/.test(text) && !out.hourlyRate ? 'monthly' : out.hourlyRate ? 'hourly' : null;
  const balanced = out.gross != null && out.earnings.length > 0 && near(paid(), out.gross, 1) && netOk; if (!balanced) out.unclear.push('lines');
  return out.gross == null && pay == null && !out.earnings.length ? null : { ...out, balanced };
}

/* ---------- מילים מתוך PDF ומתוך צילום ---------- */
// פריט טקסט של PDF → מילים. בעברית המילה הראשונה נמצאת מימין
export function pdfWords(items, height) {
  return items.flatMap(i => {
    const h = i.height || Math.abs(i.transform[3]) || 9, s = i.str, parts = [...s.matchAll(/\S+/g)], rtl = H.test(s), per = i.width / Math.max(1, s.length);
    return parts.map(m => ({ t: m[0], x: i.transform[4] + (rtl ? i.width - (m.index + m[0].length) * per : m.index * per), w: m[0].length * per, y: height - i.transform[5] - h * .35, h }));
  });
}
// צילום → שחור על לבן: הסרת צל (חלוקה ברקע המקומי), יישור לפי השורות, ומחיקת קווי טבלה שמבלבלים את הזיהוי
export function tidy(src) {
  const k = Math.min(2, 2300 / src.width), mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return [c, c.getContext('2d', { willReadFrequently: true })]; };
  const flat = (c, g) => {
    const { width: w, height: h } = c, im = g.getImageData(0, 0, w, h), d = im.data, B = 24, bw = Math.ceil(w / B), bh = Math.ceil(h / B), bg = new Float32Array(bw * bh), v = new Uint8Array(w * h);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const l = v[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8, b = (y / B | 0) * bw + (x / B | 0); if (l > bg[b]) bg[b] = l; }
    const s2 = new Float32Array(bg.length); for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { let t = 0, n = 0; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const p = bg[(y + a) * bw + x + b]; if (y + a >= 0 && y + a < bh && x + b >= 0 && x + b < bw) { t += p; n++; } } s2[y * bw + x] = t / n; }
    const at = (x, y) => { const fx = Math.max(0, Math.min(bw - 1.001, x / B - .5)), fy = Math.max(0, Math.min(bh - 1.001, y / B - .5)), a = fx | 0, b = fy | 0, u = fx - a, q = fy - b, r = Math.min(bh - 1, b + 1) * bw, e = Math.min(bw - 1, a + 1); return (s2[b * bw + a] * (1 - u) + s2[b * bw + e] * u) * (1 - q) + (s2[r + a] * (1 - u) + s2[r + e] * u) * q; };
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const r = v[i] / Math.max(40, at(x, y)); v[i] = Math.max(0, Math.min(255, (r - .45) / .4 * 255)); }
    return v;
  };
  const [a, ga] = mk(src.width * k, src.height * k); ga.imageSmoothingQuality = 'high'; ga.drawImage(src, 0, 0, a.width, a.height); const v = flat(a, ga), w = a.width, h = a.height;
  // זווית: הסיבוב שבו פיזור הכתם לאורך השורות הוא החד ביותר
  const pts = []; for (let y = 0; y < h; y++) for (let x = y % 5; x < w; x += 5) if (v[y * w + x] < 90) pts.push([x - w / 2, y]);
  const score = deg => { const t = Math.tan(deg * Math.PI / 180), bins = new Float32Array((h >> 1) + w + 2), o = w >> 2; for (const [x, y] of pts) bins[((y - x * t) / 2 + o) | 0]++; let q = 0; for (let i = 1; i < bins.length; i++) q += (bins[i] - bins[i - 1]) ** 2; return q; };
  let best = 0, top = score(0) * 1.02; for (const [c, r, st] of [[0, 6, .5], [null, .5, .1]]) { const m = c ?? best; for (let x = m - r; x <= m + r + 1e-9; x += st) { const q = score(x); if (q > top) { top = q; best = x; } } }
  tidy.angle = best; const [b, gb] = mk(w, h), im = ga.createImageData(w, h); for (let i = 0; i < v.length; i++) { im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v[i]; im.data[i * 4 + 3] = 255; } ga.putImageData(im, 0, 0);
  gb.fillStyle = '#fff'; gb.fillRect(0, 0, w, h); gb.translate(w / 2, h / 2); gb.rotate(-best * Math.PI / 180); gb.translate(-w / 2, -h / 2); gb.imageSmoothingQuality = 'high'; gb.drawImage(a, 0, 0);
  // קווים: רצף כהה ארוך בהרבה מאות
  const o = gb.getImageData(0, 0, w, h), D = o.data, dark = new Uint8Array(w * h), kill = []; for (let i = 0; i < dark.length; i++) dark[i] = D[i * 4] < 185;
  const scan = (n, m, at, len) => { for (let q = 0; q < n; q++) for (let i = 0, s = -1, gap = 0; i <= m; i++) { if (i < m && dark[at(q, i)]) { if (s < 0) s = i; gap = 0; } else if (s >= 0 && (++gap > 2 || i === m)) { if (i - gap - s > len) for (let j = s; j <= i - gap && j < m; j++) kill.push(at(q, j)); s = -1; gap = 0; } } };
  scan(h, w, (q, i) => q * w + i, 90); scan(w, h, (q, i) => i * w + q, 70);
  for (const i of kill) for (const j of [i, i - 1, i + 1, i - w, i + w]) if (j >= 0 && j < dark.length) D[j * 4] = D[j * 4 + 1] = D[j * 4 + 2] = 255;
  gb.setTransform(1, 0, 0, 1, 0, 0); gb.putImageData(o, 0, 0); return b;
}
// שני מעברים: מודל עברי למילים, ומודל שני שמחפש רק ספרות, כי העברי מתבלבל במספרים
let ocr = null, step = () => {};
export async function photoWords(canvas, onStep) {
  const dir = new URL('../ocr/', import.meta.url).href;
  ocr ||= (async () => {
    const T = (await import('../ocr/tesseract.js')).default, make = (lang, k) => T.createWorker(lang, 1, { workerPath: dir + 'worker.js', corePath: dir + 'core.wasm.js', langPath: dir.slice(0, -1), workerBlobURL: false, cacheMethod: 'none', logger: m => m.status === 'recognizing text' && step((k + m.progress) / 2) });
    const words = await make('heb', 0), digits = await make('eng', 1);
    await words.setParameters({ tessedit_pageseg_mode: '11' }); await digits.setParameters({ tessedit_pageseg_mode: '11', tessedit_char_whitelist: '0123456789.,:/%-' }); return [words, digits];
  })();
  step = onStep || (() => {}); canvas = tidy(canvas); let list; try { list = await ocr; } catch (e) { ocr = null; throw e; }
  const out = [];
  for (const w of list) {
    const { data } = await w.recognize(canvas, {}, { blocks: true });
    out.push((data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines.flatMap(l => l.words))).map(({ text, confidence, bbox: b }) => ({ c: confidence, t: text.replace(/[‎‏]/g, '').trim(), x: b.x0, w: b.x1 - b.x0, y: (b.y0 + b.y1) / 2, h: b.y1 - b.y0 })));
  }
  const heb = out[0].filter(w => w.c > 25 && H.test(w.t) && w.t.length > 1), hit = (a, b) => Math.abs(a.y - b.y) < Math.max(a.h, b.h) * .5 && Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > Math.min(a.w, b.w) * .4;
  const tall = heb.map(w => w.h).sort((a, b) => a - b)[heb.length >> 1] || 20;
  const dates = out[0].filter(w => (MONTH.test(w.t) || DATE.test(w.t)) && !NUM.test(w.t) && !out[1].some(d => hit(d, w) && (MONTH.test(d.t) || DATE.test(d.t))));
  return [...heb, ...dates, ...out[1].map(w => ({ ...w, t: w.t.replace(/^[.,:/]+|[.,:/]+$/g, '') })).filter(w => /\d/.test(w.t) && w.c > 20 && w.h > tall * .45 && !heb.some(h => hit(h, w)))].map(w => ({ ...w, h: Math.max(w.h, tall * .8) }));
}
export const stopPhoto = async () => { const o = ocr; ocr = null; try { (await o)?.forEach(w => w.terminate()); } catch { /* כבר נעצר */ } };
