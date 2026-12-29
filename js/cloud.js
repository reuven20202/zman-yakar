// גיבוי אוטומטי מוצפן. הקוד נוצר בטלפון, ממנו נגזרים מזהה ומפתח, ולשרת מגיעים רק המזהה וקובץ נעול.
// בלי הקוד אי אפשר לפתוח את הגיבוי, גם לא מי שמחזיק את השרת.
import { useEffect } from './vendor/preact.js';
import { packBackup, readBackup } from './store.js';
import { dayKey } from './calendar.js';

export const API = 'https://zman-yakar-reminders.reuven20202.workers.dev';
const KEY = 'yakar:cloud', ABC = '23456789ABCDEFGHJKMNPQRSTVWXYZ', enc = new TextEncoder();
export const cloud = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
export const setCloud = v => { try { localStorage.setItem(KEY, JSON.stringify({ ...cloud(), ...v })); return true; } catch { return false; } };

/* ---------- קוד, מפתח והצפנה ---------- */
export function newCode() { let s = ''; while (s.length < 20) for (const b of crypto.getRandomValues(new Uint8Array(32))) if (b < 240 && s.length < 20) s += ABC[b % 30]; return s.match(/.{4}/g).join('-'); }
export const cleanCode = t => { const s = t.toUpperCase().replace(/[^0-9A-Z]/g, ''); return s.length === 20 && [...s].every(c => ABC.includes(c)) ? s : null; };
async function derive(code) {
  const base = await crypto.subtle.importKey('raw', enc.encode(cleanCode(code)), 'HKDF', false, ['deriveBits', 'deriveKey']), H = info => ({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('zman-yakar'), info: enc.encode(info) });
  const id = [...new Uint8Array(await crypto.subtle.deriveBits(H('id'), base, 128))].map(b => b.toString(16).padStart(2, '0')).join('');
  return { id, key: await crypto.subtle.deriveKey(H('key'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']) };
}
const pipe = async (data, t) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(t)).arrayBuffer());
const to64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }, from64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export async function lock(text, code) {
  const { id, key } = await derive(code), iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, await pipe(enc.encode(text), new CompressionStream('gzip')))), out = new Uint8Array(12 + ct.length);
  out.set(iv); out.set(ct, 12); return { id, data: to64(out) };
}
export async function unlock(data, code) { const { key } = await derive(code), u = from64(data); return new TextDecoder().decode(await pipe(new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, key, u.subarray(12))), new DecompressionStream('gzip'))); }

/* ---------- שמירה ושחזור ---------- */
const post = async (path, body) => { const s = JSON.stringify(body), r = await fetch(API + path, { method: 'POST', body: s, keepalive: s.length < 60000 }); if (!r.ok) throw new Error('server ' + r.status); return r.json(); };
const print = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return s.length + ':' + h; };
let busy = null, more = null;
export async function saveCloud(state) {
  const c = cloud(); if (!c.on || !state.jobs.length) return true; // אפליקציה ריקה לא דורסת גיבוי
  if (busy) { more = state; return busy; }
  busy = (async () => {
    const day = dayKey(new Date()), mark = day + print(JSON.stringify(state)); if (mark === c.mark) return true;
    try { const { id, data } = await lock(packBackup(state), c.code); await post('/save', { id, day, data }); setCloud({ mark, last: Date.now(), late: false }); return true; } catch (e) { console.info('cloud', e.message); setCloud({ late: true }); return false; }
  })();
  const ok = await busy; busy = null; if (more) { const s = more; more = null; return saveCloud(s); } return ok;
}
export async function loadCloud(code, day) {
  const { id } = await derive(code), r = await post('/load', { id, day }); if (!r.days.length) throw new Error('לא נמצא גיבוי עם הקוד הזה. כדאי לבדוק שהועתק במלואו.');
  return { days: r.days, day: r.day, data: readBackup(await unlock(r.data, code)) };
}
export const dropCloud = async code => post('/drop', { id: (await derive(code)).id });
export const cloudLine = () => { const c = cloud(); if (!c.on) return 'גיבוי אוטומטי כבוי'; if (!c.last) return 'מגבה…'; const d = new Date(c.last), k = dayKey(d); return `${c.late ? 'השינוי האחרון עוד לא גובה. ' : ''}גובה ${k === dayKey(new Date()) ? 'היום' : `ב-${+k.slice(8)}/${+k.slice(5, 7)}`} ב-${d.toTimeString().slice(0, 5)}`; };
export function useCloud(state, ready) {
  useEffect(() => { if (!ready || self.claude) return; const t = setTimeout(() => saveCloud(state), 2500); return () => clearTimeout(t); }, [ready, state]);
  useEffect(() => { if (!ready || self.claude) return; const f = () => saveCloud(state); addEventListener('online', f); document.addEventListener('visibilitychange', f); return () => { removeEventListener('online', f); document.removeEventListener('visibilitychange', f); }; }, [ready, state]);
}
