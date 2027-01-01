// Keeps signatures scrambled with a password. The password itself is never stored, here or anywhere else.
// PBKDF2 turns it into a key; AES-GCM scrambles each signature and notices a wrong password.
import { b64, unb64 } from './ui.js';
const ROUNDS = 600000, txt = new TextEncoder(), rnd = n => crypto.getRandomValues(new Uint8Array(n));
export const canLock = () => !!globalThis.crypto?.subtle;
async function keyOf(pw, salt, it) { const k = await crypto.subtle.importKey('raw', txt.encode(pw.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: it }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
export async function newKey(pw) { const salt = rnd(16); return { salt: b64(salt), it: ROUNDS, key: await keyOf(pw, salt, ROUNDS) }; }
export async function scramble(k, s) { const iv = rnd(12), data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k.key, txt.encode(JSON.stringify({ img: s.img, w: s.w, h: s.h })))); return { v: 1, salt: k.salt, it: k.it, iv: b64(iv), data: b64(data) }; }
// Opens the list with one password. Throws when the password is wrong for all of them.
export async function openAll(list, pw) { const keys = new Map(), out = []; let bad = 0; for (const s of list) { const e = s.enc, id = e.salt + e.it; try { if (!keys.has(id)) keys.set(id, await keyOf(pw, unb64(e.salt), e.it)); const o = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(e.iv) }, keys.get(id), unb64(e.data)))); if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(o.img)) throw 0; out.push({ id: s.id, t: s.t, img: o.img, w: +o.w, h: +o.h, k: { salt: e.salt, it: e.it, key: keys.get(id) } }); } catch { bad++; } } if (!out.length && bad) throw new Error('wrong'); return { sigs: out, bad }; }
