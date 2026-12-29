import { useEffect, useRef, useState } from 'react';
import { ExternalLink, RotateCcw } from 'lucide-react';
import type { SignSource } from '../lib/signs';

/**
 * Plays one sign from public dictionary sources. If a source fails to load,
 * the player moves to the next one on its own.
 */
export default function SignPlayer({ word, sources, onEnded, loop = true, compact = false }: { word: string; sources: SignSource[]; onEnded?: () => void; loop?: boolean; compact?: boolean }) {
  const [i, setI] = useState(0);
  const [failed, setFailed] = useState(false);
  const [speed, setSpeed] = useState(0.75);
  const ref = useRef<HTMLVideoElement>(null);
  const endRef = useRef(onEnded);
  endRef.current = onEnded;
  const hasEnd = !!onEnded;

  useEffect(() => {
    setI(0);
    setFailed(false);
  }, [word]);

  useEffect(() => {
    if (ref.current) ref.current.playbackRate = speed;
  }, [speed, i, word]);

  const src = sources[i];
  const next = () => {
    if (i + 1 < sources.length) setI(i + 1);
    else setFailed(true);
  };

  // Embedded players do not report the end of a clip, so the playlist moves on after its length.
  useEffect(() => {
    if (!src || src.kind !== 'youtube' || !hasEnd) return;
    const secs = src.end && src.start !== undefined && src.end > src.start ? src.end - src.start : 4;
    const t = window.setTimeout(() => endRef.current && endRef.current(), (secs + 1.5) * 1000);
    return () => window.clearTimeout(t);
  }, [src, hasEnd]);

  // A playlist should not stall on a sign whose videos are all offline.
  useEffect(() => {
    if (!hasEnd || !(failed || !sources.length)) return;
    const t = window.setTimeout(() => endRef.current && endRef.current(), 1800);
    return () => window.clearTimeout(t);
  }, [failed, sources.length, hasEnd]);

  if (!sources.length || failed || !src) {
    return (
      <div className="signer grid place-items-center text-center" style={{ width: '100%' }}>
        <div className="p-6" style={{ color: '#fff' }}>
          <p className="font-bold" style={{ fontFamily: 'var(--font-display)', fontSize: '1.3rem' }}>No video could load for {word.toUpperCase()}</p>
          <p style={{ opacity: 0.85 }}>The source sites may be offline. Use the fingerspelling below.</p>
          {sources.length > 0 && (
            <button className="btn btn-ghost btn-sm mt-3" onClick={() => { setI(0); setFailed(false); }}>
              <RotateCcw size={16} aria-hidden="true" /> Try again
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <figure style={{ margin: 0 }}>
      <div className="signer" style={{ width: '100%', aspectRatio: compact ? '4 / 3' : '16 / 10' }}>
        {src.kind === 'youtube' ? (
          <iframe key={src.url} src={src.url} title={'ASL sign for ' + word} allow="autoplay; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
        ) : (
          <video
            key={src.url}
            ref={ref}
            src={src.url}
            autoPlay
            muted
            playsInline
            loop={loop && !hasEnd}
            controls
            preload="auto"
            aria-label={'ASL sign for ' + word}
            onError={next}
            onEnded={() => endRef.current && endRef.current()}
            onLoadedData={() => ref.current && (ref.current.playbackRate = speed)}
          />
        )}
      </div>
      <figcaption className="flex flex-wrap items-center gap-2 mt-2 text-sm">
        <span className="muted">
          Video from{' '}
          <a href={src.page} target="_blank" rel="noopener noreferrer">
            {src.site} <ExternalLink size={12} className="inline" aria-hidden="true" />
          </a>
        </span>
        {sources.length > 1 && (
          <button className="linkish" onClick={next}>
            Another version ({i + 1} of {sources.length})
          </button>
        )}
        {src.kind === 'video' && (
          <label className="ml-auto flex items-center gap-2">
            <span className="label" style={{ fontSize: '0.85rem' }}>Speed</span>
            <select className="select" style={{ minHeight: 36, width: 'auto', padding: '4px 10px' }} value={speed} onChange={(e) => setSpeed(parseFloat(e.target.value))}>
              <option value={0.5}>0.5x</option>
              <option value={0.75}>0.75x</option>
              <option value={1}>1x</option>
            </select>
          </label>
        )}
      </figcaption>
    </figure>
  );
}
