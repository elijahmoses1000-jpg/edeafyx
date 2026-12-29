// Data and pose maths for the digital signer.
// World units are face widths, with the origin at the centre of the signer's face and y pointing down.
// The viewer faces the signer, so the signer's right (dominant) hand appears on the left.
import shapes from '../data/handshapes.json';
import { lookup } from './signs';

export type P2 = [number, number];
export type Hand = P2[]; // 21 landmarks in MediaPipe order
export type Pose = [Hand | null, Hand | null]; // [dominant, other]

const SHAPES = shapes as Record<string, P2[]>;
const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const IDX: Record<string, number> = {};
ALPHA.split('').forEach((c, i) => (IDX[c] = i));

export interface Motion {
  duration: number; // seconds of real signing
  frames: Pose[];
}

let motions: Record<string, Motion> | null = null;
let loading: Promise<Record<string, Motion>> | null = null;

function decode(code: string): Pose[] {
  const out: Pose[] = [];
  let i = 0;
  const two = (a: string, b: string, lo: number, hi: number) => (((IDX[a] << 6) | IDX[b]) / 4095) * (hi - lo) + lo;
  while (i < code.length) {
    const f: Pose = [null, null];
    for (let k = 0; k < 2; k++) {
      if (code[i] === '~') {
        i += 1;
        continue;
      }
      const wx = two(code[i], code[i + 1], -4, 4);
      const wy = two(code[i + 2], code[i + 3], -2, 6);
      i += 4;
      const hand: Hand = [[wx, wy]];
      for (let j = 0; j < 20; j++) {
        const x = (IDX[code[i + j * 2]] / 63) * 3.6 - 1.8;
        const y = (IDX[code[i + j * 2 + 1]] / 63) * 3.6 - 1.8;
        hand.push([wx + x, wy + y]);
      }
      i += 40;
      f[k] = hand;
    }
    out.push(f);
  }
  return out;
}

/** Loads the motion captured word signs once. */
export function loadMotions(): Promise<Record<string, Motion>> {
  if (motions) return Promise.resolve(motions);
  if (!loading) {
    loading = import('../data/motion.json').then((m) => {
      const raw = m.default as Record<string, { d: number; c: string }>;
      const out: Record<string, Motion> = {};
      Object.keys(raw).forEach((w) => (out[w] = { duration: Math.max(0.8, raw[w].d), frames: decode(raw[w].c) }));
      motions = out;
      return out;
    });
    loading.catch(() => {
      loading = null;
    });
  }
  return loading;
}

const ALIASES: Record<string, string> = {
  thank: 'thanks',
  'thank you': 'thanks',
  okay: 'ok',
  hi: 'hello',
  me: 'i',
  mine: 'my',
  yours: 'your',
  sad: 'sorry',
  reading: 'read',
  playing: 'play',
  running: 'run',
  helping: 'help',
  talk: 'speak',
  speaking: 'speak',
  names: 'name',
  books: 'book',
  cars: 'car',
  days: 'day',
  years: 'year',
  months: 'month',
  pictures: 'picture',
  photo: 'picture',
  numbers: 'number',
  loved: 'love',
  hated: 'hate',
  met: 'meet',
  took: 'take',
  forgot: 'forget',
  understood: 'understand',
  enjoyed: 'enjoy',
  soccer: 'football'
};

/** Adds a sign captured on this device or shared by another learner. */
export function addMotion(word: string, raw: { d: number; c: string }): boolean {
  if (!motions || !raw || !raw.c) return false;
  try {
    const frames = decode(raw.c);
    if (frames.length !== 12) return false;
    motions[word] = { duration: Math.max(0.8, Math.min(6, raw.d || 1.5)), frames };
    return true;
  } catch {
    return false;
  }
}

export function hasMotion(word: string): boolean {
  return !!motions && !!motions[word];
}

export function motionCount(): number {
  return motions ? Object.keys(motions).length : 0;
}

/** The sign for a word the digital signer can perform, trying aliases and dictionary word forms. */
export function motionFor(word: string): string | null {
  if (!motions) return null;
  const w = word.toLowerCase().replace(/[^a-z' ]/g, '').trim();
  if (!w) return null;
  if (motions[w]) return w;
  const a = ALIASES[w];
  if (a && motions[a]) return a;
  const base = lookup(w);
  if (base && motions[base]) return base;
  return null;
}

/** Small English words that ASL usually leaves out. */
export const SKIP = new Set(['a', 'an', 'the', 'is', 'are', 'am', 'was', 'were', 'be', 'been', 'being', 'of']);

export function motionWords(): string[] {
  return motions ? Object.keys(motions).sort() : [];
}

export interface SignItem {
  text: string;
  kind: 'sign' | 'spell';
  key: string; // motion key or letters
}

/** Turns a sentence into items the digital signer can perform. */
export function planSigns(sentence: string): SignItem[] {
  const words = sentence
    .replace(/[^A-Za-z' ]/g, ' ')
    .replace(/'/g, '')
    .split(/\s+/)
    .filter(Boolean);
  const kept = words.filter((w) => !SKIP.has(w.toLowerCase()));
  if (kept.length) words.splice(0, words.length, ...kept);
  const out: SignItem[] = [];
  for (let i = 0; i < words.length && out.length < 40; i++) {
    const pair = i + 1 < words.length ? motionFor(words[i] + ' ' + words[i + 1]) : null;
    if (pair) {
      out.push({ text: words[i] + ' ' + words[i + 1], kind: 'sign', key: pair });
      i += 1;
      continue;
    }
    const m = motionFor(words[i]);
    if (m) out.push({ text: words[i], kind: 'sign', key: m });
    else out.push({ text: words[i], kind: 'spell', key: words[i].toUpperCase().replace(/[^A-Z]/g, '') });
  }
  return out.filter((x) => x.key);
}

/* Poses ----------------------------------------------------------------- */

const SPELL_AT: P2 = [-1.25, 1.55];
const SPELL_SCALE = 0.78;
const REST_DOM: P2 = [-0.85, 3.7];

function shape(letter: string): P2[] {
  const k = letter.toLowerCase();
  const base = k === 'j' ? 'i' : k === 'z' ? 'd' : k;
  return SHAPES[base] || SHAPES.a;
}

function place(pts: P2[], at: P2, scale: number, dx = 0, dy = 0): Hand {
  return pts.map((p) => [at[0] + dx + p[0] * scale, at[1] + dy + p[1] * scale] as P2);
}

/** Hand pose for a fingerspelled letter. t runs 0 to 1 over the letter; used for J, Z and doubled letters. */
export function spellPose(letter: string, t: number, doubled: boolean): Pose {
  let dx = 0;
  let dy = 0;
  const k = letter.toUpperCase();
  if (k === 'J') {
    // Little finger draws a hook: down, then curve toward the signer's body.
    const a = Math.min(1, t * 1.4);
    dy = 0.45 * Math.sin((a * Math.PI) / 2);
    dx = 0.35 * Math.max(0, a - 0.5) * 2;
  } else if (k === 'Z') {
    const a = Math.min(1, t * 1.3);
    const pts: P2[] = [[0, 0], [-0.55, 0], [0, 0.45], [-0.55, 0.45]];
    const seg = Math.min(2, Math.floor(a * 3));
    const u = a * 3 - seg;
    dx = pts[seg][0] + (pts[seg + 1][0] - pts[seg][0]) * u + 0.27;
    dy = pts[seg][1] + (pts[seg + 1][1] - pts[seg][1]) * u - 0.22;
  } else if (doubled) {
    dx = 0.22 * Math.sin(Math.min(1, t * 2) * Math.PI) * -1;
  }
  return [place(shape(k), SPELL_AT, SPELL_SCALE, dx, dy), null];
}

export function restPose(t: number): Pose {
  const sway = Math.sin(t * 1.3) * 0.03;
  return [place(shape('b'), REST_DOM, 0.6, sway, Math.cos(t * 1.1) * 0.02), null];
}

function catmull(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

/** Pose of a motion captured sign at progress t from 0 to 1, with smooth curves through the keyframes. */
export function signPose(m: Motion, t: number): Pose {
  const n = m.frames.length;
  const x = Math.max(0, Math.min(1, t)) * (n - 1);
  const i = Math.min(n - 2, Math.floor(x));
  const u = x - i;
  const out: Pose = [null, null];
  for (let k = 0; k < 2; k++) {
    const a = m.frames[i][k];
    const b = m.frames[i + 1][k];
    if (!a && !b) continue;
    if (!a || !b) {
      out[k] = u < 0.5 ? a : b;
      continue;
    }
    const p0 = m.frames[Math.max(0, i - 1)][k] || a;
    const p3 = m.frames[Math.min(n - 1, i + 2)][k] || b;
    out[k] = a.map((_, j) => [catmull(p0[j][0], a[j][0], b[j][0], p3[j][0], u), catmull(p0[j][1], a[j][1], b[j][1], p3[j][1], u)] as P2);
  }
  return out;
}
