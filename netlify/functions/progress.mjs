// GET: my saved progress. PUT: save it. DELETE: erase my account and everything kept about me.
import { admin } from '@netlify/identity';
import { signedIn, json, body, change, store } from '../lib.mjs';

const num = (v, max) => Math.min(max, Math.max(0, Math.round(Number(v)) || 0));
const scores = (o, max) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k]) => /^[A-Za-z0-9]{1,40}$/.test(k)).slice(0, 500).map(([k, v]) => [k, num(v, max)]));
const tidy = p => ({ pts: num(p?.pts, 1e6), streak: num(p?.streak, 5000), last: /^\d{4}-\d\d-\d\d$/.test(p?.last) ? p.last : '', done: scores(p?.done, 50), guess: scores(p?.guess, 20), ch: scores(p?.ch, 10) });
const best = (a, b) => { const o = { ...a }; for (const k in b) o[k] = Math.max(b[k], o[k] ?? 0); return o; };
// Two devices never undo each other: the better score always wins.
const merge = (a, b) => { const s = a.last === b.last ? Math.max(a.streak, b.streak) : a.last > b.last ? a.streak : b.streak;
  return { pts: Math.max(a.pts, b.pts), streak: s, last: a.last > b.last ? a.last : b.last, done: best(a.done, b.done), guess: { ...b.guess, ...a.guess }, ch: best(a.ch, b.ch) }; };

export default signedIn(async (req, user) => {
  if (req.method === 'GET') { const p = await store('progress').get(user.id, { type: 'json' }); return json({ progress: p ? tidy(p) : null }); }
  if (req.method === 'PUT') {
    const b = await body(req);
    if (!b?.progress) return json({ error: 'Nothing to save' }, 400);
    const mine = tidy(b.progress);
    return json({ progress: await change('progress', user.id, old => old && !b.reset ? merge(tidy(old), mine) : mine) });
  }
  if (req.method === 'DELETE') {
    await Promise.all([store('progress').delete(user.id), store('time').delete(user.id)]);
    await admin.deleteUser(user.id);
    return json({ deleted: true });
  }
  return json({ error: 'Not allowed' }, 405);
});
export const config = { path: '/api/progress' };
