import { useEffect, useRef, useState } from 'react';
import { loadMotions, restPose, signPose, spellPose } from '../lib/signer';
import type { Motion, P2, Pose, SignItem } from '../lib/signer';

/**
 * The digital signer: two animated hands in front of a simple outline of a signer.
 * Words with motion captured signs are signed; every other word is fingerspelled.
 * Hands follow their targets with a spring, so every change of shape and place is smooth.
 */

const VIEW = { x0: -3.3, x1: 3.3, y0: -1.5, y1: 4.3 };
const RATIO = (VIEW.y1 - VIEW.y0) / (VIEW.x1 - VIEW.x0);
const CHAINS = [
  [0, 1, 2, 3, 4],
  [0, 5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
  [0, 17, 18, 19, 20]
];
const KNUCKLES = [5, 9, 13, 17];
const PALM = [0, 1, 5, 9, 13, 17];
const TIPS = [4, 8, 12, 16, 20];
const COLORS = [
  { bone: '#a58bff', palm: 'rgba(142, 107, 255, 0.30)', edge: '#c9b8ff' },
  { bone: '#3fd9cd', palm: 'rgba(4, 187, 177, 0.26)', edge: '#9df3eb' }
];

function reduced(): boolean {
  if (typeof window === 'undefined') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduce';
}

export interface SignerState {
  index: number;
  letter: number;
}

export default function DigitalSigner({
  items,
  playing = true,
  speed = 1,
  loop = false,
  startAt = 0,
  onIndex,
  onDone,
  caption = true,
  label
}: {
  items: SignItem[];
  playing?: boolean;
  speed?: number;
  loop?: boolean;
  startAt?: number;
  onIndex?: (i: number) => void;
  onDone?: () => void;
  caption?: boolean;
  label?: string;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [motions, setMotions] = useState<Record<string, Motion> | null>(null);
  const [view, setView] = useState<SignerState>({ index: startAt, letter: 0 });
  const [finished, setFinished] = useState(false);

  // Live values read by the animation loop without restarting it.
  const live = useRef({ items, playing, speed, loop, onIndex, onDone });
  live.current = { items, playing, speed, loop, onIndex, onDone };
  const clock = useRef({ index: startAt, t: 0, done: false });

  useEffect(() => {
    let on = true;
    loadMotions()
      .then((m) => on && setMotions(m))
      .catch(() => on && setMotions({}));
    return () => {
      on = false;
    };
  }, []);

  // A new list or a new starting point restarts the timeline.
  useEffect(() => {
    clock.current = { index: Math.min(startAt, Math.max(0, items.length - 1)), t: 0, done: false };
    setFinished(false);
    setView({ index: clock.current.index, letter: 0 });
  }, [items, startAt]);

  useEffect(() => {
    if (!motions) return;
    const c = canvas.current;
    const box = wrap.current;
    if (!c || !box) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    let W = 0;
    let H = 0;
    let dpr = 1;
    const size = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = box.clientWidth;
      H = Math.round(W * RATIO);
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
      c.style.height = H + 'px';
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(box);

    const shown: Array<P2[] | null> = [null, null];
    const alpha = [0, 0];
    const trail: P2[] = [];
    let last = performance.now();
    let raf = 0;
    let seen = { index: -1, letter: -1 };
    const calm = reduced();

    const perLetter = () => 0.6 / live.current.speed;
    const itemLength = (it: SignItem) => {
      if (it.kind === 'sign') {
        const m = motions[it.key];
        return m ? m.duration / live.current.speed + 0.35 : 0.5;
      }
      return Math.max(1, it.key.length) * perLetter() + 0.35;
    };

    const target = (now: number): Pose => {
      const { items: list } = live.current;
      const k = clock.current;
      if (!list.length || k.done) return restPose(now / 1000);
      const it = list[Math.min(k.index, list.length - 1)];
      if (it.kind === 'sign') {
        const m = motions[it.key];
        if (!m) return restPose(now / 1000);
        const len = m.duration / live.current.speed;
        return signPose(m, Math.min(1, k.t / len));
      }
      const per = perLetter();
      const li = Math.min(it.key.length - 1, Math.floor(k.t / per));
      const u = Math.min(1, (k.t - li * per) / per);
      const letter = it.key[li] || 'A';
      return spellPose(letter, u, li > 0 && it.key[li - 1] === letter);
    };

    const X = (x: number) => ((x - VIEW.x0) / (VIEW.x1 - VIEW.x0)) * W;
    const Y = (y: number) => ((y - VIEW.y0) / (VIEW.y1 - VIEW.y0)) * H;
    const unit = () => W / (VIEW.x1 - VIEW.x0);

    const drawBody = () => {
      ctx.save();
      ctx.lineWidth = Math.max(1.2, unit() * 0.035);
      ctx.strokeStyle = 'rgba(201, 195, 255, 0.28)';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
      ctx.beginPath();
      ctx.moveTo(X(-2.9), Y(4.4));
      ctx.bezierCurveTo(X(-2.8), Y(2.2), X(-2.2), Y(1.62), X(-0.4), Y(1.5));
      ctx.lineTo(X(-0.27), Y(0.6));
      ctx.lineTo(X(0.27), Y(0.6));
      ctx.lineTo(X(0.4), Y(1.5));
      ctx.bezierCurveTo(X(2.2), Y(1.62), X(2.8), Y(2.2), X(2.9), Y(4.4));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(X(0), Y(0), unit() * 0.5, unit() * 0.64, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.fill();
      ctx.stroke();
      // Eyes and mouth hint at the face, where grammar and emotion show in sign languages.
      ctx.fillStyle = 'rgba(201, 195, 255, 0.45)';
      [-0.17, 0.17].forEach((ex) => {
        ctx.beginPath();
        ctx.arc(X(ex), Y(-0.05), unit() * 0.04, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.beginPath();
      ctx.moveTo(X(-0.12), Y(0.3));
      ctx.quadraticCurveTo(X(0), Y(0.36), X(0.12), Y(0.3));
      ctx.stroke();
      ctx.restore();
    };

    const drawHand = (pts: P2[], k: number, a: number) => {
      if (a < 0.02) return;
      const col = COLORS[k];
      const u = unit();
      const w0 = Math.max(3, u * 0.105);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      PALM.forEach((i, n) => (n ? ctx.lineTo(X(pts[i][0]), Y(pts[i][1])) : ctx.moveTo(X(pts[i][0]), Y(pts[i][1]))));
      ctx.closePath();
      ctx.fillStyle = col.palm;
      ctx.fill();
      // Outline pass gives the fingers depth against the stage.
      for (const pass of [0, 1]) {
        CHAINS.forEach((chain) => {
          for (let j = 0; j < chain.length - 1; j++) {
            const p = pts[chain[j]];
            const q = pts[chain[j + 1]];
            const taper = 1 - Math.max(0, j - (chain[0] === 0 ? 1 : 0)) * 0.13;
            ctx.lineWidth = w0 * taper + (pass ? 0 : Math.max(2, w0 * 0.34));
            ctx.strokeStyle = pass ? col.bone : 'rgba(6, 9, 34, 0.92)';
            ctx.beginPath();
            ctx.moveTo(X(p[0]), Y(p[1]));
            ctx.lineTo(X(q[0]), Y(q[1]));
            ctx.stroke();
          }
        });
      }
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      KNUCKLES.concat([2, 3, 6, 7, 10, 11, 14, 15, 18, 19]).forEach((i) => {
        ctx.beginPath();
        ctx.arc(X(pts[i][0]), Y(pts[i][1]), w0 * 0.22, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = col.edge;
      TIPS.forEach((i) => {
        ctx.beginPath();
        ctx.arc(X(pts[i][0]), Y(pts[i][1]), w0 * 0.42, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = '#ffb020';
      ctx.beginPath();
      ctx.arc(X(pts[0][0]), Y(pts[0][1]), w0 * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const L = live.current;
      const k = clock.current;

      // Advance the timeline.
      if (L.playing && L.items.length && !k.done) {
        k.t += dt;
        const it = L.items[Math.min(k.index, L.items.length - 1)];
        if (k.t >= itemLength(it)) {
          if (k.index + 1 < L.items.length) {
            k.index += 1;
            k.t = 0;
          } else if (L.loop) {
            k.index = 0;
            k.t = -0.6;
          } else {
            k.done = true;
            setFinished(true);
            if (L.onDone) L.onDone();
          }
        }
      }
      const it = L.items[Math.min(k.index, Math.max(0, L.items.length - 1))];
      const letter = it && it.kind === 'spell' ? Math.max(0, Math.min(it.key.length - 1, Math.floor(Math.max(0, k.t) / perLetter()))) : 0;
      if (k.index !== seen.index || letter !== seen.letter) {
        if (k.index !== seen.index && L.onIndex) L.onIndex(k.index);
        seen = { index: k.index, letter };
        setView(seen);
      }

      // Hands spring toward their targets.
      const goal = target(now);
      const follow = 1 - Math.exp(-dt * (calm ? 40 : 20));
      for (let h = 0; h < 2; h++) {
        const g = goal[h];
        const s = shown[h];
        if (g) {
          if (!s || alpha[h] < 0.05) shown[h] = g.map((p) => [p[0], p[1] + 0.5] as P2);
          const cur = shown[h]!;
          shown[h] = cur.map((p, i) => [p[0] + (g[i][0] - p[0]) * follow, p[1] + (g[i][1] - p[1]) * follow] as P2);
          alpha[h] += (1 - alpha[h]) * follow;
        } else if (s) {
          shown[h] = s.map((p) => [p[0], p[1] + dt * 0.8] as P2);
          alpha[h] += (0 - alpha[h]) * follow * 1.4;
        }
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      drawBody();
      if (!calm && shown[0] && alpha[0] > 0.3) {
        const tip = shown[0][8];
        const prev = trail[trail.length - 1];
        if (prev && Math.hypot(tip[0] - prev[0], tip[1] - prev[1]) > 0.35) trail.length = 0;
        trail.push(tip);
        if (trail.length > 16) trail.shift();
        ctx.save();
        ctx.lineCap = 'round';
        for (let i = 1; i < trail.length; i++) {
          ctx.strokeStyle = 'rgba(255, 176, 32, ' + ((i / trail.length) * 0.45).toFixed(3) + ')';
          ctx.lineWidth = Math.max(1.5, unit() * 0.04) * (i / trail.length);
          ctx.beginPath();
          ctx.moveTo(X(trail[i - 1][0]), Y(trail[i - 1][1]));
          ctx.lineTo(X(trail[i][0]), Y(trail[i][1]));
          ctx.stroke();
        }
        ctx.restore();
      }
      if (shown[1]) drawHand(shown[1], 1, alpha[1]);
      if (shown[0]) drawHand(shown[0], 0, alpha[0]);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [motions]);

  const cur = items[Math.min(view.index, Math.max(0, items.length - 1))];
  const aria = label || (cur ? (cur.kind === 'sign' ? 'Digital hands signing ' : 'Digital hand fingerspelling ') + cur.text : 'Digital signer, resting');

  return (
    <div className="dsigner" ref={wrap}>
      <canvas ref={canvas} role="img" aria-label={aria} />
      {!motions && <div className="dsigner-wait skel" aria-hidden="true" />}
      {caption && cur && (
        <div className="dsigner-cap" aria-live="polite">
          <span className="dsigner-word">{cur.text.toUpperCase()}</span>
          {cur.kind === 'spell' ? (
            <span className="dsigner-letters" aria-hidden="true">
              {cur.key.split('').map((l, i) => (
                <i key={i} className={i === view.letter && !finished ? 'on' : i < view.letter ? 'past' : ''}>{l}</i>
              ))}
            </span>
          ) : (
            <span className="dsigner-mode">Signed</span>
          )}
        </div>
      )}
    </div>
  );
}
