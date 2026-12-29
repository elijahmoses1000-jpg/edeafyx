// Hand tracking and fingerspelling recognition that runs fully on the device.
// MediaPipe finds 21 hand landmarks per frame; a small network trained on
// 12,458 labelled landmark samples turns them into one of 24 static ASL letters.
import model from '../data/letters-model.json';

const TASKS = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const HAND_MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export interface Point {
  x: number;
  y: number;
}

export interface HandLandmarker {
  detectForVideo(video: HTMLVideoElement, ts: number): { landmarks: { x: number; y: number; z: number }[][] };
  close(): void;
}

let loading: Promise<HandLandmarker> | null = null;

export function loadHandLandmarker(): Promise<HandLandmarker> {
  if (loading) return loading;
  loading = (async () => {
    const url = TASKS + '/vision_bundle.mjs';
    const vision = await import(/* @vite-ignore */ url);
    const fileset = await vision.FilesetResolver.forVisionTasks(TASKS + '/wasm');
    const make = (delegate: 'GPU' | 'CPU') =>
      vision.HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: HAND_MODEL, delegate },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.5,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5
      });
    try {
      return (await make('GPU')) as HandLandmarker;
    } catch {
      return (await make('CPU')) as HandLandmarker;
    }
  })();
  loading.catch(() => {
    loading = null;
  });
  return loading;
}

const M = model as { classes: string[]; W1: number[][]; b1: number[]; W2: number[][]; b2: number[] };

/** Wrist at the origin, scaled by the wrist to middle knuckle distance. */
export function normalize(points: Point[]): Point[] {
  const w = points[0];
  const m = points[9];
  const scale = Math.hypot(m.x - w.x, m.y - w.y) || 1;
  return points.map((p) => ({ x: (p.x - w.x) / scale, y: (p.y - w.y) / scale }));
}

export interface Guess {
  letter: string;
  confidence: number;
  ranked: { letter: string; p: number }[];
}

export function classify(pixels: Point[]): Guess {
  const n = normalize(pixels);
  const x: number[] = [];
  n.forEach((p) => x.push(p.x, p.y));
  const hidden = M.b1.map((b, j) => {
    let s = b;
    for (let i = 0; i < x.length; i++) s += x[i] * M.W1[i][j];
    return s > 0 ? s : 0;
  });
  const logits = M.b2.map((b, k) => {
    let s = b;
    for (let j = 0; j < hidden.length; j++) s += hidden[j] * M.W2[j][k];
    return s;
  });
  const max = Math.max(...logits);
  const exps = logits.map((l) => Math.exp(l - max));
  const sum = exps.reduce((a, b) => a + b, 0);
  const ranked = exps
    .map((e, k) => ({ letter: M.classes[k].toUpperCase(), p: e / sum }))
    .sort((a, b) => b.p - a.p);
  return { letter: ranked[0].letter, confidence: ranked[0].p, ranked: ranked.slice(0, 3) };
}

export const RECOGNISED = M.classes.map((c) => c.toUpperCase());

export const HAND_EDGES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]
];

/**
 * Turns a stream of per frame guesses into committed letters.
 * A letter counts once it leads most of the recent frames with good confidence.
 */
export class LetterStabilizer {
  private recent: string[] = [];
  private lastCommitted = '';
  private since = 0;
  private candidate = '';

  push(guess: Guess | null, now: number, holdMs = 650): string | null {
    if (!guess || guess.confidence < 0.6) {
      this.recent.push('');
    } else {
      this.recent.push(guess.letter);
    }
    if (this.recent.length > 8) this.recent.shift();
    const counts: Record<string, number> = {};
    this.recent.forEach((l) => l && (counts[l] = (counts[l] || 0) + 1));
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    if (!top || top[1] < 6) {
      if (!guess) this.lastCommitted = '';
      this.candidate = '';
      return null;
    }
    const letter = top[0];
    if (letter !== this.candidate) {
      this.candidate = letter;
      this.since = now;
      return null;
    }
    if (now - this.since >= holdMs && letter !== this.lastCommitted) {
      this.lastCommitted = letter;
      return letter;
    }
    return null;
  }

  /** Lets the same letter count again, for double letters such as the two Ls in HELLO. */
  release() {
    this.lastCommitted = '';
    this.recent = [];
    this.candidate = '';
  }
}
