// מנוע השכר: שעות רגילות ונוספות, שבת וחג, הפסקות, היעדרויות, נסיעות ונטו משוער.
// פונקציות טהורות: מקבלות את המצב ומחזירות מספרים. הבדיקות בתיקיית tests.
import { HOUR, MIN, parse, dayKey, addDays, addMonths, weekday, weekStart, eachDay, holiday, isRestDay, restSpans, pad } from './calendar.js';

/* ---------- ברירות מחדל ---------- */
export const TYPES = {
  work: { name: 'משמרת' }, vacation: { name: 'חופשה' }, sick: { name: 'מחלה' }, holiday: { name: 'חג' }, reserve: { name: 'מילואים' },
};
// law5: 5 ימים בשבוע, 8.6 שעות ביום. law6: 6 ימים, 8 שעות. בשניהם 42 שעות בשבוע, 7 בלילה ובערב מנוחה.
export const OT_PRESETS = {
  law5: { day: 8.6, short: 7.6, night: 7, week: 42 },
  law6: { day: 8, short: 7, night: 7, week: 42 },
};
export const newJob = (over = {}) => ({
  id: 'job', name: 'העבודה שלי', color: 'sky', rates: [{ from: '2000-01-01', rate: 35.4 }],
  ot: 'law5', otDay: 9, shortDay: null, rest: true,
  breakMode: 'none', breakMin: 30, breakOver: 6,          // none = לא יורדת מהשכר, auto = יורדת אוטומטית
  travelMode: 'none', travelDay: 22.6, travelMonth: 0,
  absHours: 8, sick: [0, 50, 50, 100], monthStart: 1,
  routine: { days: [0, 1, 2, 3, 4], start: '08:00', end: '17:00', on: false },
  ...over,
});
export const newTax = () => ({ points: 2.25, soldier: 0, soldierEnd: '', pension: false, pensionPct: 6 });

/* ---------- תקופת שכר ---------- */
// חודש שמתחיל ביום 16 ומעלה נקרא על שם החודש שבו הוא נגמר
export function period(job, mk) {
  const s = job?.monthStart || 1;
  if (s === 1) return [mk + '-01', addDays(addMonths(mk, 1) + '-01', -1)];
  const a = s > 15 ? addMonths(mk, -1) : mk;
  return [`${a}-${pad(s)}`, addDays(`${addMonths(a, 1)}-${pad(s)}`, -1)];
}
export function periodKey(job, key) {
  const s = job?.monthStart || 1, mk = key.slice(0, 7), d = +key.slice(8);
  if (s === 1) return mk;
  return s > 15 ? (d >= s ? addMonths(mk, 1) : mk) : (d >= s ? mk : addMonths(mk, -1));
}

/* ---------- עזר ---------- */
const entryAt = (job, key) => { const list = [...job.rates].sort((a, b) => a.from < b.from ? -1 : 1); return list.filter(r => r.from <= key).pop() || list[0]; };
export const rateAt = (job, key) => entryAt(job, key).rate;
// משכורת חודשית: salary הוא הסכום לחודש מלא, ו-rate הוא ערך השעה (חלקי 182)
export const HOURS_MONTH = 182, salaryAt = (job, key) => entryAt(job, key).salary || null;
// ימי העבודה בחודש מלא: ראשון עד חמישי בלי חגים. מי שעבד בכולם מקבל בדיוק את המשכורת
export const fullDays = (job, key) => eachDay(...period(job, periodKey(job, key))).filter(k => weekday(k) < 5 && !holiday(k)?.rest).length;
export const dailyAt = (job, key) => { const s = salaryAt(job, key); return s ? s / fullDays(job, key) : null; };
const routineMs = job => { const { on, start, end } = job.routine || {}, m = t => +t.slice(0, 2) * 60 + +t.slice(3); return on ? ((m(end) - m(start) + 1440) % 1440 || 1440) * MIN : job.absHours * HOUR; };
export const shiftRate = (s, job) => (s.rate ?? rateAt(job, s.date || s.start.slice(0, 10))) * (s.pct || 100) / 100;
const overlap = (a, b, c, d) => Math.max(0, Math.min(b, d) - Math.max(a, c));

// פרקי העבודה של משמרת אחרי הורדת הפסקה שאינה בתשלום. now משמש למשמרת פתוחה.
export function spans(s, job, now) {
  const a = +parse(s.start), b = Math.max(a, s.end ? +parse(s.end) : now), gross = b - a;
  const manual = (s.breaks || []).map(x => [+parse(x.s), x.e ? +parse(x.e) : now]).filter(x => x[1] > x[0]);
  let cuts = [];
  if (s.breakMin != null) cuts = [middle(a, b, Math.min(s.breakMin * MIN, gross))];
  else if (manual.length) cuts = manual;
  else if (job.breakMode === 'auto' && gross > job.breakOver * HOUR) {      // יורדת בהדרגה אחרי הסף, בלי קפיצה אחורה בסכום
    const c = a + job.breakOver * HOUR; cuts = [[c, Math.min(b, c + job.breakMin * MIN)]];
  }
  const out = []; let at = a;
  for (const [x, y] of cuts.sort((p, q) => p[0] - q[0])) { if (x > at) out.push([at, Math.min(x, b)]); at = Math.max(at, y); }
  if (at < b) out.push([at, b]);
  const net = out.reduce((t, [x, y]) => t + y - x, 0);
  return { list: out, gross, net, cut: gross - net, from: a, to: b };
}
const middle = (a, b, len) => { const m = a + Math.floor((b - a - len) / 2 / MIN) * MIN; return [m, m + len]; };

const nightMs = list => list.reduce((t, [a, b]) => {
  for (let k = addDays(dayKey(new Date(a)), -1); +parse(k) < b; k = addDays(k, 1)) t += overlap(a, b, +parse(k + 'T22:00'), +parse(addDays(k, 1) + 'T06:00'));
  return t;
}, 0);
function dayLimit(job, key, list) {
  if (job.ot === 'none') return Infinity;
  if (job.ot === 'custom') return job.otDay * HOUR;
  const p = OT_PRESETS[job.ot]; let h = p.day;
  if (job.shortDay != null && job.shortDay === weekday(key)) h = Math.min(h, p.short);
  if (weekday(key) === 5 || (holiday(key)?.eve && !isRestDay(key))) h = Math.min(h, 7);
  if (nightMs(list) >= 2 * HOUR) h = Math.min(h, p.night);
  return h * HOUR;
}
const weekLimit = job => job.ot === 'none' || job.ot === 'custom' ? Infinity : OT_PRESETS[job.ot].week * HOUR;

/* ---------- חישוב כל המשמרות ---------- */
// מחזיר Map: מזהה משמרת → {net, gross, cut, parts:{100:ms,125:ms...}, segs, rate, pay, extra, bonus, travel, planned}
// קודם שעות נוספות יומיות, אחר כך שבועיות. שעתיים ראשונות 125%, מהשלישית 150%. שבת וחג מוסיפים 50.
export function compute(shifts, jobs, now = Date.now()) {
  const out = new Map(), J = Object.fromEntries(jobs.map(j => [j.id, j]));
  for (const job of jobs) {
    const mine = shifts.filter(s => s.type === 'work' && s.job === job.id).sort((a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : 0);
    const days = new Map();
    for (const s of mine) { const k = s.start.slice(0, 10); days.has(k) ? days.get(k).push(s) : days.set(k, [s]); }
    let week = null, weekReg = 0; const wLimit = weekLimit(job);
    for (const [key, list] of days) {
      if (weekStart(key) !== week) { week = weekStart(key); weekReg = 0; }
      const work = list.map(s => spans(s, job, now)), limit = dayLimit(job, key, work.flatMap(w => w.list));
      let reg = 0, ot = 0, travelDone = false;
      list.forEach((s, i) => {
        const w = work[i], parts = {}, segs = [], before = ot; let rest = 0;
        const add = (pct, from, len) => {
          parts[pct] = (parts[pct] || 0) + len;
          const last = segs[segs.length - 1];
          if (last && last.pct === pct && last.to === from) last.to = from + len; else segs.push({ pct, from, to: from + len });
        };
        for (const [a, b] of w.list) for (const [x, y, plus] of cutRest(a, b, job.rest)) {
          let at = x; if (plus) rest += y - x;
          while (at < y) {
            const left = Math.min(limit - reg, wLimit - weekReg), first = 2 * HOUR - ot;
            const len = Math.min(y - at, left > 0 ? left : first > 0 ? first : Infinity);
            if (left > 0) { add(100 + plus, at, len); reg += len; weekReg += len; }
            else { add((first > 0 ? 125 : 150) + plus, at, len); ot += len; }
            at += len;
          }
        }
        const rate = shiftRate(s, job), per = Object.fromEntries(Object.keys(parts).map(p => [p, rate * p / 100])), pay = Object.entries(parts).reduce((t, [p, ms]) => t + ms / HOUR * per[p], 0);
        const planned = !!s.end && !s.live && +parse(s.end) > now;
        const travel = !travelDone && job.travelMode === 'day' && !s.noTravel && w.net > 0 ? job.travelDay : 0;
        if (travel) travelDone = true;
        out.set(s.id, { type: 'work', key, net: w.net, gross: w.gross, cut: w.cut, parts, per, segs, rate, pay, extra: pay - w.net / HOUR * rate, ot: ot - before, rest, bonus: s.bonus || 0, travel, planned, limit });
      });
      const daily = dailyAt(job, key); // במשכורת חודשית יום עבודה שווה סכום קבוע, והוא מתחלק על השעות הרגילות של היום
      if (daily) {
        const mine = list.filter(s => s.rate == null), regular = mine.reduce((t, s) => t + (out.get(s.id).parts[100] || 0), 0), over = mine.some(s => s.live) ? Math.max(regular, routineMs(job)) : regular;
        for (const s of mine) { const r = out.get(s.id), was = (r.parts[100] || 0) / HOUR * (r.per[100] || 0); if (!r.parts[100]) continue; r.per[100] = daily / (over / HOUR) * (s.pct || 100) / 100; r.pay += r.parts[100] / HOUR * r.per[100] - was; r.daily = daily; }
      }
    }
  }
  for (const s of shifts) if (s.type !== 'work' && J[s.job]) {
    const job = J[s.job], rate = shiftRate(s, job), hours = s.hours ?? job.absHours;
    const pct = s.type === 'sick' ? (s.sickPct ?? sickPct(job, s.sickDay || 1)) : 100;
    const daily = s.rate == null && dailyAt(job, s.date);
    const pay = s.mode === 'none' ? 0 : s.mode === 'sum' ? s.sum || 0 : (daily ? daily * hours / job.absHours : hours * rate) * pct / 100;
    out.set(s.id, { type: s.type, key: s.date, net: 0, hours: s.mode === 'hours' ? hours : 0, rate, pct, pay, extra: 0, bonus: 0, travel: 0, parts: {}, segs: [], planned: +parse(s.date) > now });
  }
  return out;
}
function cutRest(a, b, on) {
  if (!on) return [[a, b, 0]];
  const out = []; let at = a;
  for (const [x, y] of restSpans(a, b)) {
    if (x > at) out.push([at, Math.min(x, b), 0]);
    const from = Math.max(at, x), to = Math.min(y, b);
    if (to > from) out.push([from, to, 50]);
    at = Math.max(at, to);
  }
  if (at < b) out.push([at, b, 0]);
  return out;
}
export const sickPct = (job, day) => job.sick[Math.min(day, job.sick.length) - 1];
// ימי היעדרות בטווח: בלי שישי ושבת, ובלי חגים (מלבד סוג חג)
export const absenceDays = (from, to, type) => eachDay(from, to).filter(k => weekday(k) < 5 && (type === 'holiday' || !holiday(k)?.rest));

/* ---------- סיכום חודש ---------- */
export function summarize(state, mk, { jobId = null, results, planned = false } = {}) {
  const jobs = state.jobs.filter(j => !jobId || j.id === jobId);
  const t = { mk, count: 0, days: 0, net: 0, ot: 0, rest: 0, cut: 0, base: 0, extra: 0, travel: 0, bonus: 0, absence: {}, by: {}, gross: 0, pensionable: 0, rows: [], jobs: {} };
  for (const job of jobs) {
    const [from, to] = period(job, mk), days = new Set(); let sum = 0;
    for (const s of state.shifts) {
      const r = results.get(s.id); if (!r || s.job !== job.id || r.key < from || r.key > to) continue;
      t.rows.push(s);
      if (r.planned && !planned) continue;
      if (r.type === 'work') {
        t.count++; days.add(r.key); t.net += r.net; t.cut += r.cut; t.base += r.pay - r.extra; t.extra += r.extra; t.bonus += r.bonus; t.travel += r.travel;
        for (const [p, ms] of Object.entries(r.parts)) { const b = t.by[p] ||= { ms: 0, pay: 0, rates: new Set() }; b.ms += ms; b.pay += ms / HOUR * r.per[p]; b.rates.add(r.daily && p === '100' ? 0 : r.rate); if (r.daily && p === '100') (b.days ||= new Set()).add(r.key); }
        t.ot += r.ot; t.rest += r.rest; t.pensionable += (r.parts[100] || 0) / HOUR * (r.per[100] || 0); // לפנסיה: שעות רגילות והיעדרויות, בלי נוספות ונסיעות
        sum += r.pay + r.bonus + r.travel;
      } else {
        const a = t.absence[r.type] ||= { days: 0, hours: 0, pay: 0 }; a.days++; a.hours += r.hours; a.pay += r.pay; t.pensionable += r.pay; sum += r.pay;
      }
    }
    if (job.travelMode === 'month' && days.size) { t.travel += job.travelMonth; sum += job.travelMonth; }
    t.days += days.size; t.jobs[job.id] = sum; t.gross += sum;
  }
  t.rows.sort((a, b) => (a.start || a.date + 'T99') < (b.start || b.date + 'T99') ? 1 : -1);
  return t;
}

/* ---------- תחזית: מה שכבר נרשם + ימי השגרה שנשארו ---------- */
export function missingDays(state, from, to) {
  const out = [];
  for (const job of state.jobs) if (job.routine?.on) {
    const has = new Set(state.shifts.filter(s => s.job === job.id).map(s => s.date || s.start.slice(0, 10)));
    for (const k of eachDay(from, to)) if (job.routine.days.includes(weekday(k)) && k >= (job.since || '0') && !has.has(k) && !holiday(k)?.rest && !(state.skips || []).includes(job.id + ':' + k)) out.push({ job, key: k });
  }
  return out;
}
export const routineShift = (job, key, id = 'v:' + job.id + key) => {
  const { start, end } = job.routine;
  return { id, type: 'work', job: job.id, start: `${key}T${start}`, end: `${end > start ? key : addDays(key, 1)}T${end}` };
};
export function forecast(state, mk, now = Date.now()) {
  const today = dayKey(new Date(now)), virtual = [];
  for (const job of state.jobs) {
    const [from, to] = period(job, mk);
    virtual.push(...missingDays({ ...state, jobs: [job] }, from > today ? from : today, to).map(d => routineShift(d.job, d.key)));
  }
  const all = { ...state, shifts: [...state.shifts, ...virtual] };
  return { ...summarize(all, mk, { results: compute(all.shifts, all.jobs, now), planned: true }), added: virtual.length };
}

/* ---------- נטו משוער ---------- */
// מדרגות ונקודת זיכוי של 2026, קפואות בחוק גם ל-2027. תקרות ביטוח לאומי: 2026 (של 2027 מתפרסמות בינואר).
export const TAX = {
  brackets: [[7010, .10], [10060, .14], [19000, .20], [25100, .31], [46690, .35], [60130, .47], [Infinity, .50]],
  point: 242, niStep: 7703, niMax: 51910, ni: [.0104, .07], health: [.0323, .0517], pensionCreditCap: 9700,
};
// 36 חודשים מהחודש שאחרי סיום שירות החובה
export const soldierActive = (tax, mk) => !!tax.soldier && !!tax.soldierEnd && mk > tax.soldierEnd && mk <= addMonths(tax.soldierEnd, 36);
export const taxPoints = (tax, mk) => tax.points + (soldierActive(tax, mk) ? tax.soldier : 0);
export function net(gross, pensionable, tax, mk) {
  let left = gross, floor = 0, income = 0;
  for (const [top, pct] of TAX.brackets) { const part = Math.max(0, Math.min(gross, top) - floor); income += part * pct; floor = top; if (gross <= top) break; }
  const low = Math.min(gross, TAX.niStep), high = Math.max(0, Math.min(gross, TAX.niMax) - TAX.niStep);
  const pension = tax.pension ? pensionable * tax.pensionPct / 100 : 0;
  const credit = .35 * Math.min(pension, .07 * Math.min(pensionable, TAX.pensionCreditCap));
  income = Math.max(0, income - taxPoints(tax, mk) * TAX.point - credit);
  const ni = low * TAX.ni[0] + high * TAX.ni[1], health = low * TAX.health[0] + high * TAX.health[1];
  return { income, ni, health, pension, total: income + ni + health + pension, net: gross - income - ni - health - pension };
}
