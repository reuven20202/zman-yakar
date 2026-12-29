// תאריכים, לוח עברי, חגים, זריחה ושקיעה. פונקציות טהורות, בלי DOM.
// מפתח יום: 'YYYY-MM-DD'. רגע: 'YYYY-MM-DDTHH:MM'. הכול בשעון המקומי של המכשיר.

export const DAY = 864e5, HOUR = 36e5, MIN = 6e4;
export const pad = n => String(n).padStart(2, '0');
export const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const stamp = d => `${dayKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const parse = s => {
  const [d, t = '00:00'] = s.split('T');
  const [y, m, dd] = d.split('-').map(Number), [h, mi] = t.split(':').map(Number);
  return new Date(y, m - 1, dd, h, mi);
};
export const addDays = (key, n) => { const d = parse(key); d.setDate(d.getDate() + n); return dayKey(d); };
export const weekday = key => parse(key).getDay(); // 0 = ראשון
export const weekStart = key => addDays(key, -weekday(key));
export const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / DAY);
export const eachDay = (from, to) => { const out = []; for (let k = from; k <= to; k = addDays(k, 1)) out.push(k); return out; };

export const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
export const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
export const DAY_LETTER = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];

export const monthOf = key => key.slice(0, 7);
export const addMonths = (mk, n) => { const [y, m] = mk.split('-').map(Number), d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
export const monthName = (mk, year = true) => { const [y, m] = mk.split('-').map(Number); return MONTHS[m - 1] + (year ? ' ' + y : ''); };

/* ---------- לוח עברי ---------- */
const serial = key => { const [y, m, d] = key.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / DAY); };
const unserial = n => { const d = new Date(n * DAY); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };

const leap = y => (7 * y + 1) % 19 < 7;
const elapsed = y => {
  const m = Math.floor((235 * y - 234) / 19), parts = 12084 + 13753 * m;
  const d = 29 * m + Math.floor(parts / 25920);
  return (3 * (d + 1)) % 7 < 3 ? d + 1 : d;
};
const EPOCH = -2092590; // היסט בין מניין הימים העברי לימי יוניקס (נבדק מול Intl בבדיקות)
const newYear = y => {
  const a = elapsed(y - 1), b = elapsed(y), c = elapsed(y + 1);
  return EPOCH + b + (c - b === 356 ? 2 : b - a === 382 ? 1 : 0);
};
const yearCache = new Map();
function hebrewYear(y) {
  if (yearCache.has(y)) return yearCache.get(y);
  const start = newYear(y), len = newYear(y + 1) - start, kind = len % 10; // 3 חסרה, 4 כסדרה, 5 שלמה
  const list = [['תשרי', 30], ['חשוון', kind === 5 ? 30 : 29], ['כסלו', kind === 3 ? 29 : 30], ['טבת', 29], ['שבט', 30],
    ...(leap(y) ? [['אדר א׳', 30], ['אדר ב׳', 29]] : [['אדר', 29]]),
    ['ניסן', 30], ['אייר', 29], ['סיוון', 30], ['תמוז', 29], ['אב', 30], ['אלול', 29]];
  let at = start; const months = {};
  for (const [name, n] of list) { months[name] = { name, start: at, len: n }; at += n; }
  const out = { y, start, len, months };
  yearCache.set(y, out);
  return out;
}
const UNITS = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'], TENS = ['', 'י', 'כ', 'ל'];
const gematria = n => { const s = n === 15 ? 'טו' : n === 16 ? 'טז' : TENS[Math.floor(n / 10)] + UNITS[n % 10]; return s.length > 1 ? s.slice(0, -1) + '״' + s.slice(-1) : s + '׳'; };

export function hebrewDate(key) {
  const n = serial(key), guess = +key.slice(0, 4) + 3760;
  const yr = [guess + 1, guess].map(hebrewYear).find(h => n >= h.start);
  const m = Object.values(yr.months).find(x => n >= x.start && n < x.start + x.len);
  const day = n - m.start + 1;
  return { year: yr.y, month: m.name, day, letter: gematria(day), text: `${gematria(day)} ב${m.name}` };
}

/* ---------- חגים (ישראל) ---------- */
const holidayCache = new Map();
function holidaysOfHebrewYear(y) {
  if (holidayCache.has(y)) return holidayCache.get(y);
  const { months: M } = hebrewYear(y), out = new Map();
  const put = (n, name, rest = false, extra = {}) => { const k = unserial(n); if (!out.has(k) || rest) out.set(k, { name, rest, ...extra }); };
  const at = (m, d) => M[m].start + d - 1;
  put(at('תשרי', 1), 'ראש השנה', true); put(at('תשרי', 2), 'ראש השנה ב׳', true);
  put(at('תשרי', 10), 'יום כיפור', true);
  put(at('תשרי', 15), 'סוכות', true); for (let d = 16; d <= 21; d++) put(at('תשרי', d), 'חול המועד סוכות');
  put(at('תשרי', 22), 'שמחת תורה', true);
  for (let i = 0; i < 8; i++) put(at('כסלו', 25) + i, 'חנוכה');
  put(at(leap(y) ? 'אדר ב׳' : 'אדר', 14), 'פורים');
  put(at('ניסן', 15), 'פסח', true); for (let d = 16; d <= 20; d++) put(at('ניסן', d), 'חול המועד פסח');
  put(at('ניסן', 21), 'שביעי של פסח', true);
  let ind = at('אייר', 5); const w = new Date(ind * DAY).getUTCDay();
  ind += w === 5 ? -1 : w === 6 ? -2 : w === 1 ? 1 : 0;       // נדחה או מוקדם כדי לא לגעת בשבת
  put(ind, 'יום העצמאות', true); put(ind - 1, 'יום הזיכרון');
  put(at('סיוון', 6), 'שבועות', true);
  for (const [k, h] of [...out]) if (h.rest) { const e = addDays(k, -1); if (!out.get(e)?.rest) out.set(e, { name: h.name === 'יום העצמאות' ? 'יום הזיכרון' : 'ערב ' + h.name, rest: false, eve: true }); }
  put(newYear(y + 1) - 1, 'ערב ראש השנה', false, { eve: true });
  holidayCache.set(y, out);
  return out;
}
export function holiday(key) {
  const y = +key.slice(0, 4) + 3760;
  return holidaysOfHebrewYear(y).get(key) || holidaysOfHebrewYear(y + 1).get(key) || null;
}

/* ---------- שמש ---------- */
export const CENTER = { lat: 31.9, lon: 34.8 }; // מרכז הארץ
const R = Math.PI / 180, OBL = 23.4397 * R, { sin, cos, asin, acos, atan2, round } = Math;
const J1970 = 2440588, J2000 = 2451545;
const days2000 = ms => ms / DAY - 0.5 + J1970 - J2000;
const meanAnomaly = d => R * (357.5291 + 0.98560028 * d);
const eclLon = M => M + R * (1.9148 * sin(M) + 0.02 * sin(2 * M) + 0.0003 * sin(3 * M)) + R * 102.9372 + Math.PI;
export function sunAltitude(date, { lat, lon } = CENTER) {
  const d = days2000(+date), L = eclLon(meanAnomaly(d));
  const dec = asin(sin(OBL) * sin(L)), ra = atan2(sin(L) * cos(OBL), cos(L));
  const H = R * (280.16 + 360.9856235 * d) + R * lon - ra;
  return asin(sin(R * lat) * sin(dec) + cos(R * lat) * cos(dec) * cos(H)) / R;
}
// הרגעים שבהם השמש בגובה h ביום נתון (ברירת מחדל: זריחה ושקיעה)
export function sunTimes(key, h = -0.833, { lat, lon } = CENTER) {
  const noonLocal = parse(key + 'T12:00'), lw = -R * lon, d = days2000(+noonLocal);
  const n = round(d - 0.0009 - lw / (2 * Math.PI));
  const approx = Ht => 0.0009 + (Ht + lw) / (2 * Math.PI) + n;
  const ds = approx(0), M = meanAnomaly(ds), L = eclLon(M), dec = asin(sin(OBL) * sin(L));
  const transit = x => J2000 + x + 0.0053 * sin(M) - 0.0069 * sin(2 * L);
  const w = acos((sin(h * R) - sin(R * lat) * sin(dec)) / (cos(R * lat) * cos(dec)));
  const toDate = j => new Date((j + 0.5 - J1970) * DAY), noon = transit(ds), set = transit(approx(w));
  return { rise: toDate(noon - (set - noon)), set: toDate(set), noon: toDate(noon) };
}

/* ---------- שבת וחג: טווחי מנוחה ---------- */
export const isRestDay = key => weekday(key) === 6 || !!holiday(key)?.rest;
const spanCache = new Map();
function restSpan(key) { // מכניסת שבת/חג ועד צאתם, לפי מרכז הארץ
  if (!spanCache.has(key)) spanCache.set(key, isRestDay(key) ? [+sunTimes(addDays(key, -1)).set - 20 * MIN, +sunTimes(key, -8.5).set] : null);
  return spanCache.get(key);
}
export function restSpans(fromMs, toMs) {
  const out = [];
  for (const key of eachDay(addDays(dayKey(new Date(fromMs)), -1), addDays(dayKey(new Date(toMs)), 1))) {
    const s = restSpan(key); if (!s) continue;
    const last = out[out.length - 1];
    if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]); else out.push([...s]);
  }
  return out.filter(([a, b]) => b > fromMs && a < toMs);
}
