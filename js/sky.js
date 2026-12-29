// השמיים לפי גובה השמש האמיתי עכשיו, וקו הגגות עם דודי השמש שמפריד בין השמיים לתוכן.
import { sunAltitude, sunTimes, dayKey } from './calendar.js';

const NIGHT = ['#070c1f', '#0e1839', '#1b2954', '#2d3c6b'], NOON = ['#0f559a', '#1f75b8', '#5dabdf', '#a5d4ee'];
const STOPS = [ // גובה השמש במעלות, צבעי הבוקר, צבעי הערב (מלמעלה למטה)
  [-16, NIGHT, NIGHT],
  [-9, ['#0e1b3f', '#24325f', '#565784', '#96728b'], ['#10163a', '#2d265a', '#6b3c6b', '#ab566a']],
  [-3, ['#1f3a73', '#465889', '#b98799', '#f4b79a'], ['#1d2a60', '#5a3f75', '#c65f63', '#f79a5c']],
  [3, ['#265a98', '#4a78a8', '#d8b5a2', '#ffd8a6'], ['#294f8a', '#69688f', '#dd8c69', '#ffbf70']],
  [12, ['#155a9f', '#2f77b2', '#86bde2', '#cde3ea'], ['#1b5a9b', '#3d76a8', '#a3bccf', '#f0d5ac']],
  [26, NOON, NOON],
];
// ערכת הזהב: אותה שמש אמיתית, אבל בשחור, ברונזה וזהב. הזוהר באופק חזק בזריחה ובשקיעה
const DEEP = ['#060608', '#0a0a0d', '#110f10', '#1c1711'], GLOW = ['#0a090b', '#15110f', '#3d2917', '#9a6a2c'], MID = ['#0b0b0d', '#151416', '#29241d', '#5b4a2f'];
const GOLD = [[-14, DEEP, DEEP], [-6, ['#08080a', '#0f0d0d', '#22190f', '#4d351b'], ['#08080a', '#0f0d0d', '#22190f', '#4d351b']], [1, GLOW, GLOW], [14, MID, MID]];
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
const clamp = x => Math.max(0, Math.min(1, x));

export function skyAt(date, gold) {
  const alt = sunAltitude(date), side = date < sunTimes(dayKey(date)).noon ? 1 : 2, list = gold ? GOLD : STOPS;
  let i = list.findIndex(s => alt < s[0]);
  const [lo, hi] = i === -1 ? [list.at(-1), list.at(-1)] : i === 0 ? [list[0], list[0]] : [list[i - 1], list[i]];
  const t = lo === hi ? 0 : (alt - lo[0]) / (hi[0] - lo[0]);
  const c = [0, 1, 2, 3].map(k => mix(lo[side][k], hi[side][k], t));
  return { alt, colors: c, day: alt > -0.8, stars: clamp((-6 - alt) / 8), lit: clamp((2 - alt) / 6), far: mix(c[2], c[0], .42) };
}
export function paintSky(date = new Date(), gold = false, el = document.documentElement) {
  const s = skyAt(date, gold);
  s.colors.forEach((c, i) => el.style.setProperty('--s' + (i + 1), c));
  for (const [k, v] of Object.entries({ '--far': s.far, '--stars': s.stars.toFixed(2), '--lit': s.lit.toFixed(2) })) el.style.setProperty(k, v);
  return s;
}

/* ---------- קו הגגות ---------- */
// y נמדד כלפי מעלה מקו הקרקע. התוצאה: path אחד לכל שכבה + חלונות.
const H = 100;
const rect = (x, y, w, h) => `M${x} ${H - y}h${w}v${-h}h${-w}z`;
const poly = pts => 'M' + pts.map(([x, y]) => `${x} ${H - y}`).join('L') + 'z';
const pill = (x, y, w, h) => { const r = h / 2; return `M${x + r} ${H - y}h${w - h}a${r} ${r} 0 0 0 0 ${-h}h${-(w - h)}a${r} ${r} 0 0 0 0 ${h}z`; };
// דוד שמש: קולט משופע, מיכל אופקי ורגליים. d=1 הקולט פונה ימינה, d=-1 שמאלה
const dud = (x, y, d = 1, k = 1) => { const X = v => x + d * v * k, Y = v => y + v * k; return poly([[X(0), Y(9)], [X(2), Y(10.6)], [X(17), Y(1.6)], [X(15.4), Y(0)]]) + rect(Math.min(X(1), X(2.4)), y, 1.4 * k, 10 * k) + rect(Math.min(X(-7), X(-5.6)), y, 1.4 * k, 9 * k) + pill(d > 0 ? X(-10) : X(4), Y(8.4), 14 * k, 6.4 * k); };
const antenna = (x, y, h) => rect(x, y, 1.1, h) + rect(x - 4.5, y + h - 2, 10, 1.1) + rect(x - 3.2, y + h - 5, 7.5, 1.1) + rect(x - 2, y + h - 8, 5, 1.1);
const cypress = (x, h, w = 9) => `M${x - w * .38} ${H}C${x - w * .72} ${H - h * .42} ${x - w * .3} ${H - h * .84} ${x} ${H - h}C${x + w * .3} ${H - h * .84} ${x + w * .72} ${H - h * .42} ${x + w * .38} ${H}z`;
const disc = (x, y, r) => `M${x - r} ${H - y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const ficus = (x, h, r) => [rect(x - 1.3, 0, 2.6, h), disc(x - r * .55, h, r * .58), disc(x + r * .55, h, r * .58), disc(x, h + r * .42, r * .7), disc(x, h - r * .1, r * .6)];
const tower = (x, h) => rect(x - 7, 0, 2, h) + rect(x + 5, 0, 2, h) + rect(x - 1, 0, 2, h) + rect(x - 7, h * .45, 14, 1.4) + poly([[x - 11, h], [x - 11, h + 13], [x, h + 19], [x + 11, h + 13], [x + 11, h]]);
const crane = (x, h, d = 1) => rect(x - 1.2, 0, 2.4, h) + rect(Math.min(x - d * 14, x + d * 46), h - 5, 60, 1.6) + poly([[x, h + 7], [x + d * 40, h - 4], [x + d * 40, h - 5], [x, h + 5]]) + rect(x - d * 13 - 3, h - 11, 6, 6) + rect(x + d * 34, h - 24, .9, 20);
const block = (x, w, h, parapet = 2.4) => rect(x, 0, w, h) + rect(x, h, 2.6, parapet) + rect(x + w - 2.6, h, 2.6, parapet);
const windows = (x, w, h, on) => { let d = '', n = 0; for (let y = h - 13; y > 4; y -= 13) for (let c = x + 7; c < x + w - 8; c += 11) if (on.includes(n++ % 7)) d += rect(c, y, 5, 6.4); return d; };

const NEAR = [[0, 58, 40], [66, 44, 58], [118, 66, 34], [196, 52, 50], [256, 40, 30], [304, 62, 46], [374, 46, 62], [428, 70, 38], [506, 48, 54], [562, 60, 32], [630, 50, 48], [688, 72, 36]];
// כל צורה היא path נפרד, כדי שצורות חופפות לא יחוררו זו את זו
const near = [NEAR.map(([x, w, h]) => block(x, w, h)).join(''),
  dud(22, 40), dud(46, 40, 1, .9), antenna(76, 58, 22), rect(90, 58, 14, 9), dud(142, 34, -1), dud(168, 34, -1), dud(214, 50), antenna(240, 50, 16), ...ficus(300, 22, 13), dud(322, 46), dud(350, 46, 1, .9),
  rect(382, 62, 15, 10), antenna(410, 62, 20), dud(450, 38, -1), dud(478, 38, -1), cypress(502, 62, 10), dud(524, 54), antenna(546, 54, 14), dud(590, 32, -1), ...ficus(625, 22, 12), dud(648, 48), antenna(672, 48, 18), dud(712, 36, -1), dud(742, 36, -1), cypress(62, 60, 10), cypress(114, 48, 8), cypress(191, 50, 9), cypress(251, 58, 9), cypress(369, 54, 9), cypress(424, 50, 8), cypress(683, 56, 9)];
const far = [[[14, 70, 62], [98, 40, 78], [150, 80, 56], [246, 46, 70], [330, 74, 60], [420, 44, 80], [480, 86, 58], [584, 50, 74], [650, 90, 60]].map(([x, w, h]) => block(x, w, h, 1.8)).join(''),
  tower(308, 72), crane(222, 97, 1), dud(30, 62, 1, .8), dud(170, 56, 1, .8), dud(196, 56, 1, .8), antenna(262, 70, 14), dud(352, 60, -1, .8), dud(382, 60, -1, .8), antenna(436, 80, 12), dud(510, 58, 1, .8), dud(540, 58, 1, .8), crane(690, 95, -1), dud(604, 74, 1, .8)];
const lights = NEAR.map(([x, w, h], i) => windows(x, w, h, [[1, 4], [0, 3, 5], [2], [1, 2, 6], [0], [3, 5], [1, 4, 6], [2, 5], [0, 4], [1], [3, 6], [0, 2]][i])).join('');
export const ROOFS = { width: 760, height: H, near, far, lights };
