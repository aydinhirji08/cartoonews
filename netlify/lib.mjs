// Shared by the functions: who is asking, and where things are stored.
import { getStore } from '@netlify/blobs';
import { getUser, verifyRequestOrigin } from '@netlify/identity';

export const store = name => getStore({ name, consistency: 'strong' });
export const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

// Runs `work` only for a signed-in person. Anything that changes data must also come from our own pages.
export const signedIn = work => async (req, context) => {
  if (req.method !== 'GET') { try { verifyRequestOrigin(req); } catch { return json({ error: 'Wrong origin' }, 403); } }
  const user = await getUser();
  if (!user) return json({ error: 'Not signed in' }, 401);
  return work(req, user, context);
};

export async function body(req, limit = 40000) {
  const text = await req.text();
  if (text.length > limit) return null;
  try { const v = JSON.parse(text); return v && typeof v === 'object' ? v : null; } catch { return null; }
}

// Read, change, write. If another tab wrote in between, start again.
export async function change(name, key, fn) {
  const s = store(name);
  for (let i = 0; i < 6; i++) {
    const old = await s.getWithMetadata(key, { type: 'json', consistency: 'strong' });
    const next = fn(old?.data ?? null);
    const { modified } = await s.setJSON(key, next, old ? { onlyIfMatch: old.etag } : { onlyIfNew: true });
    if (modified) return next;
    await new Promise(r => setTimeout(r, 40 * (i + 1)));
  }
  throw new Error('Too many saves at once');
}

// Display names end up in a spreadsheet, so only plain characters, and never a formula.
export const cleanName = n => String(n ?? '').normalize('NFC').replace(/[^\p{L}\p{N} .'_-]/gu, '').replace(/^[^\p{L}\p{N}]+/u, '').trim().slice(0, 30) || 'No name';

// Saved progress is only ever numbers and comic ids, whatever a browser sends us.
const num = (v, max) => Math.min(max, Math.max(0, Math.round(Number(v)) || 0));
const scores = (o, max) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k]) => /^[A-Za-z0-9]{1,40}$/.test(k)).slice(0, 3000).map(([k, v]) => [k, num(v, max)]));
// Today's tally for the daily goals and the 15-minute boost. Friends never see it.
const today = d => /^\d{4}-\d\d-\d\d$/.test(d?.d) ? { d: d.d, s: num(d.s, 86400), c: num(d.c, 999), p: num(d.p, 999), g: num(d.g, 999), q: num(d.q, 9999), n: num(d.n, 99), k: scores(d.k, 1) } : null;
export const tidy = p => ({ pts: num(p?.pts, 1e6), streak: num(p?.streak, 5000), last: /^\d{4}-\d\d-\d\d$/.test(p?.last) ? p.last : '', done: scores(p?.done, 50), guess: scores(p?.guess, 20), ch: scores(p?.ch, 10), day: today(p?.day) });

export const NAME_RULE = 'Usernames are 3 to 20 letters, numbers or _.';
export const okName = n => /^[A-Za-z0-9_]{3,20}$/.test(n) && !/^(you|admin|cartoonews)$/i.test(n);
