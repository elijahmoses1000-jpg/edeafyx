import { useEffect, useRef, useState } from 'react';
import { Captions, Download, Upload } from 'lucide-react';
import { MAX_VIDEO_MB, captionVideo } from '../lib/signspeak';
import type { Segment } from '../lib/signspeak';
import { errMsg } from '../lib/util';
import FixLine from './FixLine';

const MAX_MB = MAX_VIDEO_MB;

function stamp(s: number, comma: boolean): string {
  const ms = Math.round(s * 1000);
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return p(Math.floor(ms / 3600000)) + ':' + p(Math.floor(ms / 60000) % 60) + ':' + p(Math.floor(ms / 1000) % 60) + (comma ? ',' : '.') + p(ms % 1000, 3);
}
export function toVtt(list: Segment[]): string {
  return 'WEBVTT\n\n' + list.map((s) => stamp(s.start, false) + ' --> ' + stamp(s.end, false) + '\n' + s.text + '\n').join('\n');
}
export function toSrt(list: Segment[]): string {
  return list.map((s, i) => i + 1 + '\n' + stamp(s.start, true) + ' --> ' + stamp(s.end, true) + '\n' + s.text + '\n').join('\n');
}

function save(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const STAGES = { uploading: 'Sending the video', reading: 'Checking the video', captioning: 'IRIS 5 is reading the signing' };

/** Turns a recorded ASL video into timed English captions with iris.5.gaze. */
export default function Captioner() {
  const [file, setFile] = useState<File | null>(null);
  const [src, setSrc] = useState('');
  const [track, setTrack] = useState('');
  const [stage, setStage] = useState<keyof typeof STAGES | ''>('');
  const [segs, setSegs] = useState<Segment[] | null>(null);
  const [now, setNow] = useState(0);
  const [err, setErr] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  useEffect(() => {
    if (!segs) return setTrack('');
    const url = URL.createObjectURL(new Blob([toVtt(segs)], { type: 'text/vtt' }));
    setTrack(url);
    return () => URL.revokeObjectURL(url);
  }, [segs]);

  const pick = (f: File | undefined) => {
    if (!f) return;
    setErr('');
    setSegs(null);
    if (f.size > MAX_MB * 1e6) return setErr('Choose a video under ' + MAX_MB + ' MB.');
    setFile(f);
  };

  const run = async () => {
    if (!file) return;
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setErr('');
    setSegs(null);
    try {
      const t = await captionVideo(file, ac.signal, setStage);
      if (!t.segments.length) setErr('No signing was found in this video. Use a clip where the signer faces the camera and both hands are in view.');
      else setSegs(t.segments);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setErr(errMsg(e, 'This video could not be captioned.'));
    } finally {
      setStage('');
    }
  };

  const base = file ? file.name.replace(/\.[^.]+$/, '') : 'captions';

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
      <div className="card pad flex flex-col gap-3">
        <p style={{ margin: 0 }}>Choose a video of someone signing in ASL. You get English captions with the right times, ready for YouTube, a lesson or a class.</p>
        <label className="btn btn-ghost" style={{ alignSelf: 'flex-start' }}>
          <Upload size={18} aria-hidden="true" /> {file ? 'Choose another video' : 'Choose a video'}
          <input type="file" accept="video/*" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
        </label>
        {src && (
          <video ref={video} src={src} controls playsInline className="caption-video" onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)} aria-label="Your signed video">
            {track && <track key={track} default kind="captions" srcLang="en" label="English" src={track} />}
          </video>
        )}
        {file && <button className="btn btn-primary" onClick={run} disabled={!!stage}><Captions size={18} aria-hidden="true" /> {stage ? STAGES[stage] : 'Write the captions'}</button>}
        {err && <p className="alert alert-danger" role="alert">{err}</p>}
        <p className="hint" style={{ margin: 0 }}>The video goes through EdeafyX to Sign-Speak to be read, and both delete it when the captions are ready. Only upload people who agreed to it.</p>
      </div>
      <div className="card pad" aria-live="polite">
        <div className="flex flex-wrap gap-2 items-center justify-between">
          <span className="label">Captions</span>
          {segs && (
            <span className="flex gap-2">
              <button className="btn btn-ghost btn-sm" onClick={() => save(base + '.vtt', toVtt(segs))}><Download size={16} aria-hidden="true" /> VTT</button>
              <button className="btn btn-ghost btn-sm" onClick={() => save(base + '.srt', toSrt(segs))}><Download size={16} aria-hidden="true" /> SRT</button>
            </span>
          )}
        </div>
        {!segs && <p className="muted mt-3">{stage ? STAGES[stage] + '. A short clip takes about 20 seconds.' : 'Your captions appear here. You can fix any line before you download.'}</p>}
        {segs && (
          <ol className="cue-list">
            {segs.map((s, i) => (
              <li key={s.id || i} className={now >= s.start && now < s.end ? 'on' : ''}>
                <button className="mono linkish" onClick={() => { if (video.current) { video.current.currentTime = s.start; video.current.play().catch(() => undefined); } }} aria-label={'Play from ' + s.start.toFixed(1) + ' seconds'}>{stamp(s.start, false).slice(3, 10)}</button>
                <div>
                  <p>{s.text}</p>
                  <FixLine id={s.id} text={s.text} onFixed={(t) => setSegs((l) => l && l.map((x, k) => (k === i ? { ...x, text: t } : x)))} />
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
