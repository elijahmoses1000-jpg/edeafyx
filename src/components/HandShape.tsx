import { useEffect, useRef, useState } from 'react';
import shapes from '../data/handshapes.json';

type Pt = [number, number];
const SHAPES = shapes as Record<string, Pt[]>;

// J and Z move through the air. We draw their starting handshape and a motion path.
const BASE: Record<string, string> = { j: 'i', z: 'd' };

export function shapeFor(letter: string): Pt[] | null {
  const k = letter.toLowerCase();
  return SHAPES[BASE[k] || k] || null;
}

const all = Object.values(SHAPES).flat();
const minX = Math.min(...all.map((p) => p[0])) - 0.35;
const maxX = Math.max(...all.map((p) => p[0])) + 0.35;
const minY = Math.min(...all.map((p) => p[1])) - 0.35;
const maxY = Math.max(...all.map((p) => p[1])) + 0.35;
const W = maxX - minX;
const H = maxY - minY;

const FINGERS: { idx: number[]; color: string; name: string }[] = [
  { idx: [0, 1, 2, 3, 4], color: '#04bbb1', name: 'thumb' },
  { idx: [5, 6, 7, 8], color: '#6029f5', name: 'index' },
  { idx: [9, 10, 11, 12], color: '#7446ff', name: 'middle' },
  { idx: [13, 14, 15, 16], color: '#8e6bff', name: 'ring' },
  { idx: [17, 18, 19, 20], color: '#ab90ff', name: 'little' }
];
const PALM = [0, 1, 5, 9, 13, 17];

function reduced(): boolean {
  if (typeof window === 'undefined') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduce';
}

export default function HandShape({ letter, size = 180, label, dark = false }: { letter: string; size?: number; label?: string; dark?: boolean }) {
  const target = shapeFor(letter);
  const [pts, setPts] = useState<Pt[] | null>(target);
  const cur = useRef<Pt[] | null>(target);

  useEffect(() => {
    if (!target) return;
    const from = cur.current;
    if (!from || reduced()) {
      cur.current = target;
      setPts(target);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const dur = 280;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      const next = target.map((p, i) => [from[i][0] + (p[0] - from[i][0]) * e, from[i][1] + (p[1] - from[i][1]) * e] as Pt);
      cur.current = next;
      setPts(next);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [letter]); // eslint-disable-line react-hooks/exhaustive-deps

  const up = letter.toUpperCase();
  if (!pts) {
    return (
      <div style={{ width: size, height: size * (H / W) }} className="grid place-items-center muted" role="img" aria-label={'No handshape for ' + up}>
        {up}
      </div>
    );
  }
  const X = (p: Pt) => p[0] - minX;
  const Y = (p: Pt) => p[1] - minY;
  const stroke = 0.16;
  const k = letter.toLowerCase();
  return (
    <svg
      viewBox={'0 0 ' + W.toFixed(2) + ' ' + H.toFixed(2)}
      width={size}
      height={(size * H) / W}
      role="img"
      aria-label={label || 'Handshape for the letter ' + up}
      style={{ overflow: 'visible' }}
    >
      <polygon
        points={PALM.map((i) => X(pts[i]).toFixed(3) + ',' + Y(pts[i]).toFixed(3)).join(' ')}
        fill={dark ? 'rgba(124, 242, 232, 0.14)' : 'rgba(96, 41, 245, 0.10)'}
        stroke="none"
      />
      {FINGERS.map((f) => (
        <polyline
          key={f.name}
          points={f.idx.map((i) => X(pts[i]).toFixed(3) + ',' + Y(pts[i]).toFixed(3)).join(' ')}
          fill="none"
          stroke={f.color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      <polyline points={[0, 17].map((i) => X(pts[i]).toFixed(3) + ',' + Y(pts[i]).toFixed(3)).join(' ')} fill="none" stroke={dark ? '#7cf2e8' : '#b9a3ff'} strokeWidth={stroke * 0.7} strokeLinecap="round" />
      {pts.map((p, i) => (
        <circle key={i} cx={X(p)} cy={Y(p)} r={i === 0 ? 0.14 : [4, 8, 12, 16, 20].includes(i) ? 0.12 : 0.085} fill={dark ? '#0a0f33' : '#ffffff'} stroke={i === 0 ? (dark ? '#7cf2e8' : '#0a0f33') : FINGERS.find((f) => f.idx.includes(i))!.color} strokeWidth={0.06} />
      ))}
      {k === 'j' && (
        <path d={'M ' + X(pts[20]).toFixed(2) + ' ' + Y(pts[20]).toFixed(2) + ' q 0 1.1 -0.9 1.1'} fill="none" stroke={dark ? '#ffb020' : '#b86e00'} strokeWidth={0.1} strokeDasharray="0.18 0.14" markerEnd="url(#hs-arrow)" />
      )}
      {k === 'z' && (
        <path d={'M ' + (X(pts[8]) - 0.6).toFixed(2) + ' ' + (Y(pts[8]) - 0.4).toFixed(2) + ' h 1.1 l -1.1 0.8 h 1.1'} fill="none" stroke={dark ? '#ffb020' : '#b86e00'} strokeWidth={0.1} strokeDasharray="0.18 0.14" markerEnd="url(#hs-arrow)" />
      )}
      <defs>
        <marker id="hs-arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill={dark ? '#ffb020' : '#b86e00'} />
        </marker>
      </defs>
    </svg>
  );
}

/** Plays a word letter by letter as animated handshapes. */
export function Fingerspell({ word, size = 160, speed = 700, dark = false, loop = true, onDone }: { word: string; size?: number; speed?: number; dark?: boolean; loop?: boolean; onDone?: () => void }) {
  const letters = word.toUpperCase().replace(/[^A-Z]/g, '').split('');
  const [i, setI] = useState(0);
  useEffect(() => {
    setI(0);
  }, [word]);
  useEffect(() => {
    if (!letters.length) return;
    if (i >= letters.length - 1) {
      const t = window.setTimeout(() => {
        if (onDone) onDone();
        if (loop) setI(0);
      }, loop ? speed * 2.2 : speed);
      return () => window.clearTimeout(t);
    }
    const t = window.setTimeout(() => setI((x) => x + 1), speed);
    return () => window.clearTimeout(t);
  }, [i, letters.length, speed]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!letters.length) return null;
  const cur = letters[Math.min(i, letters.length - 1)];
  return (
    <div className="flex flex-col items-center gap-3" aria-live="polite">
      <HandShape letter={cur} size={size} dark={dark} />
      <div className="flex gap-1 flex-wrap justify-center" aria-label={'Fingerspelling ' + word}>
        {letters.map((l, k) => (
          <span key={k} className={'spell-chip' + (k === i ? ' on' : k < i ? ' past' : '')}>{l}</span>
        ))}
      </div>
    </div>
  );
}
