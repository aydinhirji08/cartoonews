// Usernames, friends, comparing and challenges. Two people are friends only while each is on the other's list,
// so either one can end it. Time spent and emails are never included.
import { createHash, randomInt } from 'node:crypto';
import { signedIn, json, body, change, store, cleanName, tidy, okName, NAME_RULE } from '../lib.mjs';

const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', MAX = 100;
// Everyone starts out friends with the people who make Cartoonews. These are fingerprints of their emails,
// so the addresses are not in a public repo. Add new ones at the end; the order matters.
const HOSTS = [
  'ef03eac519815bde7ae78efaa53fb024233c32d1afe94d38b1e6185bdb25ea2c', // Aydin
  '8198d360f4b562d3177f7ff8e80ec90407900e04c68fa22e4ce6a812742dda99', // Cassim
];
const hostNo = u => u.email ? HOSTS.indexOf(createHash('sha256').update('cartoonews-host:' + u.email.toLowerCase()).digest('hex')) : -1;
export const pub = id => createHash('sha256').update('friend:' + id).digest('hex').slice(0, 16);
const blank = () => ({ username: '', code: '', friends: [], inbox: [], requests: [], sent: [], no: [], met: false, knows: [], hidden: false, unread: {} });
const without = (a, x) => a.filter(i => i !== x), plus = (a, x) => a.includes(x) ? a : [...a, x];
// Both friends share one chat record, whichever of them asks.
export const chatKey = (a, b) => createHash('sha256').update('chat:' + [a, b].sort().join('|')).digest('hex');
const db = () => store('friends');
export const load = id => db().get('u/' + id, { type: 'json' });
export const edit = (id, fn) => change('friends', 'u/' + id, old => fn({ ...blank(), ...old }));
const tidyCode = c => String(c ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

async function newCode(id) {
  for (;;) {
    const code = Array.from({ length: 8 }, () => ABC[randomInt(ABC.length)]).join('');
    if ((await db().setJSON('c/' + code, id, { onlyIfNew: true })).modified) return code;
  }
}
// A username belongs to one person. Capital letters do not make it a different one.
const claim = async (name, id) => (await db().setJSON('n/' + name.toLowerCase(), id, { onlyIfNew: true })).modified || await db().get('n/' + name.toLowerCase(), { type: 'json' }) === id;
// The name picked at sign-up, or that name with a number if someone got there first.
async function firstName(user) {
  let base = cleanName(user.name).normalize('NFD').replace(/[^A-Za-z0-9_]/g, '').slice(0, 20);
  if (!okName(base)) base = 'reader';
  if (base !== 'reader' && await claim(base, user.id)) return base;
  for (;;) { const n = base.slice(0, 16) + randomInt(100, 10000); if (await claim(n, user.id)) return n; }
}
// My own record, made the first time I ask for it.
async function mine(user) {
  const me = await load(user.id);
  if (me?.code && me.username) return { ...blank(), ...me };
  const code = me?.code || await newCode(user.id), username = me?.username || await firstName(user);
  const d = await edit(user.id, d => ({ ...d, username: d.username || username, code: d.code || code }));
  if (d.username !== username) await db().delete('n/' + username.toLowerCase());
  return d;
}
async function owner(code) {
  const id = code.length === 8 ? await db().get('c/' + code, { type: 'json' }) : null, d = id && await load(id);
  return d?.code === code ? { id, name: d.username || d.name } : null;
}
// Friends of friends, most shared friends first. The host knows everyone, so the host never counts as a shared friend.
async function suggest(user, me, list) {
  const skip = new Set([user.id, ...me.friends, ...me.sent, ...me.requests, ...me.no]), via = new Map();
  for (const f of list) if (!f.doc.host) for (const id of f.doc.friends) if (!skip.has(id)) via.set(id, [...via.get(id) || [], f]);
  const top = [...via].sort((a, b) => b[1].length - a[1].length).slice(0, 12);
  const out = await Promise.all(top.map(async ([id, fs]) => {
    const d = await load(id), shared = fs.filter(f => d?.friends.includes(f.real));
    return d && !d.host && !d.hidden && !d.no?.includes(user.id) && shared.length ? { username: d.username || '', shared: shared.map(f => f.name).slice(0, 3), more: Math.max(0, shared.length - 3), n: shared.length } : null;
  }));
  return out.filter(s => s?.username).sort((a, b) => b.n - a.n).slice(0, 6);
}
async function view(user, me) {
  const all = await Promise.all(me.friends.map(async id => {
    const [d, p] = await Promise.all([load(id), store('progress').get(id, { type: 'json' })]);
    if (!d?.friends?.includes(user.id)) return null;
    const { pts, streak, last, done, ch } = tidy(p);
    return { real: id, doc: d, id: pub(id), name: d.username || d.name, pts, streak, last, done, ch, unread: me.unread?.[id] || 0 };
  }));
  const list = all.filter(Boolean), dares = me.inbox.flatMap(c => { const f = list.find(x => x.real === c.from); return f ? [{ from: f.id, name: f.name, k: c.k, score: f.done[c.k] ?? null }] : []; });
  const names = async ids => (await Promise.all(ids.map(async id => { const d = await load(id); return d ? { id: pub(id), name: d.username || d.name } : null; }))).filter(Boolean);
  return { username: me.username, requests: await names(me.requests), waiting: (await names(me.sent.filter(i => !me.friends.includes(i)))).map(x => x.name), code: me.code, friends: list.map(({ real, doc, ...f }) => f), suggest: await suggest(user, me, list), hidden: me.hidden, dares };
}

export default signedIn(async (req, user) => {
  let me = await mine(user);
  const byPub = (p, list = me.friends) => list.find(id => pub(id) === p);
  // Once per person and host, so removing one later sticks. A host counts from the first time they open the site.
  const met = [], own = hostNo(user);
  if (own >= 0 && me.hostNo !== own) { me = await edit(user.id, d => ({ ...d, host: true, hostNo: own })); await db().setJSON('host/' + own, user.id); }
  for (let i = 0; i < HOSTS.length; i++) {
    if (i === own || me.knows.includes(i) || (i === 0 && me.met)) continue;
    const id = await db().get('host/' + i, { type: 'json' }) || (i === 0 ? await db().get('host', { type: 'json' }) : null), h = id && await load(id);
    if (!h) continue;
    if (!me.friends.includes(id)) met.push(h.username);
    const join = (x, n) => d => ({ ...d, knows: n < 0 ? d.knows : plus(d.knows, n), friends: plus(d.friends, x), requests: without(d.requests, x), sent: without(d.sent, x), no: without(d.no, x) });
    await edit(id, join(user.id, own)); me = await edit(user.id, join(id, i));
  }
  const befriend = async id => { const join = x => d => ({ ...d, friends: plus(d.friends, x), requests: without(d.requests, x), sent: without(d.sent, x), no: without(d.no, x) }); await edit(id, join(user.id)); me = await edit(user.id, join(id)); };
  const full = d => d.friends.length >= MAX && !d.host;
  if (req.method === 'GET') return json({ ...await view(user, me), met });
  if (req.method !== 'POST') return json({ error: 'Not allowed' }, 405);
  const b = await body(req, 4000);
  switch (b?.action) {
    case 'peek': case 'add': {
      const o = await owner(tidyCode(b.code));
      if (!o) return json({ problem: 'That code does not work. Ask your friend for a new one.' });
      if (o.id === user.id) return json({ problem: 'That is your own code. Send it to someone else.' });
      if (b.action === 'peek') return json({ name: o.name });
      const theirs = await load(o.id);
      if (full(me) || full(theirs)) return json({ problem: `You can have up to ${MAX} friends each.` });
      await befriend(o.id);
      break;
    }
    // Typing a username only asks. They decide, unless they already asked you.
    case 'ask': {
      const name = String(b.username ?? '').trim().replace(/^@/, ''), id = okName(name) ? await db().get('n/' + name.toLowerCase(), { type: 'json' }) : null, t = id && await load(id);
      if (!t) return json({ problem: `Nobody is called ${cleanName(name)}. Check the spelling.` });
      if (id === user.id) return json({ problem: 'That is you.' });
      if (me.friends.includes(id) && t.friends.includes(user.id)) return json({ problem: `You and ${t.username} are already friends.` });
      if (full(me) || full(t)) return json({ problem: `You can have up to ${MAX} friends each.` });
      if (me.requests.includes(id)) { await befriend(id); return json({ ...await view(user, me), added: t.username }); }
      if (me.sent.length >= 50 && !me.sent.includes(id)) return json({ problem: 'You have a lot of requests waiting. Give people time to answer.' });
      await edit(id, d => d.no.includes(user.id) ? d : { ...d, requests: plus(d.requests, user.id).slice(-MAX) });
      me = await edit(user.id, d => ({ ...d, sent: plus(d.sent, id), no: without(d.no, id) }));
      return json({ ...await view(user, me), asked: t.username });
    }
    case 'accept': {
      const id = byPub(b.id, me.requests), t = id && await load(id);
      if (t) { if (full(me) || full(t)) return json({ problem: `You can have up to ${MAX} friends each.` }); await befriend(id); }
      break;
    }
    // They are not told, and asking again does nothing.
    case 'decline': { const id = byPub(b.id, me.requests); if (id) me = await edit(user.id, d => ({ ...d, requests: without(d.requests, id), no: plus(d.no, id).slice(-500) })); break; }
    case 'hide': me = await edit(user.id, d => ({ ...d, hidden: !!b.on })); break;
    case 'username': {
      const name = String(b.username ?? '').trim();
      if (!okName(name)) return json({ problem: NAME_RULE });
      if (!await claim(name, user.id)) return json({ problem: `${name} is taken. Try another.` });
      const old = me.username; me = await edit(user.id, d => ({ ...d, username: name }));
      if (old.toLowerCase() !== name.toLowerCase()) await db().delete('n/' + old.toLowerCase());
      break;
    }
    case 'remove': {
      const id = byPub(b.id);
      if (id) { const minus = x => d => ({ ...d, friends: without(d.friends, x), sent: without(d.sent, x), requests: without(d.requests, x), inbox: d.inbox.filter(c => c.from !== x), unread: Object.fromEntries(Object.entries(d.unread || {}).filter(([k]) => k !== x)) }); me = await edit(user.id, minus(id)); if (await load(id)) await edit(id, minus(user.id)); await store('chats').delete(chatKey(user.id, id)); }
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
export async function forget(id) { const d = await load(id); await Promise.all((d?.friends || []).map(f => store('chats').delete(chatKey(id, f)))); if (d?.code) await db().delete('c/' + d.code); if (d?.username) await db().delete('n/' + d.username.toLowerCase()); await db().delete('u/' + id); }
