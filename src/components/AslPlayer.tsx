import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { AVATARS, signingClip } from '../lib/signspeak';
import { errMsg } from '../lib/util';

const PREF = 'edeafyx.signer';

export function savedSigner(): string {
  try {
    const v = localStorage.getItem(PREF);
    if (v && AVATARS.some((a) => a.id === v)) return v;
  } catch {
    /* storage unavailable */
  }
  return AVATARS[0].id;
}

export function SignerPick({ value, onChange, disabled }: { value: string; onChange: (id: string) => void; disabled?: boolean }) {
  return (
    <label className="flex items-center gap-2">
      <span className="label">Signer</span>
      <select
        className="select"
        style={{ minHeight: 40, width: 'auto', paddingTop: 4, paddingBottom: 4 }}
        value={value}
        disabled={disabled}
        onChange={(e) => {
          try {
            localStorage.setItem(PREF, e.target.value);
          } catch {
            /* storage unavailable */
          }
          onChange(e.target.value);
        }}
      >
        {AVATARS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select>
    </label>
  );
}

export function splitLines(text: string): string[] {
  return text.split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean);
}

/**
 * Signs a text in ASL, one sentence at a time, with a Sign-Speak avatar.
 * The next sentence is prepared while the current one plays, so there is no wait between lines.
 */
export default function AslPlayer({ text, title, line, onLine, autoPlay = false }: { text: string; title: string; line?: number; onLine?: (n: number) => void; autoPlay?: boolean }) {
  const lines = useMemo(() => splitLines(text), [text]);
  const [own, setOwn] = useState(0);
  const at = Math.min(line ?? own, Math.max(0, lines.length - 1));
  const [avatar, setAvatar] = useState(savedSigner);
  const [playing, setPlaying] = useState(autoPlay);
  const [src, setSrc] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [speed, setSpeed] = useState(1);
  const video = useRef<HTMLVideoElement>(null);
  const current = lines[at] || '';

  const go = (n: number) => {
    setOwn(n);
    onLine?.(n);
  };

  useEffect(() => {
    setSrc('');
    setErr('');
    if (!playing || !current) return;
    let on = true;
    setBusy(true);
    signingClip(current, avatar)
      .then((url) => {
        if (!on) return;
        setSrc(url);
        if (lines[at + 1]) signingClip(lines[at + 1], avatar).catch(() => undefined);
      })
      .catch((e) => {
        if (!on) return;
        setErr(errMsg(e, 'This line could not be signed. Try again.'));
        setPlaying(false);
      })
      .finally(() => on && setBusy(false));
    return () => {
      on = false;
    };
    // Pausing keeps the clip on screen, so playing is read once per line on purpose.
  }, [current, avatar, at, playing && !src]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (video.current) video.current.playbackRate = speed;
  }, [speed, src]);

  const toggle = () => {
    if (src && video.current) {
      if (video.current.paused) {
        video.current.play().catch(() => undefined);
        setPlaying(true);
      } else {
        video.current.pause();
        setPlaying(false);
      }
      return;
    }
    setPlaying(true);
  };

  const ended = () => {
    if (at < lines.length - 1) go(at + 1);
    else setPlaying(false);
  };

  if (!lines.length) return null;

  return (
    <figure className="asl-player" aria-label={'ASL signing: ' + title}>
      <div className="asl-screen">
        {src ? (
          <video key={src} ref={video} src={src} autoPlay muted playsInline onEnded={ended} onError={() => { setSrc(''); setPlaying(false); setErr('The clip did not load. Press Play again.'); }} aria-label={'Signed in ASL: ' + current} />
        ) : (
          <div className="asl-cover">
            {busy ? (
              <p role="status">Preparing the signer</p>
            ) : (
              <button className="btn btn-primary" onClick={toggle}><Play size={18} aria-hidden="true" /> Watch in ASL</button>
            )}
          </div>
        )}
      </div>
      <figcaption className="asl-line">{current}</figcaption>
      {err && <p className="alert alert-danger" role="alert">{err}</p>}
      <div className="flex flex-wrap gap-2 items-center">
        <button className="btn btn-ghost btn-sm" onClick={toggle} disabled={busy} aria-label={playing ? 'Pause signing' : 'Play signing'}>
          {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />} {playing ? 'Pause' : 'Play'}
        </button>
        {lines.length > 1 && (
          <>
            <button className="btn btn-ghost btn-sm" onClick={() => go(at - 1)} disabled={at === 0} aria-label="Previous sentence"><ChevronLeft size={16} aria-hidden="true" /></button>
            <span className="mono muted" aria-live="polite">{at + 1} / {lines.length}</span>
            <button className="btn btn-ghost btn-sm" onClick={() => go(at + 1)} disabled={at >= lines.length - 1} aria-label="Next sentence"><ChevronRight size={16} aria-hidden="true" /></button>
          </>
        )}
        <label className="flex items-center gap-2">
          <span className="label">Speed</span>
          <select className="select" style={{ minHeight: 40, width: 'auto', paddingTop: 4, paddingBottom: 4 }} value={speed} onChange={(e) => setSpeed(parseFloat(e.target.value))}>
            <option value={0.5}>Slowest</option>
            <option value={0.75}>Slower</option>
            <option value={1}>Normal</option>
          </select>
        </label>
        <SignerPick value={avatar} onChange={setAvatar} />
      </div>
      <p className="hint" style={{ margin: 0 }}>AI signer by Sign-Speak, in American Sign Language. It can make mistakes, so use a qualified interpreter for health, legal or money matters.</p>
    </figure>
  );
}
