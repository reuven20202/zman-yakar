// תלוש שהועלה (PDF או צילומים) → קנבסים ברזולוציה טובה, ומהם תמונות ש-Claude יכול לקרוא. הכול קורה במכשיר.
import { pdfWords } from './reader.js';
const W = 1800, LONG = 2800;
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; return [c, g]; };

async function fromImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, LONG / Math.max(img.naturalWidth, img.naturalHeight)), [c, g] = canvasOf(img.naturalWidth * k, img.naturalHeight * k);
    g.drawImage(img, 0, 0, c.width, c.height); return trim(c);
  } finally { URL.revokeObjectURL(url); }
}

// חיתוך השוליים הלבנים, כדי שהכתב ברצועות יהיה גדול ככל האפשר
function trim(c) {
  const k = 240 / c.width, [s, g] = canvasOf(240, c.height * k); g.drawImage(c, 0, 0, s.width, s.height);
  const d = g.getImageData(0, 0, s.width, s.height).data; let x0 = s.width, x1 = -1, y0 = s.height, y1 = -1;
  for (let y = 0, i = 0; y < s.height; y++) for (let x = 0; x < s.width; x++, i += 4) if (d[i] + d[i + 1] + d[i + 2] < 720) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = y; }
  if (x1 < 0) return c;
  const l = Math.max(0, x0 - 4) / k, t = Math.max(0, y0 - 4) / k, [o, q] = canvasOf(Math.min(c.width, (x1 + 5) / k) - l, Math.min(c.height, (y1 + 5) / k) - t); q.drawImage(c, -l, -t); return o;
}

// שורות הטקסט של ה-PDF, מימין לשמאל. רצפים של 7 ספרות ומעלה (תעודת זהות, חשבון בנק) מוסתרים כבר כאן
function lines(items) {
  const rows = [];
  for (const i of items) { if (!i.str?.trim()) continue; const y = i.transform[5], r = rows.find(r => Math.abs(r.y - y) < 3); r ? r.list.push(i) : rows.push({ y, list: [i] }); }
  return rows.sort((a, b) => b.y - a.y).map(r => r.list.sort((a, b) => b.transform[4] - a.transform[4]).map(i => i.str.trim()).join(' | ')).join('\n').replace(/\d{7,}/g, '•••');
}
async function fromPdf(file, askPassword) {
  const vendor = new URL('./vendor/', import.meta.url).href, pdf = await import('./vendor/pdf.min.js'); pdf.GlobalWorkerOptions.workerSrc = vendor + 'pdf.worker.min.js';
  const task = pdf.getDocument({ data: new Uint8Array(await file.arrayBuffer()), useSystemFonts: true, isEvalSupported: false, useWasm: false, wasmUrl: vendor });
  task.onPassword = (give, why) => askPassword(why === 2).then(p => p == null ? task.destroy() : give(p));
  const doc = await task.promise, pages = [], text = [], words = [];
  for (let n = 1; n <= Math.min(3, doc.numPages); n++) {
    const p = await doc.getPage(n), base = p.getViewport({ scale: 1 }), viewport = p.getViewport({ scale: W / base.width }), [canvas, canvasContext] = canvasOf(viewport.width, viewport.height);
    await p.render({ canvas, canvasContext, viewport }).promise; pages.push(trim(canvas));
    words.push(null); try { const { items } = await p.getTextContent(); text.push(lines(items)); if (items.reduce((t, i) => t + (i.str || '').trim().length, 0) > 80) words[n - 1] = pdfWords(items, base.height); } catch { /* סריקה בלי טקסט */ }
  }
  const t = text.join('\n').trim(); await task.destroy(); return { pages, words, text: t.length > 80 ? t.slice(0, 14000) : '' };
}
export async function openSlip(files, askPassword) {
  const pages = [], text = [], words = [];
  for (const f of [...files].slice(0, 4)) {
    if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) { const r = await fromPdf(f, askPassword); pages.push(...r.pages); words.push(...r.words); r.text && text.push(r.text); } else { pages.push(await fromImage(f)); words.push(null); }
  }
  if (!pages.length) throw new Error('empty');
  return { files: [...files], words: words.slice(0, 4), pages: pages.slice(0, 4), text: text.join('\n') };
}

/* ---------- מה שנשלח: עמוד שלם ואז רצועות חופפות מוגדלות, לפי מספר התמונות המותר ---------- */
const jpeg = (p, y = 0, h = p.height, k = 1) => new Promise((ok, no) => { const [c, g] = canvasOf(p.width * k, h * k); g.drawImage(p, 0, y, p.width, h, 0, 0, c.width, c.height); c.toBlob(b => b ? ok(b) : no(new Error('blob')), 'image/jpeg', .9); });
export async function slipImages(pages, max = 5) {
  const out = [], each = Math.max(1, Math.floor(max / pages.length)), n = each > 2 ? Math.min(4, each - 1) : each;
  for (const p of pages.slice(0, max)) {
    if (each > 2 || n === 1) out.push(await jpeg(p, 0, p.height, Math.min(1, Math.sqrt(1.2e6 / (p.width * p.height)))));
    if (n > 1) for (let i = 0; i < n; i++) { const h = p.height / n, y = Math.max(0, i * h - h * .09); out.push(await jpeg(p, y, Math.min(p.height, (i + 1) * h + h * .09) - y)); }
  }
  return out;
}
export const blackout = (page, [x, y, w, h]) => { const g = page.getContext('2d'); g.fillStyle = '#000'; g.fillRect(x, y, w, h); };
