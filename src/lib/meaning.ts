/*
 * Compares a practice sentence with what IRIS 5 understood.
 * It checks meaning words only. ASL has its own grammar, so small English words and word
 * order are not scored.
 */

const SMALL = new Set('a an the is am are was were be been do does did to of in on at for and or it its this that my your i you we me us he she they will would can please with from have has had there'.split(' '));
const SAME: string[][] = [
  ['hello', 'hi', 'hey'], ['thanks', 'thank'], ['doctor', 'physician'], ['hurt', 'ache', 'pain', 'sore'], ['mom', 'mother'], ['dad', 'father'], ['begin', 'start'], ['finish', 'end', 'done'],
  ['job', 'work'], ['big', 'large'], ['happy', 'glad'], ['help', 'assist'], ['toilet', 'bathroom', 'restroom'], ['meet', 'meeting'], ['bye', 'goodbye'], ['repeat', 'again'], ['sick', 'ill'], ['phone', 'telephone']
];
const GROUP = new Map<string, string>();
SAME.forEach((g) => g.forEach((w) => GROUP.set(w, g[0])));

function root(w: string): string {
  if (GROUP.has(w)) return GROUP.get(w)!;
  let r = w;
  if (r.length > 4) r = r.replace(/(ing|ed|es|s)$/, '');
  else if (r.length > 3) r = r.replace(/s$/, '');
  return GROUP.get(r) || r;
}

const words = (t: string) => t.toLowerCase().replace(/[^a-z0-9' ]/g, ' ').replace(/'/g, '').split(/\s+/).filter(Boolean);

export interface Check {
  words: { text: string; ok: boolean }[];
  score: number;
}

export function compareMeaning(target: string, heard: string): Check {
  const got = new Set(words(heard).map(root));
  const want = words(target).filter((w) => !SMALL.has(w));
  const list = want.map((w) => ({ text: w, ok: got.has(root(w)) }));
  const right = list.filter((x) => x.ok).length;
  return { words: list, score: list.length ? Math.round((right / list.length) * 100) : 0 };
}
