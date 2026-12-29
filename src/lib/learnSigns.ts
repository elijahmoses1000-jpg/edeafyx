// Gets every word of a sentence ready for the digital signer.
// Order: signs already on this device, then signs other learners captured (shared on the server),
// then new signs captured on this device from public ASL dictionary videos.
import { api } from '@appdeploy/client';
import { addMotion, hasMotion, loadMotions, motionFor, SKIP } from './signer';
import { loadSigns, lookup, sourcesFor } from './signs';
import { captureMotion } from './motionCapture';

// Hosts whose videos can be read in the browser to capture hand motion.
const LEARNABLE = ['Spread The Sign', 'ASL Deafined'];
const failed = new Set<string>();
const checked = new Set<string>();

export interface LearnProgress {
  total: number;
  done: number;
  word: string;
  learned: number;
}

function learnUrls(word: string): string[] {
  return sourcesFor(word)
    .filter((s) => s.kind === 'video' && LEARNABLE.includes(s.site))
    .map((s) => s.url)
    .slice(0, 2);
}

/** Dictionary words in a sentence that the signer cannot perform yet but could learn. */
export function learnableWords(sentence: string): string[] {
  const words = sentence
    .toLowerCase()
    .replace(/[^a-z' ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !SKIP.has(w));
  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const pair = i + 1 < words.length ? lookup(words[i] + ' ' + words[i + 1]) : null;
    const key = pair && learnUrls(pair).length ? pair : lookup(words[i]);
    if (pair && key === pair) i += 1;
    if (!key || motionFor(key) || failed.has(key) || out.includes(key)) continue;
    if (learnUrls(key).length) out.push(key);
  }
  return out;
}

/** Loads shared signs from the server for these words. Returns the words still missing. */
async function fetchShared(words: string[]): Promise<string[]> {
  const ask = words.filter((w) => !checked.has(w));
  if (ask.length) {
    try {
      const { data } = await api.get('/api/motion?w=' + encodeURIComponent(ask.join(',')));
      const found = (data && data.motions) || {};
      Object.keys(found).forEach((w) => addMotion(w, found[w]));
    } catch {
      /* offline: capture locally instead */
    }
    ask.forEach((w) => checked.add(w));
  }
  return words.filter((w) => !hasMotion(w));
}

/**
 * Prepares a sentence. New signs are captured one at a time, up to `max`, and shared
 * with everyone when the learner is signed in. `stop()` returning true ends early;
 * any word not ready by then is fingerspelled.
 */
export async function prepareSigns(
  sentence: string,
  opts: { signedIn: boolean; max?: number; onProgress?: (p: LearnProgress) => void; stop?: () => boolean }
): Promise<{ learned: number; missing: number; added: number }> {
  await Promise.all([loadMotions(), loadSigns()]);
  const wanted = learnableWords(sentence);
  if (!wanted.length) return { learned: 0, missing: 0, added: 0 };
  const stillMissing = await fetchShared(wanted);
  const shared = wanted.length - stillMissing.length;
  const missing = stillMissing.slice(0, opts.max ?? 8);
  let learned = 0;
  for (let i = 0; i < missing.length; i++) {
    if (opts.stop && opts.stop()) break;
    const word = missing[i];
    if (opts.onProgress) opts.onProgress({ total: missing.length, done: i, word, learned });
    let got: { d: number; c: string } | null = null;
    for (const url of learnUrls(word)) {
      try {
        got = await captureMotion(url);
      } catch {
        got = null;
      }
      if (got) break;
    }
    if (got && addMotion(word, got)) {
      learned += 1;
      if (opts.signedIn) api.post('/api/motion', { word, d: got.d, c: got.c }).catch(() => undefined);
    } else {
      failed.add(word);
    }
  }
  if (opts.onProgress) opts.onProgress({ total: missing.length, done: missing.length, word: '', learned });
  return { learned, missing: missing.length - learned, added: shared + learned };
}
