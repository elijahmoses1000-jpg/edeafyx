/*
 * Proof that the Sign-Speak loop works with your key.
 *   node scripts/verify-signspeak.mjs
 * It signs a sentence with an avatar, gives that video to all four IRIS 5 models, and prints
 * what each one read, with its confidence, time and request id. It costs a few seconds of credit.
 */
import { readFile } from 'node:fs/promises';

const API = 'https://api.sign-speak.com/v1';
const { publishableKey } = JSON.parse(await readFile(new URL('../public/signspeak.json', import.meta.url), 'utf8'));
const headers = { Authorization: 'Bearer ' + publishableKey, 'Content-Type': 'application/json' };
const text = process.argv[2] || 'I have an appointment with the doctor today.';

async function job(path, body) {
  const t0 = Date.now();
  const res = await fetch(API + path, { method: 'POST', headers, body: JSON.stringify(body) });
  let j = await res.json();
  if (!res.ok) throw new Error(res.status + ' ' + JSON.stringify(j));
  while (j.status === 'queued' || j.status === 'in_progress') {
    await new Promise((r) => setTimeout(r, 1000));
    j = await (await fetch(API + path + '/' + j.id, { headers })).json();
  }
  if (j.status !== 'completed') throw new Error(j.id + ' ' + j.status + ' ' + (j.error?.message || ''));
  return { ...j, seconds: ((Date.now() - t0) / 1000).toFixed(1), requestId: res.headers.get('request-id') };
}

const signed = await job('/sign/generations', { model: 'slg.3.md', input: { text }, avatar: 'v2-subject-1' });
console.log('signed   ', JSON.stringify(text), signed.seconds + ' s', signed.requestId);
await Promise.all(['glimpse', 'glance', 'view', 'gaze'].map(async (size) => {
  const r = await job('/sign/translations', { model: 'iris.5.' + size, input: { url: signed.output.url }, response_format: 'json' });
  console.log(('iris.5.' + size).padEnd(15), JSON.stringify(r.text), 'confidence', r.confidence?.toFixed(3), r.seconds + ' s', r.requestId);
}));
