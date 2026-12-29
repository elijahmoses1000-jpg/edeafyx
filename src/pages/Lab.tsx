import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@appdeploy/client';
import { Camera, CameraOff, Volume2, Delete, Eraser, RefreshCw, Timer, BookOpen, ShieldCheck } from 'lucide-react';
import { classify, HAND_EDGES, LetterStabilizer, loadHandLandmarker, RECOGNISED } from '../lib/handpose';
import type { Guess, HandLandmarker, Point } from '../lib/handpose';
import { useSession } from '../lib/session';
import HandShape from '../components/HandShape';
import SignCoach from '../components/SignCoach';
import ApiActivity from '../components/ApiActivity';

type Mode = 'sentence' | 'spell' | 'phrase' | 'practice' | 'alphabet';

/*
 * Phrase drills follow what Google's FSboard dataset shows about real fingerspelling on phones:
 * people spell whole phrases (about 21 characters on average), and much of it is names,
 * addresses and web words. Letters only here, because the Lab reads static handshapes.
 */
const DRILLS: Record<string, string[]> = {
  'Everyday phrases': ['GOOD MORNING', 'SEE YOU TOMORROW', 'PLEASE WRITE IT DOWN', 'I AM DEAF', 'WHERE IS THE BUS STOP', 'CALL ME ON WHATSAPP', 'THANK YOU FOR WAITING', 'MY BATTERY IS LOW'],
  Names: ['ADAEZE OKAFOR', 'TUNDE BELLO', 'AISHA MUSA', 'CHIDI NWOSU', 'FATIMA SANI', 'KWAME MENSAH', 'NGOZI EZE', 'IBRAHIM GARBA'],
  'Places and addresses': ['ALLEN AVENUE IKEJA', 'WUSE MARKET ABUJA', 'RING ROAD IBADAN', 'BROAD STREET LAGOS', 'MARINA ROAD', 'TRADE FAIR COMPLEX', 'OLD AIRPORT ROAD'],
  'Web and email words': ['GMAIL DOT COM', 'WWW DOT EDEAFYX', 'FORGOT PASSWORD', 'SEND THE LINK', 'OPEN SETTINGS', 'CHECK YOUR INBOX', 'VERIFY YOUR EMAIL']
};
const DRILL_KEYS = Object.keys(DRILLS);

function nextLetterIndex(phrase: string, from: number): number {
  let i = from;
  while (i < phrase.length && !/[A-Z]/.test(phrase[i])) i += 1;
  return i;
}

function pickPhrase(set: string, prev: string): string {
  const list = DRILLS[set] || DRILLS[DRILL_KEYS[0]];
  let p = prev;
  let guard = 0;
  while ((p === prev || !p) && guard++ < 10) p = list[Math.floor(Math.random() * list.length)];
  return p;
}
type CamState = 'off' | 'loading' | 'on' | 'denied' | 'error';

const ALL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

function speak(text: string) {
  if (!('speechSynthesis' in window) || !text.trim()) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 0.95;
  window.speechSynthesis.speak(u);
}

function pickTarget(prev: string): string {
  let t = prev;
  while (t === prev) t = RECOGNISED[Math.floor(Math.random() * RECOGNISED.length)];
  return t;
}

export default function Lab() {
  const s = useSession();
  const [mode, setMode] = useState<Mode>('spell');
  const [cam, setCam] = useState<CamState>('off');
  const [camErr, setCamErr] = useState('');
  const [guess, setGuess] = useState<Guess | null>(null);
  const [text, setText] = useState('');
  const [target, setTarget] = useState(() => pickTarget(''));
  const [score, setScore] = useState(0);
  const [flash, setFlash] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);
  const [best, setBest] = useState(() => {
    try {
      return parseInt(localStorage.getItem('edeafyx.lab.best') || '0', 10) || 0;
    } catch {
      return 0;
    }
  });
  const [picked, setPicked] = useState('A');
  const [drillSet, setDrillSet] = useState(DRILL_KEYS[0]);
  const [phrase, setPhrase] = useState(() => pickPhrase(DRILL_KEYS[0], ''));
  const [pos, setPos] = useState(0);
  const [phraseStart, setPhraseStart] = useState(0);
  const [phraseTime, setPhraseTime] = useState(0);
  const [phrasesDone, setPhrasesDone] = useState(0);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const markerRef = useRef<HandLandmarker | null>(null);
  const rafRef = useRef(0);
  const stab = useRef(new LetterStabilizer());
  const lastUi = useRef(0);
  const modeRef = useRef<Mode>(mode);
  const targetRef = useRef(target);
  const pending = useRef(0);
  const signedInRef = useRef(s.signedIn);
  const phraseRef = useRef(phrase);
  const posRef = useRef(pos);
  phraseRef.current = phrase;
  posRef.current = pos;

  modeRef.current = mode;
  targetRef.current = target;
  signedInRef.current = s.signedIn;

  const flush = useCallback(() => {
    const n = pending.current;
    if (!n || !signedInRef.current) {
      pending.current = 0;
      return;
    }
    pending.current = 0;
    api
      .post('/api/progress/practice', { letters: Math.min(20, n) })
      .then(({ data }) => s.reward(data.reward))
      .catch(() => undefined);
  }, [s]);

  const advancePhrase = useCallback((at: number) => {
    const ph = phraseRef.current;
    const next = nextLetterIndex(ph, at + 1);
    setPhraseStart((t) => t || Date.now());
    setPos(next);
    posRef.current = next;
    if (next >= ph.length) {
      setPhraseTime((t) => t || Date.now());
      setPhrasesDone((n) => n + 1);
    }
  }, []);

  const newPhrase = (set = drillSet) => {
    const p = pickPhrase(set, phraseRef.current);
    setPhrase(p);
    phraseRef.current = p;
    setPos(0);
    posRef.current = 0;
    setPhraseStart(0);
    setPhraseTime(0);
    stab.current.release();
  };

  const onLetter = useCallback(
    (letter: string) => {
      if (modeRef.current === 'spell') {
        setText((t) => (t + letter).slice(-120));
        pending.current += 1;
        if (pending.current >= 10) flush();
      } else if (modeRef.current === 'phrase') {
        const ph = phraseRef.current;
        const at = nextLetterIndex(ph, posRef.current);
        if (at >= ph.length || letter !== ph[at]) return;
        advancePhrase(at);
        setFlash(true);
        window.setTimeout(() => setFlash(false), 350);
        stab.current.release();
        pending.current += 1;
        if (pending.current >= 10) flush();
      } else if (modeRef.current === 'practice' && letter === targetRef.current) {
        setScore((x) => x + 1);
        setFlash(true);
        window.setTimeout(() => setFlash(false), 450);
        setTarget((t) => pickTarget(t));
        stab.current.release();
        pending.current += 1;
        if (pending.current >= 5) flush();
      }
    },
    [flush, advancePhrase]
  );

  const draw = (pts: Point[] | null, w: number, h: number) => {
    const c = canvasRef.current;
    if (!c) return;
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    if (!pts) return;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(3, w / 160);
    HAND_EDGES.forEach(([a, b], i) => {
      ctx.strokeStyle = i < 4 ? '#04bbb1' : '#8e6bff';
      ctx.beginPath();
      ctx.moveTo(pts[a].x, pts[a].y);
      ctx.lineTo(pts[b].x, pts[b].y);
      ctx.stroke();
    });
    pts.forEach((p, i) => {
      ctx.fillStyle = i === 0 ? '#ffb020' : '#ffffff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(3.5, w / 150), 0, Math.PI * 2);
      ctx.fill();
    });
  };

  const loop = useCallback(() => {
    const v = videoRef.current;
    const m = markerRef.current;
    if (!v || !m || v.readyState < 2) {
      rafRef.current = requestAnimationFrame(loop);
      return;
    }
    const now = performance.now();
    let g: Guess | null = null;
    let pts: Point[] | null = null;
    try {
      const res = m.detectForVideo(v, now);
      const lm = res.landmarks && res.landmarks[0];
      if (lm && lm.length === 21) {
        pts = lm.map((p) => ({ x: p.x * v.videoWidth, y: p.y * v.videoHeight }));
        g = classify(pts);
      }
    } catch {
      /* a dropped frame is fine */
    }
    draw(pts, v.videoWidth, v.videoHeight);
    const committed = stab.current.push(g, now);
    if (!pts) stab.current.release();
    if (committed) onLetter(committed);
    if (now - lastUi.current > 90) {
      lastUi.current = now;
      setGuess(g);
    }
    rafRef.current = requestAnimationFrame(loop);
  }, [onLetter]);

  const stop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCam('off');
    setGuess(null);
    flush();
  }, [flush]);

  const start = async () => {
    setCamErr('');
    setCam('loading');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('nocam'), { name: 'NotFoundError' });
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 540 } }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      markerRef.current = await loadHandLandmarker();
      setCam('on');
      cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(loop);
    } catch (e) {
      const name = (e as { name?: string })?.name || '';
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        setCam('denied');
        setCamErr('Camera access is blocked. Allow the camera for this site in your browser settings, then press Start camera again.');
      } else if (name === 'NotFoundError' || name === 'OverconstrainedError') {
        setCam('error');
        setCamErr('No camera found on this device. You can still use the alphabet guide.');
      } else {
        setCam('error');
        setCamErr('The hand tracker could not start. Check your connection and try again.');
      }
    }
  };

  const flushRef = useRef(flush);
  flushRef.current = flush;

  useEffect(() => () => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    flushRef.current();
  }, []);

  useEffect(() => {
    if (timeLeft <= 0) return;
    const t = window.setTimeout(() => setTimeLeft((x) => x - 1), 1000);
    return () => window.clearTimeout(t);
  }, [timeLeft]);

  useEffect(() => {
    if (timeLeft === 0 && score > best && mode === 'practice') {
      setBest(score);
      try {
        localStorage.setItem('edeafyx.lab.best', String(score));
      } catch {
        /* storage unavailable */
      }
    }
  }, [timeLeft]); // eslint-disable-line react-hooks/exhaustive-deps

  const conf = guess ? Math.round(guess.confidence * 100) : 0;

  return (
    <div className="wrap py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="eyebrow">Sign Lab</span>
          <h1 className="page-title">{mode === 'sentence' ? 'Sign whole sentences' : 'Fingerspell to your camera'}</h1>
          <p className="muted" style={{ maxWidth: '62ch', margin: 0 }}>
            {mode === 'sentence'
              ? 'Watch a sentence in ASL, sign it back, and see which words IRIS 5 understood.'
              : 'The Lab tracks 21 points on your hand and reads 24 static ASL letters. J and Z need movement, so learn them from the alphabet guide.'}
          </p>
        </div>
        {mode !== 'sentence' && <p className="chip chip-teal" style={{ whiteSpace: 'normal' }}><ShieldCheck size={16} aria-hidden="true" /> Your video stays on this device. Nothing is recorded or uploaded.</p>}
      </div>

      <div className="flex gap-2 mt-6 flex-wrap" role="tablist" aria-label="Lab modes">
        {([
          ['spell', 'Spell words'],
          ['phrase', 'Phrase drills'],
          ['practice', 'Letter challenge'],
          ['alphabet', 'Alphabet guide'],
          ['sentence', 'Full sentences']
        ] as [Mode, string][]).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={mode === k} className={'btn btn-sm ' + (mode === k ? 'btn-primary' : 'btn-ghost')} onClick={() => { if (k === 'sentence') stop(); setMode(k); stab.current.release(); }}>
            {label}
          </button>
        ))}
      </div>

      {mode === 'sentence' ? (
        <>
          <SignCoach />
          <div className="mt-6"><ApiActivity /></div>
        </>
      ) : mode === 'alphabet' ? (
        <div className="mt-6 lab-grid">
          <div className="stage pad-lg flex flex-col items-center">
            <span className="eyebrow" style={{ color: '#7cf2e8' }}>Letter {picked}</span>
            <div className="big-letter">{picked}</div>
            <HandShape letter={picked} size={230} dark />
            <p className="mt-3 text-center" style={{ color: '#c9c3ff', maxWidth: '36ch' }}>
              {picked === 'J' ? 'Start with I, then draw a J hook with your little finger.' : picked === 'Z' ? 'Point with your index finger and draw a Z in the air.' : 'Seen from the signer side. Thumb in teal, fingers in violet.'}
            </p>
          </div>
          <div className="alpha-grid" role="listbox" aria-label="Alphabet">
            {ALL.map((l) => (
              <button key={l} role="option" aria-selected={picked === l} className={'alpha-card' + (picked === l ? ' on' : '')} onClick={() => setPicked(l)}>
                <HandShape letter={l} size={64} label={'Letter ' + l} />
                <span>{l}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="mt-6 lab-grid">
          <div>
            <div className={'cam' + (flash ? ' hit' : '')}>
              <video ref={videoRef} playsInline muted className="cam-video" aria-label="Your camera" />
              <canvas ref={canvasRef} className="cam-canvas" aria-hidden="true" />
              {cam !== 'on' && (
                <div className="cam-cover">
                  {cam === 'loading' ? (
                    <p className="font-bold">Starting the camera and hand tracker</p>
                  ) : (
                    <>
                      <Camera size={36} aria-hidden="true" />
                      <p className="font-bold mt-2" style={{ fontFamily: 'var(--font-display)', fontSize: '1.2rem' }}>Hold one hand up, palm facing the camera</p>
                      <p style={{ opacity: 0.85, maxWidth: '40ch' }}>Good light and a plain background help the tracker.</p>
                      {camErr && <p className="alert alert-danger mt-3" role="alert">{camErr}</p>}
                      <button className="btn btn-teal mt-4" onClick={start}><Camera size={18} aria-hidden="true" /> Start camera</button>
                    </>
                  )}
                </div>
              )}
              {cam === 'on' && (
                <div className="cam-readout" aria-live="polite">
                  <span className="cam-letter">{guess ? guess.letter : ' '}</span>
                  <span className="cam-conf">{guess ? conf + '% sure' : 'Show your hand'}</span>
                </div>
              )}
            </div>
            {cam === 'on' && (
              <div className="flex gap-2 mt-3 flex-wrap">
                <button className="btn btn-ghost btn-sm" onClick={stop}><CameraOff size={16} aria-hidden="true" /> Stop camera</button>
                <button className="btn btn-ghost btn-sm" onClick={() => stab.current.release()}><RefreshCw size={16} aria-hidden="true" /> Same letter again</button>
              </div>
            )}
          </div>

          {mode === 'spell' ? (
            <div className="flex flex-col gap-4">
              <div className="card pad">
                <span className="label">What you signed</span>
                <p className="signed-text" aria-live="polite">{text || <span className="muted">Letters appear here as you hold each handshape.</span>}</p>
                <div className="flex gap-2 flex-wrap mt-3">
                  <button className="btn btn-ghost btn-sm" onClick={() => setText((t) => t + ' ')}>Space</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => setText((t) => t.slice(0, -1))}><Delete size={16} aria-hidden="true" /> Delete</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => setText('')}><Eraser size={16} aria-hidden="true" /> Clear</button>
                  <button className="btn btn-primary btn-sm" onClick={() => speak(text)} disabled={!text.trim()}><Volume2 size={16} aria-hidden="true" /> Speak aloud</button>
                </div>
                {text.trim() && (
                  <Link className="btn btn-ghost btn-sm mt-3" to={'/signs?w=' + encodeURIComponent(text.trim().split(' ').pop()!.toLowerCase())}>
                    <BookOpen size={16} aria-hidden="true" /> Look up the last word
                  </Link>
                )}
              </div>
              {guess && (
                <div className="card pad">
                  <span className="label">Closest letters</span>
                  <div className="flex flex-col gap-2 mt-2">
                    {guess.ranked.map((r) => (
                      <div key={r.letter} className="flex items-center gap-3">
                        <span className="mono font-bold" style={{ width: 22 }}>{r.letter}</span>
                        <div className="bar flex-1"><i style={{ width: Math.round(r.p * 100) + '%' }} /></div>
                        <span className="mono muted" style={{ width: 42, textAlign: 'right' }}>{Math.round(r.p * 100)}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <p className="hint">Tip: hold each letter still for about half a second. Press Same letter again for double letters such as LL in HELLO.</p>
            </div>
          ) : mode === 'phrase' ? (
            <PhrasePanel
              phrase={phrase}
              pos={nextLetterIndex(phrase, pos)}
              set={drillSet}
              onSet={(k) => { setDrillSet(k); newPhrase(k); }}
              onNew={() => newPhrase()}
              onSkip={() => { const at = nextLetterIndex(phrase, pos); if (at < phrase.length) advancePhrase(at); stab.current.release(); }}
              started={phraseStart}
              finished={phraseTime}
              done={phrasesDone}
              signedIn={s.signedIn}
            />
          ) : (
            <div className="flex flex-col gap-4">
              <div className="stage pad-lg flex flex-col items-center text-center">
                <span className="eyebrow" style={{ color: '#7cf2e8' }}>Sign this letter</span>
                <div className="big-letter">{target}</div>
                <HandShape letter={target} size={170} dark />
                <button className="linkish mt-2" style={{ color: '#c9c3ff' }} onClick={() => setTarget((t) => pickTarget(t))}>Skip this letter</button>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="card stat"><div className="v" style={{ color: 'var(--violet-ink)' }}>{score}</div><div className="k">Letters right</div></div>
                <div className="card stat"><div className="v">{timeLeft > 0 ? timeLeft + 's' : '60s'}</div><div className="k">Challenge clock</div></div>
                <div className="card stat"><div className="v" style={{ color: 'var(--teal-ink)' }}>{best}</div><div className="k">Your best</div></div>
              </div>
              <button className="btn btn-primary" onClick={() => { setScore(0); setTimeLeft(60); setTarget((t) => pickTarget(t)); if (cam !== 'on') start(); }} disabled={timeLeft > 0}>
                <Timer size={18} aria-hidden="true" /> {timeLeft > 0 ? 'Challenge running' : 'Start a 60 second challenge'}
              </button>
              {!s.signedIn && <p className="hint">Sign in to earn XP for each letter you get right.</p>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function PhrasePanel({ phrase, pos, set, onSet, onNew, onSkip, started, finished, done, signedIn }: {
  phrase: string;
  pos: number;
  set: string;
  onSet: (k: string) => void;
  onNew: () => void;
  onSkip: () => void;
  started: number;
  finished: number;
  done: number;
  signedIn: boolean;
}) {
  const complete = pos >= phrase.length;
  const expected = complete ? '' : phrase[pos];
  const letters = phrase.replace(/[^A-Z]/g, '').length;
  const secs = started && finished ? Math.max(1, (finished - started) / 1000) : 0;
  const lpm = secs ? Math.round((letters / secs) * 60) : 0;
  const moving = expected === 'J' || expected === 'Z';
  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2 flex-wrap" role="group" aria-label="Drill type">
        {DRILL_KEYS.map((k) => (
          <button key={k} className={'cat-item' + (set === k ? ' on' : '')} aria-pressed={set === k} onClick={() => onSet(k)}>{k}</button>
        ))}
      </div>
      <div className="stage pad-lg">
        <span className="eyebrow" style={{ color: '#7cf2e8' }}>{complete ? 'Phrase finished' : 'Fingerspell this phrase'}</span>
        <p className="drill" aria-label={'Phrase: ' + phrase.toLowerCase()}>
          {phrase.split('').map((ch, i) => (
            <span key={i} className={ch === ' ' ? 'gap' : i < pos ? 'done' : i === pos ? 'now' : ''}>{ch === ' ' ? '' : ch}</span>
          ))}
        </p>
        {complete ? (
          <div className="flex flex-wrap gap-6 mt-4 items-end">
            <div><div className="mono" style={{ color: '#fff', fontSize: '2rem', fontWeight: 700 }}>{lpm}</div><div style={{ color: '#c9c3ff', fontSize: '0.85rem' }}>letters a minute</div></div>
            <div><div className="mono" style={{ color: '#fff', fontSize: '2rem', fontWeight: 700 }}>{Math.round(secs)}s</div><div style={{ color: '#c9c3ff', fontSize: '0.85rem' }}>for {letters} letters</div></div>
            <button className="btn btn-teal ml-auto" onClick={onNew}>Next phrase</button>
          </div>
        ) : (
          <div className="flex items-center gap-4 mt-4 flex-wrap">
            <HandShape letter={expected} size={110} dark />
            <div className="flex-1" style={{ color: '#c9c3ff', minWidth: 180 }}>
              <p style={{ margin: 0 }}>Next letter <strong style={{ color: '#fff', fontSize: '1.3rem' }}>{expected}</strong></p>
              <p style={{ margin: '4px 0 0', fontSize: '0.9rem' }}>{moving ? 'This letter needs movement, which the camera cannot read yet. Sign it, then press Skip letter.' : 'Hold the handshape until it turns teal.'}</p>
            </div>
            <div className="flex flex-col gap-2">
              <button className="btn btn-ghost btn-sm" style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.4)', background: 'transparent' }} onClick={onSkip}>Skip letter</button>
              <button className="btn btn-ghost btn-sm" style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.4)', background: 'transparent' }} onClick={onNew}>New phrase</button>
            </div>
          </div>
        )}
      </div>
      <p className="hint" style={{ margin: 0 }}>{done} phrase{done === 1 ? '' : 's'} finished this session. {signedIn ? 'Every letter earns practice XP.' : 'Sign in to earn XP for each letter.'} For double letters, bounce or slide the same handshape, then hold it again.</p>
      <details className="card pad">
        <summary className="font-bold cursor-pointer">Why phrases, names and addresses</summary>
        <div className="mt-3 flex flex-col gap-2" style={{ fontSize: '0.95rem' }}>
          <p style={{ margin: 0 }}>These drills follow FSboard, a public dataset from Google of over 3 million fingerspelled characters, more than 250 hours, recorded by 147 paid, consenting Deaf signers on phone selfie cameras.</p>
          <p style={{ margin: 0 }}>Signers in FSboard spelled whole phrases averaging about 21 characters, including names, street addresses, phone numbers and web addresses. That is what people really fingerspell into their phones, so the Lab drills the same kinds of text.</p>
          <p style={{ margin: 0 }}>The dataset paper reports that letters blend when people spell fast, and repeated letters bounce or slide. A model reading hand, face and body points reached an 11.1 percent character error rate, and hand points alone reached 12.5 percent. Your hand carries most of the signal, which is why the Lab tracks 21 points on your hand, on your device.</p>
          <p className="hint" style={{ margin: 0 }}>Source: Georg and others, FSboard, CVPR 2025, released under CC BY 4.0.</p>
        </div>
      </details>
    </div>
  );
}
