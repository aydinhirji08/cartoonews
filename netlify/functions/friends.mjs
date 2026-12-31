// Friends, comparing and challenges. Two people are friends only while each is on the other's list,
// so either one can end it. Time spent and emails are never included.
import { createHash, randomInt } from 'node:crypto';
import { signedIn, json, body, change, store, cleanName, tidy } from '../lib.mjs';

const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', MAX = 100;
const pub = id => createHash('sha256').update('friend:' + id).digest('hex').slice(0, 16);
const blank = () => ({ name: '', code: '', friends: [], inbox: [] });
const db = () => store('friends'), load = id => db().get('u/' + id, { type: 'json' });
const edit = (id, fn) => change('friends', 'u/' + id, old => fn({ ...blank(), ...old }));
const tidyCode = c => String(c ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

async function newCode(id) {
  for (;;) {
    const code = Array.from({ length: 8 }, () => ABC[randomInt(ABC.length)]).join('');
    if ((await db().setJSON('c/' + code, id, { onlyIfNew: true })).modified) return code;
  }
}
// My own record, made the first time I ask for it.
async function mine(user) {
  const name = cleanName(user.name), me = await load(user.id);
  if (me?.code && me.name === name) return me;
  const code = me?.code || await newCode(user.id);
  return edit(user.id, d => ({ ...d, name, code: d.code || code }));
}
async function owner(code) {
  const id = code.length === 8 ? await db().get('c/' + code, { type: 'json' }) : null, d = id && await load(id);
  return d?.code === code ? { id, name: d.name } : null;
}
async function view(user, me) {
  const all = await Promise.all(me.friends.map(async id => {
    const [d, p] = await Promise.all([load(id), store('progress').get(id, { type: 'json' })]);
    if (!d?.friends?.includes(user.id)) return null;
    const { pts, streak, last, done, ch } = tidy(p);
    return { real: id, id: pub(id), name: d.name, pts, streak, last, done, ch };
  }));
  const list = all.filter(Boolean), dares = me.inbox.flatMap(c => { const f = list.find(x => x.real === c.from); return f ? [{ from: f.id, name: f.name, k: c.k, score: f.done[c.k] ?? null }] : []; });
  return { code: me.code, friends: list.map(({ real, ...f }) => f), dares };
}

export default signedIn(async (req, user) => {
  let me = await mine(user);
  if (req.method === 'GET') return json(await view(user, me));
  if (req.method !== 'POST') return json({ error: 'Not allowed' }, 405);
  const b = await body(req, 4000), byPub = p => me.friends.find(id => pub(id) === p);
  switch (b?.action) {
    case 'peek': case 'add': {
      const o = await owner(tidyCode(b.code));
      if (!o) return json({ problem: 'That code does not work. Ask your friend for a new one.' });
      if (o.id === user.id) return json({ problem: 'That is your own code. Send it to someone else.' });
      if (b.action === 'peek') return json({ name: o.name });
      const theirs = await load(o.id);
      if (me.friends.length >= MAX || theirs.friends.length >= MAX && !theirs.friends.includes(user.id)) return json({ problem: `You can have up to ${MAX} friends each.` });
      const plus = id => d => ({ ...d, friends: d.friends.includes(id) ? d.friends : [...d.friends, id] });
      await edit(o.id, plus(user.id)); me = await edit(user.id, plus(o.id));
      break;
    }
    case 'remove': {
      const id = byPub(b.id);
      if (id) { const minus = x => d => ({ ...d, friends: d.friends.filter(f => f !== x), inbox: d.inbox.filter(c => c.from !== x) }); me = await edit(user.id, minus(id)); if (await load(id)) await edit(id, minus(user.id)); }
      break;
    }
    case 'code': {
      const old = me.code, code = await newCode(user.id);
      me = await edit(user.id, d => ({ ...d, code })); await db().delete('c/' + old);
      break;
    }
    case 'dare': {
      if (!/^[A-Za-z0-9]{1,40}$/.test(b.k) || !Array.isArray(b.to)) return json({ error: 'Bad challenge' }, 400);
      for (const id of new Set(b.to.slice(0, MAX).map(byPub).filter(Boolean))) {
        const t = await load(id);
        if (t?.friends.includes(user.id)) await edit(id, d => ({ ...d, inbox: [{ from: user.id, k: b.k }, ...d.inbox.filter(c => c.from !== user.id || c.k !== b.k)].slice(0, 30) }));
      }
      break;
    }
    case 'played': me = await edit(user.id, d => ({ ...d, inbox: d.inbox.filter(c => c.k !== b.k) })); break;
    default: return json({ error: 'Unknown action' }, 400);
  }
  return json(await view(user, me));
});
export const config = { path: '/api/friends' };

// Used when someone deletes their account.
export async function forget(id) { const d = await load(id); if (d?.code) await db().delete('c/' + d.code); await db().delete('u/' + id); }
