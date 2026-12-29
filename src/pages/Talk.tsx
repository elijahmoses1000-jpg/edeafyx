import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Mic, MicOff, Volume2, Play, Pause, Square, Eraser, BookOpen, Languages, Circle } from 'lucide-react';
import { api } from '@appdeploy/client';
import { loadSigns } from '../lib/signs';
import { loadMotions, planSigns } from '../lib/signer';
import { prepareSigns } from '../lib/learnSigns';
import type { LearnProgress } from '../lib/learnSigns';
import type { SignItem } from '../lib/signer';
import DigitalSigner from '../components/DigitalSigner';
import AslPlayer from '../components/AslPlayer';
import type { Translation } from '../lib/types';
import { errMsg } from '../lib/util';
import { useSession } from '../lib/session';

type Tab = 'hear' | 'speak' | 'sign' | 'world';

interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}

export const SPEECH_LANGS: [string, string][] = [
  ['en-NG', 'English (Nigeria)'], ['en-GB', 'English (UK)'], ['en-US', 'English (US)'], ['en-GH', 'English (Ghana)'], ['en-KE', 'English (Kenya)'], ['en-ZA', 'English (South Africa)'], ['en-IN', 'English (India)'],
  ['yo-NG', 'Yoruba'], ['ha-NG', 'Hausa'], ['ig-NG', 'Igbo'], ['pcm-NG', 'Nigerian Pidgin'], ['sw-KE', 'Swahili'], ['am-ET', 'Amharic'], ['zu-ZA', 'Zulu'], ['af-ZA', 'Afrikaans'],
  ['fr-FR', 'French'], ['ar-SA', 'Arabic'], ['pt-BR', 'Portuguese (Brazil)'], ['pt-PT', 'Portuguese (Portugal)'], ['es-ES', 'Spanish (Spain)'], ['es-MX', 'Spanish (Mexico)'],
  ['de-DE', 'German'], ['it-IT', 'Italian'], ['nl-NL', 'Dutch'], ['sv-SE', 'Swedish'], ['nb-NO', 'Norwegian'], ['da-DK', 'Danish'], ['fi-FI', 'Finnish'], ['pl-PL', 'Polish'], ['cs-CZ', 'Czech'], ['ro-RO', 'Romanian'], ['hu-HU', 'Hungarian'], ['el-GR', 'Greek'],
  ['ru-RU', 'Russian'], ['uk-UA', 'Ukrainian'], ['tr-TR', 'Turkish'], ['fa-IR', 'Persian'], ['he-IL', 'Hebrew'], ['hi-IN', 'Hindi'], ['bn-IN', 'Bengali'], ['ur-PK', 'Urdu'], ['ta-IN', 'Tamil'], ['te-IN', 'Telugu'],
  ['zh-CN', 'Chinese (Mandarin)'], ['zh-HK', 'Chinese (Cantonese)'], ['ja-JP', 'Japanese'], ['ko-KR', 'Korean'], ['vi-VN', 'Vietnamese'], ['th-TH', 'Thai'], ['id-ID', 'Indonesian'], ['ms-MY', 'Malay'], ['fil-PH', 'Filipino']
];

const PHRASES = ['Hello, I am Deaf. Please write or type for me.', 'Please speak slowly and face me.', 'Can you repeat that?', 'Thank you for your help.', 'I need a sign language interpreter.', 'Where is the nearest exit?'];

function recognitionCtor(): (new () => RecognitionLike) | null {
  const w = window as unknown as { SpeechRecognition?: new () => RecognitionLike; webkitSpeechRecognition?: new () => RecognitionLike };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export default function Talk() {
  const s = useSession();
  const [tab, setTab] = useState<Tab>('hear');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    loadSigns().then(() => setReady(true)).catch(() => setReady(false));
  }, []);

  return (
    <div className="wrap py-8">
      <span className="eyebrow">Talk</span>
      <h1 className="page-title">Talk with hearing people</h1>
      <p className="muted" style={{ maxWidth: '64ch' }}>Read speech as live captions, let the app speak your typed words, watch a digital signer turn your sentence into ASL, or translate any language into English and signs.</p>

      <p className="mt-3" style={{ marginBottom: 0 }}><Link to="/bridge" className="font-bold">Do you sign? Open the Bridge for a live conversation in ASL and speech.</Link></p>

      <div className="flex gap-2 mt-5 flex-wrap" role="tablist" aria-label="Talk tools">
        {([
          ['hear', 'Live captions'],
          ['speak', 'Type to speak'],
          ['sign', 'Text to signs'],
          ['world', 'Any language to signs']
        ] as [Tab, string][]).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={'btn btn-sm ' + (tab === k ? 'btn-primary' : 'btn-ghost')} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>

      <div className="mt-6">
        {tab === 'hear' && <Captions ready={ready} />}
        {tab === 'speak' && <Speak notify={s.notify} />}
        {tab === 'sign' && <TextToSigns />}
        {tab === 'world' && <TextToSigns world />}
      </div>
    </div>
  );
}

function Captions({ ready }: { ready: boolean }) {
  const Ctor = recognitionCtor();
  const [on, setOn] = useState(false);
  const [lines, setLines] = useState<string[]>([]);
  const [interim, setInterim] = useState('');
  const [lang, setLang] = useState('en-NG');
  const [err, setErr] = useState('');
  const rec = useRef<RecognitionLike | null>(null);
  const want = useRef(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => () => {
    want.current = false;
    rec.current?.stop();
  }, []);

  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [lines, interim]);

  const start = () => {
    if (!Ctor) return;
    setErr('');
    const r = new Ctor();
    r.lang = lang;
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let temp = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        const t = res[0].transcript.trim();
        if (res.isFinal) {
          if (t) setLines((l) => [...l.slice(-40), t]);
        } else temp += t + ' ';
      }
      setInterim(temp.trim());
    };
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        want.current = false;
        setErr('Microphone access is blocked. Allow the microphone for this site, then press Start captions again.');
      } else if (e.error !== 'no-speech' && e.error !== 'aborted') {
        setErr('Captions paused because of a connection problem. Press Start captions to continue.');
        want.current = false;
      }
    };
    r.onend = () => {
      if (want.current) {
        try {
          r.start();
        } catch {
          setOn(false);
        }
      } else {
        setOn(false);
      }
    };
    rec.current = r;
    want.current = true;
    try {
      r.start();
      setOn(true);
    } catch {
      setErr('Captions could not start. Refresh the page and try again.');
    }
  };

  const stop = () => {
    want.current = false;
    rec.current?.stop();
    setOn(false);
    setInterim('');
  };

  if (!Ctor) {
    return <p className="alert">This browser has no speech recognition. Use Chrome, Edge or Safari on a phone or computer for live captions.</p>;
  }

  const words = (text: string) =>
    text.split(/(\s+)/).map((w, i) => {
      const clean = w.toLowerCase().replace(/[^a-z]/g, '');
      if (!clean || !ready) return <span key={i}>{w}</span>;
      return (
        <Link key={i} to={'/signs?w=' + clean} className="cap-word" title={'See the sign for ' + clean}>
          {w}
        </Link>
      );
    });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-3 items-end">
        <label className="field">
          <span>Spoken language</span>
          <select className="select" value={lang} onChange={(e) => setLang(e.target.value)} disabled={on}>
            {SPEECH_LANGS.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
        </label>
        {on ? (
          <button className="btn btn-primary" onClick={stop}><MicOff size={18} aria-hidden="true" /> Stop captions</button>
        ) : (
          <button className="btn btn-primary" onClick={start}><Mic size={18} aria-hidden="true" /> Start captions</button>
        )}
        <button className="btn btn-ghost" onClick={() => { setLines([]); setInterim(''); }}><Eraser size={18} aria-hidden="true" /> Clear</button>
        {on && <span className="chip chip-danger live-dot">Listening</span>}
      </div>
      {err && <p className="alert alert-danger" role="alert">{err}</p>}
      <div className="caption-board" ref={box} aria-live="polite" aria-label="Live captions">
        {lines.length === 0 && !interim && <p style={{ opacity: 0.7 }}>Captions appear here in large text. Tap any word to see its sign.</p>}
        {lines.map((l, i) => (
          <p key={i} className={i === lines.length - 1 && !interim ? 'latest' : ''}>{words(l)}</p>
        ))}
        {interim && <p className="interim">{interim}</p>}
      </div>
      {!lang.startsWith('en') && lines.length > 0 && <CaptionTranslate text={lines.slice(-3).join(' ')} from={(SPEECH_LANGS.find((l) => l[0] === lang) || ['', ''])[1]} />}
      <p className="hint">Your browser turns speech into text, and some browsers send the audio to their own speech service to do this. Browsers do not support every language. If captions stay empty, use Any language to signs and record the speaker instead.</p>
    </div>
  );
}

function CaptionTranslate({ text, from }: { text: string; from: string }) {
  const s = useSession();
  const [out, setOut] = useState<Translation | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const { data } = await api.post(s.signedIn ? '/api/translate' : '/api/translate/guest', { text, from });
      setOut(data);
    } catch (e) {
      s.notify(errMsg(e, 'Could not translate the captions.'), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="card pad">
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <span className="label">Latest captions in English and signs</span>
        <button className="btn btn-ghost btn-sm" onClick={run} disabled={busy}><Languages size={16} aria-hidden="true" /> {busy ? 'Translating' : 'Translate the last lines'}</button>
      </div>
      {out && (
        <div className="mt-3">
          <p style={{ margin: 0, fontSize: '1.15rem' }}>{out.english}</p>
          <div className="flex flex-wrap gap-2 mt-3">
            {out.gloss.map((g, i) => (
              <Link key={i} to={'/signs?w=' + encodeURIComponent(g.toLowerCase())} className="gloss-chip">{g}</Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Speak({ notify }: { notify: (t: string, k?: 'info' | 'error' | 'ok') => void }) {
  const [text, setText] = useState('');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voice, setVoice] = useState('');
  const [rate, setRate] = useState(1);
  const has = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    if (!has) return;
    const load = () => setVoices(window.speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en')));
    load();
    window.speechSynthesis.addEventListener('voiceschanged', load);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', load);
  }, [has]);

  const say = (t: string) => {
    if (!has) return notify('This browser cannot speak text aloud.', 'error');
    if (!t.trim()) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t);
    const v = voices.find((x) => x.name === voice);
    if (v) u.voice = v;
    u.rate = rate;
    window.speechSynthesis.speak(u);
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
      <div className="card pad flex flex-col gap-3">
        <label className="field">
          <span>Type what you want to say</span>
          <textarea className="textarea" style={{ fontSize: '1.25rem', minHeight: 150 }} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type here, then press Speak aloud" />
        </label>
        <div className="flex gap-2 flex-wrap items-end">
          <button className="btn btn-primary" onClick={() => say(text)} disabled={!text.trim()}><Volume2 size={18} aria-hidden="true" /> Speak aloud</button>
          <button className="btn btn-ghost" onClick={() => has && window.speechSynthesis.cancel()}><Square size={16} aria-hidden="true" /> Stop</button>
          {voices.length > 0 && (
            <label className="field">
              <span>Voice</span>
              <select className="select" value={voice} onChange={(e) => setVoice(e.target.value)}>
                <option value="">Default voice</option>
                {voices.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
              </select>
            </label>
          )}
          <label className="field">
            <span>Speed</span>
            <select className="select" value={rate} onChange={(e) => setRate(parseFloat(e.target.value))}>
              <option value={0.8}>Slow</option>
              <option value={1}>Normal</option>
              <option value={1.2}>Fast</option>
            </select>
          </label>
        </div>
        {text.trim() && <p className="big-card-text" aria-label="Show this to the other person">{text}</p>}
      </div>
      <div className="card pad">
        <span className="label">Quick phrases</span>
        <div className="flex flex-col gap-2 mt-2">
          {PHRASES.map((p) => (
            <button key={p} className="phrase" onClick={() => { setText(p); say(p); }}>{p}</button>
          ))}
        </div>
      </div>
    </div>
  );
}

const WORLD_LANGS = ['Detect automatically', 'Yoruba', 'Hausa', 'Igbo', 'Nigerian Pidgin', 'French', 'Arabic', 'Swahili', 'Amharic', 'Zulu', 'Twi', 'Wolof', 'Fulfulde', 'Portuguese', 'Spanish', 'German', 'Italian', 'Russian', 'Turkish', 'Hindi', 'Urdu', 'Bengali', 'Chinese', 'Japanese', 'Korean', 'Vietnamese', 'Indonesian', 'Tagalog', 'Persian', 'Hebrew', 'English'];

function pickAudioType(): string {
  const w = window as unknown as { MediaRecorder?: { isTypeSupported?: (t: string) => boolean } };
  if (!w.MediaRecorder || !w.MediaRecorder.isTypeSupported) return '';
  for (const t of ['audio/webm', 'audio/mp4', 'audio/ogg']) if (w.MediaRecorder.isTypeSupported(t)) return t;
  return '';
}

function blobToBase64(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });
}

function TextToSigns({ world = false }: { world?: boolean }) {
  const s = useSession();
  const [text, setText] = useState(world ? 'Ẹ káàárọ̀. Ṣé ẹ lè ràn mí lọ́wọ́?' : 'Hello, thank you for your help');
  const [items, setItems] = useState<SignItem[]>([]);
  const [sentence, setSentence] = useState('');
  const [idx, setIdx] = useState(0);
  const [startAt, setStartAt] = useState(0);
  const [run, setRun] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [handsReady, setHandsReady] = useState(false);
  const [learning, setLearning] = useState<LearnProgress | null>(null);
  const skip = useRef(false);
  const [from, setFrom] = useState(WORLD_LANGS[0]);
  const [result, setResult] = useState<Translation | null>(null);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const stopTimer = useRef(0);

  useEffect(() => () => {
    window.clearTimeout(stopTimer.current);
    if (rec.current && rec.current.state !== 'inactive') rec.current.stop();
  }, []);

  useEffect(() => {
    loadMotions().then(() => setHandsReady(true)).catch(() => setHandsReady(true));
  }, []);

  const start = (sentence: string) => {
    const list = planSigns(sentence);
    setItems(list);
    setIdx(0);
    setStartAt(0);
    setRun((r) => r + 1);
    setPlaying(list.length > 0);
  };

  // New dictionary signs are learned first, so the hands sign them instead of spelling them.
  const play = async (sentence: string) => {
    skip.current = false;
    setLearning({ total: 0, done: 0, word: '', learned: 0 });
    try {
      await prepareSigns(sentence, { signedIn: s.signedIn, max: 10, stop: () => skip.current, onProgress: (p) => setLearning(p) });
    } catch {
      /* anything not learned is fingerspelled */
    }
    setLearning(null);
    start(sentence);
  };

  const jump = (i: number) => {
    setIdx(i);
    setStartAt(i);
    setRun((r) => r + 1);
    setPlaying(true);
  };

  const showResult = (data: Translation) => {
    setResult(data);
    setSentence(data.english);
    play(data.gloss.length ? data.gloss.join(' ') : data.english);
  };

  const build = async () => {
    if (!world) {
      setSentence(text);
      return play(text);
    }
    setBusy(true);
    try {
      const { data } = await api.post(s.signedIn ? '/api/translate' : '/api/translate/guest', { text, from: from === WORLD_LANGS[0] ? 'auto' : from });
      showResult(data);
    } catch (e) {
      s.notify(errMsg(e, 'Could not translate that text.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const startRec = async () => {
    if (!s.signedIn) {
      const ok = await s.signIn();
      if (!ok) return;
    }
    const type = pickAudioType();
    if (!type || !navigator.mediaDevices) return s.notify('This browser cannot record audio. Type the words instead.', 'error');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 32000 });
      chunks.current = [];
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      r.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const blob = new Blob(chunks.current, { type });
        if (blob.size < 2000) return s.notify('The recording was too short. Hold the phone near the speaker and try again.', 'error');
        setBusy(true);
        try {
          const data64 = await blobToBase64(blob);
          const { data } = await api.post('/api/translate/audio', { data: data64, mimeType: type });
          setText(data.source || '');
          showResult(data);
        } catch (e) {
          s.notify(errMsg(e, 'Could not translate the recording.'), 'error');
        } finally {
          setBusy(false);
        }
      };
      rec.current = r;
      r.start();
      setRecording(true);
      stopTimer.current = window.setTimeout(() => r.state !== 'inactive' && r.stop(), 45000);
    } catch {
      s.notify('Microphone access is blocked. Allow the microphone for this site and try again.', 'error');
    }
  };

  const stopRec = () => {
    window.clearTimeout(stopTimer.current);
    if (rec.current && rec.current.state !== 'inactive') rec.current.stop();
  };

  const covered = items.filter((t) => t.kind === 'sign').length;

  return (
    <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
      <div className="card pad flex flex-col gap-3">
        {world && (
          <label className="field">
            <span>Language</span>
            <select className="select" value={from} onChange={(e) => setFrom(e.target.value)}>
              {WORLD_LANGS.map((l) => <option key={l}>{l}</option>)}
            </select>
          </label>
        )}
        <label className="field">
          <span>{world ? 'Text in any language' : 'Sentence'}</span>
          <textarea className="textarea" value={text} onChange={(e) => setText(e.target.value)} maxLength={world ? 1000 : 400} />
        </label>
        <div className="flex gap-2 flex-wrap">
          <button className="btn btn-primary" onClick={build} disabled={!handsReady || !text.trim() || busy || !!learning}>
            {world ? <Languages size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />} {busy ? 'Translating' : world ? 'Translate to signs' : 'Show in signs'}
          </button>
          {world && (recording ? (
            <button className="btn btn-danger" onClick={stopRec}><Square size={16} aria-hidden="true" /> Stop and translate</button>
          ) : (
            <button className="btn btn-ghost" onClick={startRec} disabled={busy}><Circle size={16} aria-hidden="true" /> Record speech</button>
          ))}
        </div>
        {recording && <p className="chip chip-danger live-dot self-start" role="status">Recording, up to 45 seconds</p>}
        {!handsReady && <p className="hint">Waking up the digital signer.</p>}
        {learning && (
          <div className="learning" role="status" aria-live="polite">
            <div className="flex items-center justify-between gap-3">
              <span className="font-bold">
                {learning.total ? 'Learning new signs, ' + Math.min(learning.done + 1, learning.total) + ' of ' + learning.total : 'Checking the sign library'}
              </span>
              <button className="linkish" onClick={() => (skip.current = true)}>Play now</button>
            </div>
            {learning.word && <p className="hint" style={{ margin: '4px 0 0' }}>The hands are studying {learning.word.toUpperCase()} from the ASL dictionary.</p>}
            <div className="learning-bar" aria-hidden="true"><i style={{ width: (learning.total ? (learning.done / learning.total) * 100 : 8) + '%' }} /></div>
          </div>
        )}
        {world && result && (
          <div className="translation" aria-live="polite">
            <span className="label">{result.language} to English</span>
            <p style={{ margin: '4px 0 0', fontSize: '1.1rem' }}>{result.english}</p>
            {result.gloss.length > 0 && <p className="mono hint" style={{ margin: '8px 0 0' }}>ASL gloss: {result.gloss.join(' ')}</p>}
          </div>
        )}
        {world && <p className="hint" style={{ margin: 0 }}>AI translation into English, then ASL signs in gloss order. It works with most written and spoken languages. For health, legal or money matters, use a qualified interpreter.</p>}
        {items.length > 0 && (
          <>
            <p className="hint">{covered} of {items.length} words are signed with motion captured from real signers. The rest are fingerspelled letter by letter. Small words such as "the" and "is" are left out, as in ASL. {world ? 'Signs follow the ASL gloss order.' : 'Words stay in English order, and real ASL grammar often changes the order.'}</p>
            <ol className="flex flex-wrap gap-2" style={{ listStyle: 'none', padding: 0 }} aria-label="Words to sign">
              {items.map((t, i) => (
                <li key={i}>
                  <button className={'token' + (i === idx ? ' on' : '') + (t.kind === 'sign' ? '' : ' spelled')} onClick={() => jump(i)} aria-current={i === idx ? 'true' : undefined}>
                    {t.text}
                  </button>
                </li>
              ))}
            </ol>
            <p className="hint" style={{ margin: 0 }}>Solid words are signed. Dashed words are fingerspelled.</p>
          </>
        )}
      </div>
      <div>
        {sentence && (
          <section className="mb-6" aria-label="Whole sentence in ASL">
            <h2 className="section-title">The whole sentence in ASL</h2>
            <AslPlayer key={sentence} text={sentence} title={sentence} autoPlay />
          </section>
        )}
        {sentence && <h2 className="section-title">Word by word</h2>}
        <DigitalSigner key={run} items={items} playing={playing} speed={speed} startAt={startAt} onIndex={setIdx} onDone={() => setPlaying(false)} label={items.length ? undefined : 'Digital signer waiting for a sentence'} />
        <div className="signer-bar">
          {items.length > 0 && (playing ? (
            <button className="btn btn-ghost btn-sm" onClick={() => setPlaying(false)}><Pause size={16} aria-hidden="true" /> Pause</button>
          ) : (
            <button className="btn btn-primary btn-sm" onClick={() => (idx >= items.length - 1 ? jump(0) : setPlaying(true))}><Play size={16} aria-hidden="true" /> {idx >= items.length - 1 ? 'Play again' : 'Play'}</button>
          ))}
          <span className="label ml-2">Speed</span>
          {[0.5, 0.75, 1].map((v) => (
            <button key={v} className={'btn btn-sm ' + (speed === v ? 'btn-primary' : 'btn-ghost')} aria-pressed={speed === v} onClick={() => setSpeed(v)}>{v === 1 ? 'Normal' : v === 0.75 ? 'Slower' : 'Slowest'}</button>
          ))}
          {items[idx] && items[idx].kind === 'sign' && (
            <Link to={'/signs?w=' + encodeURIComponent(items[idx].key)} className="btn btn-ghost btn-sm ml-auto"><BookOpen size={16} aria-hidden="true" /> {items[idx].key.toUpperCase()} in the dictionary</Link>
          )}
        </div>
        {!items.length && <p className="hint mt-3">{world ? 'Type or record any language, then translate it to signs.' : 'Type a sentence and press Show in signs.'} The digital signer performs each word.</p>}
      </div>
    </div>
  );
}
