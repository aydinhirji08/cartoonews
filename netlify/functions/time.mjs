// The page reports how many seconds someone was really using it.
import { signedIn, json, body, change, cleanName } from '../lib.mjs';

export const day = (t = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Edmonton' }).format(t);
export default signedIn(async (req, user) => {
  if (req.method !== 'POST') return json({ error: 'Not allowed' }, 405);
  const b = await body(req, 500), asked = Math.round(Number(b?.seconds));
  if (!(asked > 0)) return json({ error: 'No time given' }, 400);
  await change('time', user.id, old => {
    const now = Date.now(), t = old ?? { joined: user.createdAt || new Date(now).toISOString(), last: 0, visits: 0, days: {} };
    // Nobody can use the site for longer than the time since their last report, even with two tabs open.
    const room = t.last ? (now - t.last) / 1000 + 5 : 600, s = Math.min(asked, 600, Math.round(room)), d = day(now);
    return { ...t, name: cleanName(user.name), last: now, visits: t.visits + (now - t.last > 30 * 60000 ? 1 : 0), days: { ...t.days, [d]: (t.days[d] || 0) + Math.max(0, s) } };
  });
  return json({ ok: true });
});
export const config = { path: '/api/time' };
