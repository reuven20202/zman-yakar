// זמן יקר: שולח תזכורות בזמן שהאפליקציה סגורה.
// תזכורות: נשמרות כתובת ההתראות של הטלפון ורשימת זמנים. בלי שכר, שעות, שמות או מקום עבודה.
// גיבוי: נשמר קובץ שהוצפן בטלפון. המפתח הוא קוד השחזור, והוא לא מגיע לכאן אף פעם.
const ORIGIN = 'https://reuven20202.github.io', APP = ORIGIN + '/zman-yakar/#now', MIN = 60000;
const TEXT = {
  in: ['התחלת לעבוד?', 'עדיין לא נרשמה כניסה היום. לחיצה פותחת את זמן יקר.'],
  in2: ['עדיין אין כניסה', 'אם כבר התחלת, אפשר לרשום את השעה שבה נכנסת.'],
  out: ['סיימת לעבוד?', 'המשמרת עדיין פתוחה. לחיצה פותחת את זמן יקר ליציאה.'],
  out2: ['המשמרת עדיין פתוחה', 'אם כבר יצאת, אפשר לרשום את השעה הנכונה.'],
  miss: ['עבדת היום?', 'לא נרשמה משמרת. אפשר להשלים אותה בלחיצה אחת.'],
  test: ['התזכורות פועלות', 'ככה תיראה תזכורת מזמן יקר.'],
};
const HOSTS = [/^web\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];
const enc = new TextEncoder(), b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const cat = (...a) => { const o = new Uint8Array(a.reduce((t, x) => t + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };

/* ---------- Web Push: חתימה (VAPID) והצפנה (RFC 8291) ---------- */
const jwts = new Map();
async function auth(aud, env) {
  const hit = jwts.get(aud); if (hit && hit.exp > Date.now()) return hit.v;
  const key = await crypto.subtle.importKey('jwk', JSON.parse(env.VAPID_JWK), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const body = b64(enc.encode('{"typ":"JWT","alg":"ES256"}')) + '.' + b64(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 43200, sub: ORIGIN + '/zman-yakar/' })));
  const v = 'vapid t=' + body + '.' + b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(body))) + ', k=' + env.VAPID_PUBLIC;
  jwts.set(aud, { v, exp: Date.now() + 36000000 }); return v;
}
const hkdf = async (salt, ikm, info, n) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8));
async function seal(text, p256dh, secret) {
  const EC = { name: 'ECDH', namedCurve: 'P-256' }, them = un64(p256dh), pair = await crypto.subtle.generateKey(EC, true, ['deriveBits']), me = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)), salt = crypto.getRandomValues(new Uint8Array(16));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', them, EC, false, []) }, pair.privateKey, 256));
  const ikm = await hkdf(un64(secret), shared, cat(enc.encode('WebPush: info\0'), them, me), 32);
  const key = await crypto.subtle.importKey('raw', await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']), iv = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, cat(enc.encode(text), new Uint8Array([2]))));
  return cat(salt, new Uint8Array([0, 0, 16, 0, 65]), me, data);
}
async function push(sub, kind, env) {
  const [title, body] = TEXT[kind], tag = kind.replace('2', '');
  const msg = JSON.stringify({ web_push: 8030, notification: { title, body, navigate: APP, tag, lang: 'he', dir: 'rtl' } });
  const r = await fetch(sub.endpoint, { method: 'POST', headers: { Authorization: await auth(new URL(sub.endpoint).origin, env), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '1800', Urgency: 'high' }, body: await seal(msg, sub.p256dh, sub.auth) });
  return r.status;
}

/* ---------- גיבוי מוצפן: עותק אחד ליום, עשרת הימים האחרונים ---------- */
const DAY_KEY = /^20\d\d-[01]\d-[0-3]\d$/;
async function backup(path, b, env) {
  if (!/^[0-9a-f]{32}$/.test(b.id)) return reply({ error: 'bad id' }, 400);
  if (path === '/drop') { await env.DB.prepare('DELETE FROM backups WHERE id = ?').bind(b.id).run(); return reply({ ok: true }); }
  if (path === '/load') {
    const { results } = await env.DB.prepare('SELECT day, saved FROM backups WHERE id = ? ORDER BY day DESC').bind(b.id).all(); if (!results.length) return reply({ days: [] });
    const day = results.some(r => r.day === b.day) ? b.day : results[0].day, r = await env.DB.prepare('SELECT data FROM backups WHERE id = ? AND day = ?').bind(b.id, day).first();
    return reply({ days: results, day, data: r.data });
  }
  if (typeof b.data !== 'string' || b.data.length < 40 || b.data.length > 400000 || !/^[\w-]+$/.test(b.data) || !DAY_KEY.test(b.day)) return reply({ error: 'bad data' }, 400);
  const known = await env.DB.prepare('SELECT 1 FROM backups WHERE id = ? LIMIT 1').bind(b.id).first();
  if (!known && (await env.DB.prepare('SELECT COUNT(DISTINCT id) AS n FROM backups').first()).n >= 300) return reply({ error: 'full' }, 503);
  await env.DB.prepare('INSERT INTO backups (id, day, data, saved) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(id, day) DO UPDATE SET data = ?3, saved = ?4').bind(b.id, b.day, b.data, Date.now()).run();
  await env.DB.prepare('DELETE FROM backups WHERE id = ?1 AND day NOT IN (SELECT day FROM backups WHERE id = ?1 ORDER BY day DESC LIMIT 10)').bind(b.id).run();
  return reply({ ok: true });
}

/* ---------- הבקשות מהאפליקציה ---------- */
const cors = { 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' };
const reply = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const okSub = s => { try { const u = new URL(s.endpoint); return u.protocol === 'https:' && !u.port && s.endpoint.length < 700 && HOSTS.some(h => h.test(u.hostname)) && un64(s.p256dh).length === 65 && un64(s.auth).length === 16; } catch { return false; } };
export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const path = new URL(req.url).pathname;
    if (req.method !== 'POST' || req.headers.get('Origin') !== ORIGIN) return reply({ error: 'not found' }, 404);
    const raw = await req.text(); if (raw.length > (path === '/save' ? 410000 : 20000)) return reply({ error: 'too big' }, 413);
    let b; try { b = JSON.parse(raw); } catch { return reply({ error: 'bad json' }, 400); }
    if (typeof b?.id !== 'string' || !/^[\w-]{22,64}$/.test(b.id)) return reply({ error: 'bad id' }, 400);
    if (['/save', '/load', '/drop'].includes(path)) return backup(path, b, env);
    if (path === '/off') { await env.DB.prepare('DELETE FROM devices WHERE id = ?').bind(b.id).run(); return reply({ ok: true }); }
    if (path !== '/plan' || !okSub(b.sub) || !Array.isArray(b.plan) || b.plan.length > 300) return reply({ error: 'bad plan' }, 400);
    const now = Date.now(), plan = b.plan.filter(x => Array.isArray(x) && Number.isFinite(x[0]) && x[0] > now - MIN && x[0] < now + 100 * 86400000 && x[1] !== 'test' && Object.hasOwn(TEXT, x[1])).map(x => [Math.round(x[0]), x[1]]).sort((p, q) => p[0] - q[0]);
    const known = await env.DB.prepare('SELECT 1 FROM devices WHERE id = ?').bind(b.id).first();
    if (!known && (await env.DB.prepare('SELECT COUNT(*) AS n FROM devices').first()).n >= 300) return reply({ error: 'full' }, 503);
    await env.DB.prepare('INSERT INTO devices (id, endpoint, p256dh, auth, plan, next, seen) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) ON CONFLICT(id) DO UPDATE SET endpoint = ?2, p256dh = ?3, auth = ?4, plan = ?5, next = ?6, seen = ?7').bind(b.id, b.sub.endpoint, b.sub.p256dh, b.sub.auth, JSON.stringify(plan), plan[0]?.[0] ?? null, now).run();
    if (b.test) { const s = await push(b.sub, 'test', env); return s < 300 ? reply({ ok: true, count: plan.length }) : reply({ error: 'push ' + s }, 502); }
    return reply({ ok: true, count: plan.length });
  },
  // פעם בדקה: מי שהגיע הזמן שלו מקבל תזכורת אחת. מה שהתעכב יותר מ-20 דקות כבר לא נשלח
  async scheduled(event, env) {
    const now = Date.now(), { results } = await env.DB.prepare('SELECT * FROM devices WHERE next <= ? ORDER BY next LIMIT 15').bind(now).all();
    for (const d of results) {
      const plan = JSON.parse(d.plan), due = plan.filter(x => x[0] <= now).pop(), rest = plan.filter(x => x[0] > now);
      // קודם מקדמים את התור, ורק אם זה הצליח שולחים. כך אותה תזכורת לא נשלחת פעמיים
      const r = await env.DB.prepare('UPDATE devices SET plan = ?, next = ? WHERE id = ? AND seen = ? AND next = ?').bind(JSON.stringify(rest), rest[0]?.[0] ?? null, d.id, d.seen, d.next).run();
      if (!r.meta.changes || !due || now - due[0] > 20 * MIN) continue;
      try { const s = await push(d, due[1], env); if (s === 404 || s === 410) await env.DB.prepare('DELETE FROM devices WHERE id = ?').bind(d.id).run(); else if (s >= 300) console.log('push', s); } catch (e) { console.log('push', e.message); }
    }
    if (new Date(now).getUTCHours() === 1 && new Date(now).getUTCMinutes() === 0) await env.DB.prepare('DELETE FROM devices WHERE seen < ?').bind(now - 100 * 86400000).run();
  },
};
