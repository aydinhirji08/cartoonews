// Tells the sign-up form whether a username is free. It never says who has it.
import { store, json, okName, NAME_RULE } from '../lib.mjs';

export default async req => {
  const name = new URL(req.url).searchParams.get('name') || '';
  if (!okName(name)) return json({ problem: NAME_RULE });
  return json(await store('friends').get('n/' + name.toLowerCase(), { type: 'json' }) ? { problem: `${name} is taken. Try another.` } : { free: true });
};
export const config = { path: '/api/username' };
