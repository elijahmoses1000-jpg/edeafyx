// Captures a sign's hand motion from a public ASL dictionary video, on this device.
// The video is only read to find hand and face positions; it is never shown or stored.
// The result uses the same 12 keyframe code as the built in signs, so the digital signer can perform it.

const TASKS = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const HAND_MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const FACE_MODEL = 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';
const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const K = 12;
const FPS = 10;

type V2 = [number, number];
type HandPts = V2[];

interface Detectors {
  hand: { detect(img: HTMLCanvasElement): { landmarks: { x: number; y: number }[][] } };
  face: { detect(img: HTMLCanvasElement): { detections: { boundingBox?: { originX: number; originY: number; width: number; height: number } }[] } };
}

let loading: Promise<Detectors> | null = null;

function loadDetectors(): Promise<Detectors> {
  if (loading) return loading;
  loading = (async () => {
    const vision = await import(/* @vite-ignore */ TASKS + '/vision_bundle.mjs');
    const fileset = await vision.FilesetResolver.forVisionTasks(TASKS + '/wasm');
    const hand = async (delegate: 'GPU' | 'CPU') =>
      vision.HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: HAND_MODEL, delegate },
        runningMode: 'IMAGE',
        numHands: 2,
        minHandDetectionConfidence: 0.4,
        minHandPresenceConfidence: 0.4
      });
    let h;
    try {
      h = await hand('GPU');
    } catch {
      h = await hand('CPU');
    }
    const f = await vision.FaceDetector.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: FACE_MODEL, delegate: 'CPU' },
      runningMode: 'IMAGE'
    });
    return { hand: h, face: f } as Detectors;
  })();
  loading.catch(() => {
    loading = null;
  });
  return loading;
}

function median(list: number[]): number {
  const s = list.slice().sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

const dist = (a: V2, b: V2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function quant(v: number, lo: number, hi: number, bits: number): number {
  const n = 2 ** bits - 1;
  return Math.round(((Math.min(Math.max(v, lo), hi) - lo) / (hi - lo)) * n);
}
const one = (v: number) => ALPHA[quant(v, -1.8, 1.8, 6)];
const two = (v: number, lo: number, hi: number) => {
  const k = quant(v, lo, hi, 12);
  return ALPHA[k >> 6] + ALPHA[k & 63];
};

/** Turns per frame hand lists (face centred, face width units) into the 12 keyframe motion code. */
export function encodeMotion(frames: HandPts[][], fps = FPS): { d: number; c: string } | null {
  const n = frames.length;
  if (n < 4) return null;
  const tr: Array<Array<HandPts | null>> = [new Array(n).fill(null), new Array(n).fill(null)];
  const prev: Array<V2 | null> = [null, null];
  for (let i = 0; i < n; i++) {
    const hs = frames[i];
    if (hs.length >= 2) {
      let [a, b] = hs;
      if (prev[0] && prev[1]) {
        const c1 = dist(a[0], prev[0]) + dist(b[0], prev[1]);
        const c2 = dist(a[0], prev[1]) + dist(b[0], prev[0]);
        if (c2 < c1) [a, b] = [b, a];
      } else if (a[0][0] > b[0][0]) [a, b] = [b, a];
      tr[0][i] = a;
      tr[1][i] = b;
    } else if (hs.length === 1) {
      const h = hs[0];
      let k: number;
      if (!prev[0] && !prev[1]) k = h[0][0] < 0.3 ? 0 : 1;
      else {
        const d0 = prev[0] ? dist(h[0], prev[0]) : Infinity;
        const d1 = prev[1] ? dist(h[0], prev[1]) : Infinity;
        k = d0 <= d1 ? 0 : 1;
      }
      tr[k][i] = h;
    }
    for (let k = 0; k < 2; k++) if (tr[k][i]) prev[k] = tr[k][i]![0];
  }
  // Fill short gaps, then smooth with a three frame window.
  for (let k = 0; k < 2; k++) {
    const t = tr[k];
    const idx = t.map((h, i) => (h ? i : -1)).filter((i) => i >= 0);
    for (let j = 0; j + 1 < idx.length; j++) {
      const a = idx[j];
      const b = idx[j + 1];
      if (b - a > 1 && b - a <= 6) {
        for (let x = a + 1; x < b; x++) {
          const u = (x - a) / (b - a);
          t[x] = t[a]!.map((p, q) => [p[0] + (t[b]![q][0] - p[0]) * u, p[1] + (t[b]![q][1] - p[1]) * u] as V2);
        }
      }
    }
    tr[k] = t.map((h, i) => {
      if (!h) return null;
      const win = [t[i - 1], h, t[i + 1]].filter(Boolean) as HandPts[];
      return h.map((_, q) => [win.reduce((s, w) => s + w[q][0], 0) / win.length, win.reduce((s, w) => s + w[q][1], 0) / win.length] as V2);
    });
  }
  const act = [];
  for (let i = 0; i < n; i++) if (tr[0][i] || tr[1][i]) act.push(i);
  if (act.length < Math.max(4, n * 0.25)) return null;
  const s = act[0];
  const e = act[act.length - 1];
  if (e - s < 3) return null;
  const seq: Array<[HandPts | null, HandPts | null]> = [];
  for (let j = 0; j < K; j++) {
    const i = Math.round(s + ((e - s) * j) / (K - 1));
    seq.push([tr[0][i], tr[1][i]]);
  }
  const last: Array<V2 | null> = [null, null];
  seq.forEach((f) => {
    const pres = f.filter(Boolean) as HandPts[];
    if (pres.length === 2 && last[0] && last[1]) {
      const c1 = dist(f[0]![0], last[0]) + dist(f[1]![0], last[1]);
      const c2 = dist(f[0]![0], last[1]) + dist(f[1]![0], last[0]);
      if (c2 < c1) [f[0], f[1]] = [f[1], f[0]];
    } else if (pres.length === 1 && last[0] && last[1]) {
      const h = pres[0];
      const k = dist(h[0], last[0]) <= dist(h[0], last[1]) ? 0 : 1;
      f[0] = k === 0 ? h : null;
      f[1] = k === 1 ? h : null;
    }
    for (let k = 0; k < 2; k++) if (f[k]) last[k] = f[k]![0];
  });
  // The dominant hand is the one further to the viewer's left.
  const mean = (k: number) => {
    const xs = seq.filter((f) => f[k]).map((f) => f[k]![0][0]);
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
  };
  const cnt = [0, 1].map((k) => seq.filter((f) => f[k]).length);
  const flip = (cnt[0] && cnt[1] && mean(1) < mean(0)) || (!cnt[0] && cnt[1]);
  const ordered = flip ? seq.map((f) => [f[1], f[0]] as [HandPts | null, HandPts | null]) : seq;
  let code = '';
  ordered.forEach((f) => {
    for (let k = 0; k < 2; k++) {
      const h = f[k];
      if (!h) {
        code += '~';
        continue;
      }
      const [wx, wy] = h[0];
      code += two(wx, -4, 4) + two(wy, -2, 6);
      for (let q = 1; q < 21; q++) code += one(h[q][0] - wx) + one(h[q][1] - wy);
    }
  });
  const hands = ordered.reduce((sum, f) => sum + (f[0] ? 1 : 0) + (f[1] ? 1 : 0), 0);
  if (hands < 6) return null;
  return { d: Math.round(((e - s) / fps) * 100) / 100, c: code };
}

function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = window.setTimeout(() => reject(new Error(what + ' timed out')), ms);
    p.then(
      (v) => {
        window.clearTimeout(t);
        resolve(v);
      },
      (e) => {
        window.clearTimeout(t);
        reject(e);
      }
    );
  });
}

/** Reads one dictionary video and returns the motion code, or null when the hands cannot be followed. */
export async function captureMotion(url: string): Promise<{ d: number; c: string } | null> {
  const det = await withTimeout(loadDetectors(), 45000, 'Hand tracker');
  const res = await withTimeout(fetch(url, { mode: 'cors' }), 15000, 'Video');
  if (!res.ok) return null;
  const blob = await res.blob();
  if (!blob.type.startsWith('video') && blob.size < 2000) return null;
  const src = URL.createObjectURL(blob);
  const v = document.createElement('video');
  v.muted = true;
  v.playsInline = true;
  v.preload = 'auto';
  v.src = src;
  try {
    await withTimeout(
      new Promise<void>((resolve, reject) => {
        v.onloadeddata = () => resolve();
        v.onerror = () => reject(new Error('Video could not be read'));
      }),
      15000,
      'Video'
    );
    const duration = Math.min(8, v.duration || 0);
    if (!duration || !v.videoWidth) return null;
    const scale = Math.min(1, 640 / v.videoWidth);
    const cv = document.createElement('canvas');
    cv.width = Math.round(v.videoWidth * scale);
    cv.height = Math.round(v.videoHeight * scale);
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    const raw: Array<Array<V2[]>> = [];
    const faces: Array<[number, number, number]> = [];
    let i = 0;
    for (let t = 0.02; t < duration; t += 1 / FPS) {
      v.currentTime = t;
      await withTimeout(new Promise<void>((resolve) => (v.onseeked = () => resolve())), 5000, 'Seek');
      ctx.drawImage(v, 0, 0, cv.width, cv.height);
      const r = det.hand.detect(cv);
      raw.push((r.landmarks || []).slice(0, 2).map((lm) => lm.map((p) => [p.x * cv.width, p.y * cv.height] as V2)));
      if (i % 3 === 0) {
        const f = det.face.detect(cv).detections[0];
        const bb = f && f.boundingBox;
        if (bb && bb.width > 8) faces.push([bb.originX + bb.width / 2, bb.originY + bb.height / 2, bb.width]);
      }
      i += 1;
    }
    if (faces.length < 2) return null;
    const fx = median(faces.map((f) => f[0]));
    const fy = median(faces.map((f) => f[1]));
    const fw = median(faces.map((f) => f[2]));
    const frames = raw.map((hs) => hs.map((h) => h.map((p) => [(p[0] - fx) / fw, (p[1] - fy) / fw] as V2)));
    return encodeMotion(frames, FPS);
  } finally {
    URL.revokeObjectURL(src);
    v.removeAttribute('src');
  }
}
