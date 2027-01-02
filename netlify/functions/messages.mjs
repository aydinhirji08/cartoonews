// Private messages between two people who are friends right now. Nobody else can write to you.
// The text lives in one record per pair. Removing a friend, or deleting an account, erases it.
import { signedIn, json, body, change, store } from '../lib.mjs';
import { load, edit, pub, chatKey } from './friends.mjs';

const KEEP = 200, LONG = 500, FAST = 15;
const clean = x => String(x ?? '').normalize('NFC').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b\u202a-\u202e\u2066-\u2069]/g, '').replace(/\n{3,}/g, '\n\n').trim();

export default signedIn(async (req, user) => {
  const post = req.method === 'POST';
  if (!post && req.method !== 'GET') return json({ error: 'Not allowed' }, 405);
  const b = post ? await body(req, 6000) : Object.fromEntries(new URL(req.url).searchParams), me = await load(user.id);
  const id = me?.friends?.find(x => pub(x) === b?.with), them = id && await load(id);
  if (!them?.friends?.includes(user.id)) return json({ problem: 'You can only message people you are friends with.' });
  const key = chatKey(user.id, id), show = c => ({ rev: c?.rev || 0, messages: (c?.m || []).map(m => ({ n: m.n, t: m.t, x: m.x, me: m.f === user.id })) });
  if (!post) {
    const c = await store('chats').get(key, { type: 'json' });
    if (me.unread?.[id]) await edit(user.id, d => { const unread = { ...d.unread }; delete unread[id]; return { ...d, unread }; });
    return json(c && String(c.rev) === b.rev ? { same: true } : show(c));
  }
  if (b.undo != null) return json(show(await change('chats', key, c => ({ rev: (c?.rev || 0) + 1, m: (c?.m || []).filter(m => !(m.n === b.undo && m.f === user.id)) }))));
  const x = clean(b.text), t = Date.now();
  if (!x) return json({ problem: 'Write something first.' });
  if (x.length > LONG) return json({ problem: `Keep it under ${LONG} letters.` });
  let slow = false;
  const c = await change('chats', key, c => {
    const m = c?.m || [];
    slow = m.filter(q => q.f === user.id && t - q.t < 60000).length >= FAST;
    return slow ? c : { rev: (c?.rev || 0) + 1, m: [...m, { n: (m.at(-1)?.n || 0) + 1, f: user.id, t, x }].slice(-KEEP) };
  });
  if (slow) return json({ problem: 'Slow down a bit. Try again in a minute.' });
  await edit(id, d => d.friends.includes(user.id) ? { ...d, unread: { ...d.unread, [user.id]: Math.min(99, (d.unread?.[user.id] || 0) + 1) } } : d);
  return json(show(c));
});
export const config = { path: '/api/messages' };
