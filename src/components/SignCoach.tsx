import { useEffect, useRef, useState } from 'react';
import { Camera, Check, RefreshCw, Square, Video, X } from 'lucide-react';
import { IRIS, translateClip } from '../lib/signspeak';
import type { Translation } from '../lib/signspeak';
import { SIGN_CAMERA } from '../lib/signspeak-live';
import { withDuration } from '../lib/webm';
import { compareMeaning } from '../lib/meaning';
import { errMsg } from '../lib/util';
import AslPlayer from './AslPlayer';
import FixLine from './FixLine';

const SETS: Record<string, string[]> = {
  'First meetings': ['Hello, nice to meet you.', 'My name is Ada. What is your name?', 'I am Deaf. I use sign language.', 'Where do you live?', 'See you tomorrow.'],
  'At the clinic': ['I have an appointment with the doctor today.', 'My stomach hurts.', 'I need an interpreter.', 'When should I take the medicine?', 'I feel better now.'],
  'At work': ['I start work at nine in the morning.', 'Can you write it down for me?', 'The meeting is finished.', 'I need help with the computer.', 'Thank you for your help.'],
  'In class': ['I do not understand.', 'Please explain it again.', 'I finished my homework.', 'The test is on Friday.', 'I want to learn more.']
};
const KEYS = Object.keys(SETS);
const MAX_SECONDS = 12;

/** MP4 first: it carries its length, which Sign-Speak needs. */
function recorderType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  for (const t of ['video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']) if (MediaRecorder.isTypeSupported(t)) return t;
  return '';
}

/** Watch a sentence in ASL, sign it to the camera, and see what IRIS 5 understood. */
export default function SignCoach() {
  const [set, setSet] = useState(KEYS[0]);
  const [n, setN] = useState(0);
  const target = SETS[set][n];
  const [phase, setPhase] = useState<'off' | 'ready' | 'count' | 'rec' | 'check' | 'done'>('off');
  const [count, setCount] = useState(3);
  const [err, setErr] = useState('');
  const [result, setResult] = useState<Translation | null>(null);
  const live = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef(0);
  const abort = useRef<AbortController | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      window.clearTimeout(timer.current);
      abort.current?.abort();
      if (rec.current && rec.current.state !== 'inactive') rec.current.stop();
      stream.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const pick = (k: string, i: number) => {
    abort.current?.abort();
    setSet(k);
    setN(i);
    setResult(null);
    setErr('');
    setPhase(stream.current ? 'ready' : 'off');
  };

  const openCamera = async () => {
    setErr('');
    if (!recorderType() || !navigator.mediaDevices) return setErr('This browser cannot record video. Use Chrome, Edge or Safari.');
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: SIGN_CAMERA, audio: false });
      if (!alive.current) return s.getTracks().forEach((t) => t.stop());
      stream.current = s;
      if (live.current) live.current.srcObject = s;
      setPhase('ready');
    } catch {
      setErr('Camera access is blocked. Allow the camera for this site and try again.');
    }
  };

  const check = async (clip: Blob) => {
    if (!alive.current) return;
    setPhase('check');
    const ac = new AbortController();
    abort.current = ac;
    try {
      const t = await translateClip(clip, IRIS.practice, ac.signal);
      if (!t.text) {
        setErr('IRIS 5 could not see any signing. Step back so both hands are in view, then try again.');
        setPhase('ready');
        return;
      }
      setResult(t);
      setPhase('done');
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      setErr(errMsg(e, 'The check did not finish. Try again.'));
      setPhase('ready');
    }
  };

  const record = () => {
    if (!stream.current) return;
    const type = recorderType();
    const r = new MediaRecorder(stream.current, { mimeType: type, videoBitsPerSecond: 1500000 });
    const parts: Blob[] = [];
    r.ondataavailable = (e) => e.data.size && parts.push(e.data);
    const t0 = performance.now();
    r.onstop = async () => check(await withDuration(new Blob(parts, { type: type.split(';')[0] }), performance.now() - t0));
    rec.current = r;
    r.start(500);
    setPhase('rec');
    timer.current = window.setTimeout(stop, MAX_SECONDS * 1000);
  };

  const stop = () => {
    window.clearTimeout(timer.current);
    if (rec.current && rec.current.state === 'recording') rec.current.stop();
  };

  const begin = () => {
    setErr('');
    setResult(null);
    setPhase('count');
    const tick = (c: number) => {
      if (!alive.current) return;
      if (c === 0) return record();
      setCount(c);
      timer.current = window.setTimeout(() => tick(c - 1), 1000);
    };
    tick(3);
  };

  const heard = result?.text || '';
  const cmp = result ? compareMeaning(target, heard) : null;
  const left = SETS[set].length;

  return (
    <div className="mt-6 flex flex-col gap-5">
      <div className="flex flex-wrap gap-2 items-center" role="group" aria-label="Sentence sets">
        {KEYS.map((k) => <button key={k} className={'token' + (k === set ? ' on' : '')} aria-pressed={k === set} onClick={() => pick(k, 0)}>{k}</button>)}
      </div>
      <div className="coach-target">
        <span className="eyebrow">Sentence {n + 1} of {left}</span>
        <p>{target}</p>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <section aria-label="Watch it signed">
          <h2 className="section-title">1. Watch it signed</h2>
          <AslPlayer key={target} text={target.replace(/([.!?])\s+/g, '$1 ')} title={target} />
        </section>
        <section aria-label="Sign it yourself">
          <h2 className="section-title">2. Sign it yourself</h2>
          <div className={'cam' + (cmp && cmp.score === 100 ? ' hit' : '')} style={{ aspectRatio: '4 / 3' }}>
            <video ref={live} autoPlay playsInline muted className="cam-video" aria-label="Your camera" />
            {phase === 'off' && (
              <div className="cam-cover">
                <Camera size={36} aria-hidden="true" />
                <p style={{ maxWidth: '36ch' }}>Stand back so your head and both hands are in view.</p>
                <button className="btn btn-teal mt-2" onClick={openCamera}><Camera size={18} aria-hidden="true" /> Start camera</button>
              </div>
            )}
            {phase === 'count' && <div className="coach-count" aria-live="assertive">{count}</div>}
            {phase === 'rec' && <span className="chip chip-danger live-dot coach-chip">Recording</span>}
            {phase === 'check' && <span className="chip chip-ink coach-chip" role="status">IRIS 5 is reading your signing</span>}
          </div>
          <div className="flex gap-2 flex-wrap mt-3">
            {phase === 'rec' ? (
              <button className="btn btn-primary" onClick={stop}><Square size={16} aria-hidden="true" /> Done signing</button>
            ) : phase !== 'off' && (
              <button className="btn btn-primary" onClick={begin} disabled={phase === 'count' || phase === 'check'}>
                {phase === 'done' ? <RefreshCw size={18} aria-hidden="true" /> : <Video size={18} aria-hidden="true" />} {phase === 'done' ? 'Sign it again' : 'Record my signing'}
              </button>
            )}
            {phase === 'done' && <button className="btn btn-ghost" onClick={() => pick(set, (n + 1) % left)}>Next sentence</button>}
          </div>
          {err && <p className="alert alert-danger mt-3" role="alert">{err}</p>}
        </section>
      </div>
      {result && cmp && (
        <section className="card pad" aria-live="polite" aria-label="Result">
          <span className="label">IRIS 5 understood</span>
          <p className="coach-heard">{heard}</p>
          <ul className="coach-words">
            {cmp.words.map((w, i) => (
              <li key={i} className={w.ok ? 'ok' : 'miss'}>
                {w.ok ? <Check size={16} aria-hidden="true" /> : <X size={16} aria-hidden="true" />} {w.text}<span className="sr-only">{w.ok ? ' understood' : ' not seen'}</span>
              </li>
            ))}
          </ul>
          <p style={{ margin: '10px 0' }}>
            {cmp.score === 100 ? 'Every key word came through.' : cmp.score >= 50 ? 'Most of the meaning came through. Watch the marked words again, then repeat.' : 'The meaning did not come through yet. Watch the signer at the slowest speed and try once more.'}
          </p>
          <div className="flex flex-wrap gap-3 items-center">
            <span className="hint">Did you sign it right, but IRIS 5 read it wrong?</span>
            <FixLine id={result.segments[0]?.id || ''} text={heard} onFixed={(t) => setResult({ ...result, text: t })} />
          </div>
          <p className="hint" style={{ marginBottom: 0 }}>This checks which key words were understood. It does not grade your grammar or facial expression.</p>
        </section>
      )}
      <p className="hint" style={{ margin: 0 }}>In this mode your recording is sent to Sign-Speak to be read. EdeafyX does not keep it. The other Lab modes stay on your device.</p>
    </div>
  );
}
