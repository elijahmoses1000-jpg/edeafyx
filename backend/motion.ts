import { json, error, requireAuth, db } from '@appdeploy/sdk';
import type { RouterRoutes } from '@appdeploy/sdk';
import { listAll, str } from './core';
import { limit, waitText } from './engage';

/*
 * Shared sign motions for the digital signer.
 * Each sign is 12 keyframes of hand landmarks, captured on a learner's device from a public
 * ASL dictionary video. Once one device captures a word, every learner gets it instantly.
 * Records live in 26 bucket tables, one per first letter.
 */

interface MotionRec {
  word: string;
  d: number;
  c: string;
  verified: boolean;
  by: string;
  at: number;
}

// SHA-256 of the seeding key. The key itself is never stored in the source.
const SEED_HASH = '9b37c4a3894c4f3b40e3058af9f2f61d762cc115b023ded0c4d02ccc5959bd35';
const ALPHA = /^[A-Za-z0-9_~-]+$/;
const HAND = 44;

function bucket(word: string): string {
  const ch = word.charAt(0);
  return 'motion:' + (/[a-z]/.test(ch) ? ch : '_');
}

const BUCKETS = 'abcdefghijklmnopqrstuvwxyz_'.split('').map((ch) => 'motion:' + ch);
let indexCache: { at: number; words: string[] } | null = null;

function cleanWord(v: unknown): string {
  const w = str(v, 40).toLowerCase().trim();
  return /^[a-z][a-z' ]{0,38}$/.test(w) ? w : '';
}

/** A motion code must be exactly 12 keyframes, each hand either absent or 44 characters. */
function validCode(c: string): boolean {
  if (!c || c.length > 12 * 2 * HAND || !ALPHA.test(c)) return false;
  let i = 0;
  let frames = 0;
  let hands = 0;
  while (i < c.length) {
    for (let k = 0; k < 2; k++) {
      if (i >= c.length) return false;
      if (c[i] === '~') {
        i += 1;
      } else {
        const part = c.slice(i, i + HAND);
        if (part.length !== HAND || part.includes('~')) return false;
        hands += 1;
        i += HAND;
      }
    }
    frames += 1;
  }
  return frames === 12 && hands >= 6;
}

function rotr(x: number, n: number) {
  return (x >>> n) | (x << (32 - n));
}

/** Small SHA-256 so the seeding key can be checked without extra dependencies. */
export function sha256(text: string): string {
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];
  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 128) bytes.push(code);
    else bytes.push(63);
  }
  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) bytes.push(i > 3 ? 0 : (bitLen >>> (i * 8)) & 0xff);
  const w = new Array<number>(64);
  for (let off = 0; off < bytes.length; off += 64) {
    for (let t = 0; t < 16; t++) w[t] = (bytes[off + t * 4] << 24) | (bytes[off + t * 4 + 1] << 16) | (bytes[off + t * 4 + 2] << 8) | bytes[off + t * 4 + 3];
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[t] + w[t]) | 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) | 0;
      h = g;
      g = f;
      f = e;
      e = (d + t1) | 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) | 0;
    }
    H[0] = (H[0] + a) | 0;
    H[1] = (H[1] + b) | 0;
    H[2] = (H[2] + c) | 0;
    H[3] = (H[3] + d) | 0;
    H[4] = (H[4] + e) | 0;
    H[5] = (H[5] + f) | 0;
    H[6] = (H[6] + g) | 0;
    H[7] = (H[7] + h) | 0;
  }
  return H.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
}

async function save(word: string, d: number, c: string, verified: boolean, by: string): Promise<'added' | 'kept' | 'replaced'> {
  const table = bucket(word);
  const all = await listAll<MotionRec>(table, 500);
  const hit = all.find((r) => r.word === word);
  const rec: MotionRec = { word, d: Math.round(d * 100) / 100, c, verified, by, at: Date.now() };
  if (hit) {
    // A verified sign is never replaced by an unverified one.
    if (hit.verified || !verified) return 'kept';
    await db.update(table, [{ id: hit.id, record: rec as unknown as Record<string, unknown> }]);
    return 'replaced';
  }
  await db.add(table, [rec as unknown as Record<string, unknown>]);
  return 'added';
}

export const motionRoutes: RouterRoutes = {
  'GET /api/motion': [
    async (ctx) => {
      const words = Array.from(new Set(str((ctx.query || {}).w, 1600).split(',').map(cleanWord).filter(Boolean))).slice(0, 60);
      if (!words.length) return json({ motions: {} });
      const tables = Array.from(new Set(words.map(bucket)));
      const found: Record<string, { d: number; c: string }> = {};
      const lists = await Promise.all(tables.map((t) => listAll<MotionRec>(t, 500)));
      lists.flat().forEach((r) => {
        if (words.includes(r.word)) found[r.word] = { d: r.d, c: r.c };
      });
      return json({ motions: found });
    }
  ],

  // Every word the shared library holds, so the dictionary can show which words are fully signed.
  'GET /api/motion/index': [
    async () => {
      const now = Date.now();
      if (!indexCache || now - indexCache.at > 60 * 1000) {
        const lists = await Promise.all(BUCKETS.map((t) => listAll<MotionRec>(t, 500)));
        indexCache = { at: now, words: Array.from(new Set(lists.flat().map((r) => r.word))).sort() };
      }
      return json({ words: indexCache.words, count: indexCache.words.length });
    }
  ],

  'POST /api/motion': [
    requireAuth(),
    async (ctx) => {
      const b = (ctx.body || {}) as Record<string, unknown>;
      const word = cleanWord(b.word);
      const c = str(b.c, 12 * 2 * HAND);
      const d = typeof b.d === 'number' ? b.d : 0;
      if (!word || !validCode(c) || !(d >= 0.3 && d <= 10)) return error('That sign could not be saved.', 400);
      const wait = await limit(ctx.user!.userId, 'motion', 300, 24 * 60 * 60 * 1000);
      if (wait) return error('Try again in ' + waitText(wait) + '.', 429);
      const result = await save(word, d, c, false, ctx.user!.userId);
      return json({ ok: true, result });
    }
  ],

  'POST /api/motion/seed': [
    async (ctx) => {
      const b = (ctx.body || {}) as Record<string, unknown>;
      if (sha256(str(b.key, 200)) !== SEED_HASH) return error('Not allowed.', 403);
      const items = Array.isArray(b.items) ? b.items.slice(0, 40) : [];
      const out: Record<string, string> = {};
      for (const raw of items) {
        const x = (raw || {}) as Record<string, unknown>;
        const word = cleanWord(x.word);
        const c = str(x.c, 12 * 2 * HAND);
        const d = typeof x.d === 'number' ? x.d : 0;
        if (!word || !validCode(c) || !(d >= 0.3 && d <= 10)) {
          if (word) out[word] = 'invalid';
          continue;
        }
        out[word] = await save(word, d, c, true, 'seed');
      }
      return json({ ok: true, results: out });
    }
  ]
};
