import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Camera, Mic, MicOff, PhoneOff, Send, Volume2, X } from 'lucide-react';
import { IRIS, playBlob, speak } from '../lib/signspeak';
import type { Segment } from '../lib/signspeak';
import { LiveCall, SIGN_CAMERA } from '../lib/signspeak-live';
import type { LiveEvent } from '../lib/signspeak-live';
import { errMsg } from '../lib/util';
import { SignerPick, savedSigner } from '../components/AslPlayer';
import ApiActivity from '../components/ApiActivity';
import Captioner from '../components/Captioner';
import FixLine from '../components/FixLine';

/*
 * Below this score the app asks the signer before it speaks. In our tests correct sentences
 * scored 0.95 or more, and most wrong ones scored 0.35 to 0.88. A score can still be wrong, and
 * a voice must never put words in someone's mouth, so every line waits and the signer can stop it.
 */
const SURE = 0.9;
const HOLD_MS = 3000;
/** Ends a forgotten session, because an account has only a few live places. */
const IDLE_MS = 3 * 60 * 1000;

interface Turn {
  id: string;
  who: 'signed' | 'spoken' | 'typed';
  text: string;
  segment?: string;
  sure?: boolean;
  voiced?: boolean;
  held?: boolean;
}

type Phase = 'off' | 'opening' | 'waiting' | 'on';

export default function Bridge() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'captions' ? 'captions' : 'live';
  return (
    <div className="wrap py-8">
      <span className="eyebrow">Bridge</span>
      <h1 className="page-title">{tab === 'live' ? 'Sign and speak, both ways' : 'Caption a signed video'}</h1>
      <p className="muted" style={{ maxWidth: '66ch', margin: 0 }}>
        {tab === 'live'
          ? 'A Deaf person signs and the phone speaks. A hearing person speaks and an ASL signer signs it back. One screen, one conversation.'
          : 'Give any ASL video English captions with the right times.'}
      </p>
      <div className="flex gap-2 mt-5 flex-wrap" role="tablist" aria-label="Bridge tools">
        <button role="tab" aria-selected={tab === 'live'} className={'btn btn-sm ' + (tab === 'live' ? 'btn-primary' : 'btn-ghost')} onClick={() => setParams({})}>Live conversation</button>
        <button role="tab" aria-selected={tab === 'captions'} className={'btn btn-sm ' + (tab === 'captions' ? 'btn-primary' : 'btn-ghost')} onClick={() => setParams({ tab: 'captions' })}>Caption a signed video</button>
      </div>
      <div className="mt-6">{tab === 'live' ? <Conversation /> : <Captioner />}</div>
      <div className="mt-6"><ApiActivity /></div>
    </div>
  );
}

function Conversation() {
  const [phase, setPhase] = useState<Phase>('off');
  const [queue, setQueue] = useState<number | null>(null);
  const [err, setErr] = useState('');
  const [signing, setSigning] = useState(false);
  const [draft, setDraft] = useState<Segment[]>([]);
  const [hearing, setHearing] = useState('');
  const [avatarSays, setAvatarSays] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [avatar, setAvatar] = useState(savedSigner);
  const [voice, setVoice] = useState(true);
  const [micOn, setMicOn] = useState(true);
  const [hasMic, setHasMic] = useState(true);
  const [typed, setTyped] = useState('');
  const callRef = useRef<LiveCall | null>(null);
  const media = useRef<MediaStream | null>(null);
  const cam = useRef<HTMLVideoElement>(null);
  const signer = useRef<HTMLVideoElement>(null);
  const log = useRef<HTMLOListElement>(null);
  const voiceRef = useRef(voice);
  const micRef = useRef(micOn);
  const last = useRef(Date.now());
  const speaking = useRef<Promise<void>>(Promise.resolve());
  const holds = useRef(new Map<string, number>());
  voiceRef.current = voice;
  micRef.current = micOn;

  const end = useCallback((message = '') => {
    callRef.current?.close();
    callRef.current = null;
    media.current?.getTracks().forEach((t) => t.stop());
    media.current = null;
    holds.current.forEach((t) => window.clearTimeout(t));
    holds.current.clear();
    setTurns((l) => l.map((t) => (t.held ? { ...t, held: false } : t)));
    setPhase('off');
    setSigning(false);
    setDraft([]);
    setHearing('');
    setAvatarSays('');
    if (message) setErr(message);
  }, []);

  useEffect(() => () => end(), [end]);

  useEffect(() => {
    if (phase !== 'on') return;
    const t = window.setInterval(() => {
      if (Date.now() - last.current > IDLE_MS) end('The conversation ended after 3 quiet minutes. Start again when you are ready.');
    }, 5000);
    return () => window.clearInterval(t);
  }, [phase, end]);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [turns]);

  /** Says a signed line. The microphone is muted meanwhile, so the voice is not heard as a reply. */
  const say = useCallback((id: string, text: string) => {
    setHearing('');
    speaking.current = speaking.current.then(async () => {
      try {
        const clip = await speak(text);
        callRef.current?.send('asr.mute');
        await playBlob(clip);
        setTurns((l) => l.map((t) => (t.id === id ? { ...t, voiced: true, sure: true } : t)));
      } catch (e) {
        setErr(errMsg(e, 'The voice could not play.'));
      } finally {
        if (micRef.current) callRef.current?.send('asr.unmute');
      }
    });
  }, []);

  /** The signer changed their mind, or IRIS 5 read it wrong: do not speak this line. */
  const stopHold = useCallback((id: string) => {
    window.clearTimeout(holds.current.get(id));
    holds.current.delete(id);
    setTurns((l) => l.map((t) => (t.id === id ? { ...t, held: false } : t)));
  }, []);

  const onEvent = useCallback((e: LiveEvent) => {
    if (e.type !== 'usage.update') last.current = Date.now();
    switch (e.type) {
      case 'session.waiting':
        setPhase('waiting');
        setQueue(e.queue_position ?? null);
        break;
      case 'session.admitted':
        setPhase('on');
        break;
      case 'sign_activity_detection.activity':
        setSigning(e.state === 'signing');
        break;
      case 'slr.transcript.delta':
        setDraft(e.segments || []);
        break;
      case 'slr.transcript.done': {
        setDraft([]);
        const text = (e.text || '').trim();
        if (!text) break;
        const id = e.item_id || crypto.randomUUID();
        const sure = (e.confidence ?? 0) >= SURE;
        const held = sure && voiceRef.current;
        setTurns((l) => [...l, { id, who: 'signed', text, segment: e.segments?.[0]?.id, sure, held }]);
        if (held) holds.current.set(id, window.setTimeout(() => {
          stopHold(id);
          say(id, text);
        }, HOLD_MS));
        break;
      }
      case 'asr.transcript.delta':
        setHearing(e.text || '');
        break;
      case 'asr.transcript.done': {
        // The session signs recognised speech by itself, so there is nothing to send here.
        setHearing('');
        const text = (e.text || '').trim();
        if (text) setTurns((l) => [...l, { id: e.item_id || crypto.randomUUID(), who: 'spoken', text }]);
        break;
      }
      case 'slg.render.started':
        setAvatarSays(e.text || '');
        break;
      case 'slg.render.done':
        setAvatarSays('');
        break;
      case 'session.ended':
        end(e.reason === 'hung_up' ? '' : 'The conversation ended. Start again to continue.');
        break;
      case 'error':
        if (e.fatal || e.error?.fatal) end(e.error?.message || 'The conversation stopped. Start again.');
        break;
    }
  }, [end, say, stopHold]);

  const start = async () => {
    setErr('');
    setPhase('opening');
    last.current = Date.now();
    let camera: MediaStream;
    try {
      camera = await navigator.mediaDevices.getUserMedia({ video: SIGN_CAMERA, audio: false });
    } catch {
      setPhase('off');
      return setErr('Camera access is blocked. Allow the camera for this site, then press Start again.');
    }
    const all = new MediaStream(camera.getVideoTracks());
    media.current = all;
    if (cam.current) cam.current.srcObject = camera;
    // Signing works without a microphone, so a blocked microphone does not stop the session.
    let mic: MediaStream | null = null;
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      mic.getAudioTracks().forEach((t) => all.addTrack(t));
    } catch {
      mic = null;
    }
    setHasMic(!!mic);
    setMicOn(!!mic);
    const c = new LiveCall({
      modalities: mic ? ['slr', 'asr', 'slg'] : ['slr', 'slg'],
      camera,
      mic,
      avatar,
      onEvent,
      onAvatar: (s) => {
        if (signer.current) signer.current.srcObject = s;
      }
    });
    callRef.current = c;
    try {
      await c.open();
      setPhase((p) => (p === 'opening' ? 'waiting' : p));
    } catch (e) {
      end(errMsg(e, 'The live session could not start. Try again.'));
    }
  };

  const toggleMic = () => {
    const next = !micOn;
    setMicOn(next);
    callRef.current?.send(next ? 'asr.unmute' : 'asr.mute');
  };

  const sendTyped = (e: React.FormEvent) => {
    e.preventDefault();
    const t = typed.trim();
    if (!t || !callRef.current?.render(t)) return;
    last.current = Date.now();
    setTurns((l) => [...l, { id: crypto.randomUUID(), who: 'typed', text: t }]);
    setTyped('');
  };

  const on = phase === 'on';

  return (
    <>
      <div className="bridge">
        <section className="bridge-side" aria-label="Deaf person signs here">
          <div className="bridge-head"><strong>You sign</strong>{on && <span className={'chip ' + (signing ? 'chip-teal live-dot' : 'chip-line')} role="status">{signing ? 'Reading your signing' : 'Ready, start signing'}</span>}</div>
          <div className="bridge-screen dark">
            <video ref={cam} autoPlay muted playsInline className="mirror" aria-label="Your camera" />
            {phase !== 'on' && (
              <div className="cam-cover">
                {phase === 'off' ? (
                  <>
                    <p style={{ maxWidth: '34ch', margin: 0 }}>Stand back so your head and both hands are in view. You do not press anything while you sign.</p>
                    <button className="btn btn-teal btn-lg mt-4" onClick={start}><Camera size={20} aria-hidden="true" /> Start the conversation</button>
                  </>
                ) : (
                  <p className="font-bold" role="status">{phase === 'opening' ? 'Opening the camera and connecting' : queue && queue > 1 ? 'You are number ' + queue + ' in line' : 'Connecting to the signer'}</p>
                )}
              </div>
            )}
          </div>
          <p className="bridge-caption" aria-live="polite">
            {draft.length ? draft.map((d) => <span key={d.id} className={d.status === 'final' ? '' : 'soft'}>{d.text} </span>) : <span className="quiet">{signing ? 'Watching' : 'Your signing appears here in English.'}</span>}
          </p>
        </section>

        <section className="bridge-side" aria-label="Hearing person speaks here">
          <div className="bridge-head"><strong>They speak</strong>{on && <span className={'chip ' + (micOn ? 'chip-teal' : 'chip-line')} role="status">{!hasMic ? 'No microphone, type instead' : micOn ? 'Listening' : 'Microphone off'}</span>}</div>
          <div className="bridge-screen light">
            <video ref={signer} autoPlay muted playsInline aria-label={avatarSays ? 'ASL signer signing: ' + avatarSays : 'ASL signer'} />
            {phase !== 'on' && <div className="bridge-wait"><p>The ASL signer appears here.</p></div>}
          </div>
          <p className="bridge-caption" aria-live="polite">
            {hearing || avatarSays ? <span className={hearing ? 'soft' : ''}>{hearing || avatarSays}</span> : <span className="quiet">Speech appears here in words and in ASL.</span>}
          </p>
        </section>
      </div>

      {err && <p className="alert alert-danger mt-4" role="alert">{err}</p>}

      <div className="bridge-bar">
        {phase !== 'off' && <button className="btn btn-danger btn-sm" onClick={() => end()}><PhoneOff size={16} aria-hidden="true" /> End</button>}
        {on && hasMic && <button className="btn btn-ghost btn-sm" onClick={toggleMic} aria-pressed={micOn}>{micOn ? <Mic size={16} aria-hidden="true" /> : <MicOff size={16} aria-hidden="true" />} {micOn ? 'Microphone on' : 'Microphone off'}</button>}
        <label className="check"><input type="checkbox" checked={voice} onChange={(e) => setVoice(e.target.checked)} /> Speak my signing aloud</label>
        <SignerPick value={avatar} onChange={setAvatar} disabled={phase !== 'off'} />
        <form className="bridge-type" onSubmit={sendTyped}>
          <label className="sr-only" htmlFor="bridge-typed">Type instead of speaking</label>
          <input id="bridge-typed" className="input" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Or type here to have it signed" maxLength={500} disabled={!on} />
          <button className="btn btn-primary btn-sm" disabled={!on || !typed.trim()}><Send size={16} aria-hidden="true" /> Sign it</button>
        </form>
      </div>

      <section className="card pad mt-5" aria-label="Conversation">
        <div className="flex justify-between items-center gap-3">
          <h2 className="section-title" style={{ margin: 0 }}>Conversation</h2>
          {turns.length > 0 && <button className="linkish" onClick={() => setTurns([])}>Clear</button>}
        </div>
        {turns.length === 0 ? (
          <p className="muted" style={{ marginBottom: 0 }}>Both sides are written here, so nobody loses the thread. Nothing is saved when you leave.</p>
        ) : (
          <ol className="turns" ref={log} aria-live="polite">
            {turns.map((t) => (
              <li key={t.id} className={t.who === 'signed' ? 'me' : ''}>
                <span className="who">{t.who === 'signed' ? 'Signed' : t.who === 'spoken' ? 'Spoken' : 'Typed'}</span>
                <p>{t.text}</p>
                {t.who === 'signed' && (
                  <div className="flex flex-wrap gap-3 items-center">
                    {!t.sure && <span className="chip chip-amber">Not sure. Check it before it is spoken</span>}
                    {t.held ? (
                      <button className="btn btn-danger btn-sm" onClick={() => stopHold(t.id)}><X size={16} aria-hidden="true" /> About to speak. Stop</button>
                    ) : (
                      <button className="btn btn-ghost btn-sm" onClick={() => say(t.id, t.text)}><Volume2 size={16} aria-hidden="true" /> {t.voiced ? 'Say again' : 'Say it aloud'}</button>
                    )}
                    {!t.held && <FixLine id={t.segment || ''} text={t.text} onFixed={(v) => setTurns((l) => l.map((x) => (x.id === t.id ? { ...x, text: v, sure: true } : x)))} />}
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>

      <p className="hint mt-4">
        Your camera and microphone stream to Sign-Speak while the conversation is on. EdeafyX does not record it. Signing is read by IRIS 5: {IRIS.interim} writes the first words and {IRIS.live} settles them. It reads American Sign Language and can make mistakes. For health, legal or money matters, use a qualified interpreter.
      </p>
    </>
  );
}
