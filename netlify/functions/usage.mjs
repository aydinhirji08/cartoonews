// The team's Google Sheet reads this. It needs the secret key that is only in the sheet.
// The line below is a fingerprint of that key. It cannot be turned back into the key, so it is safe in a public repo.
import { createHash, timingSafeEqual } from 'node:crypto';
import { store } from '../lib.mjs';
import { day } from './time.mjs';
const KEY = 'ce7ec098e453b81d5b36cbbf8d57102cc33b5a3b124585fe44719bed601102b1';

const cell = v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
const csv = rows => new Response(rows.map(r => r.map(cell).join(',')).join('\n') + '\n', { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
const min = s => Math.round(s / 6) / 10, sum = a => a.reduce((x, y) => x + y, 0);

export default async req => {
  const q = new URL(req.url).searchParams, given = createHash('sha256').update(q.get('key') || '').digest();
  if (!timingSafeEqual(given, Buffer.from(KEY, 'hex'))) return new Response('Not found', { status: 404 });
  const s = store('time'), { blobs } = await s.list(), people = [];
  for (let i = 0; i < blobs.length; i += 25) people.push(...await Promise.all(blobs.slice(i, i + 25).map(async b => ({ id: b.key, ...await s.get(b.key, { type: 'json' }) }))));
  const list = people.filter(p => p.days), twice = n => list.filter(p => p.name === n).length > 1, who = p => twice(p.name) ? `${p.name} (${p.id.slice(0, 4)})` : p.name;
  if (q.get('view') === 'days') return csv([['Date', 'Name', 'Minutes'], ...list.flatMap(p => Object.entries(p.days).map(([d, t]) => [d, who(p), min(t)])).sort((a, b) => a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : b[2] - a[2])]);
  const week = day(Date.now() - 6 * 864e5), rows = list.map(p => { const all = sum(Object.values(p.days)); return [who(p), min(all), min(sum(Object.entries(p.days).filter(([d]) => d >= week).map(x => x[1]))), Object.keys(p.days).length, p.visits, min(all / (p.visits || 1)), day(Date.parse(p.joined)), day(p.last)]; });
  return csv([['Name', 'Total minutes', 'Minutes, last 7 days', 'Days used', 'Visits', 'Minutes per visit', 'Joined', 'Last seen'], ...rows.sort((a, b) => b[1] - a[1])]);
};
export const config = { path: '/api/usage' };
