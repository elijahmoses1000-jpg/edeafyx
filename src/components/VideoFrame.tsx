import { useEffect, useRef, useState } from 'react';
import { useSession } from '../lib/session';
import KeySignReel from './KeySignReel';

function embedUrl(url: string): { kind: 'youtube' | 'vimeo' | 'file' | 'none'; src: string } {
  if (!url) return { kind: 'none', src: '' };
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/);
  if (yt) return { kind: 'youtube', src: 'https://www.youtube-nocookie.com/embed/' + yt[1] + '?cc_load_policy=1&rel=0&modestbranding=1' };
  const vm = url.match(/vimeo\.com\/(\d+)/);
  if (vm) return { kind: 'vimeo', src: 'https://player.vimeo.com/video/' + vm[1] + '?texttrack=en' };
  return { kind: 'file', src: url };
}

export default function VideoFrame({ url, title, keySigns, caption }: { url: string; title: string; keySigns: string[]; caption?: string }) {
  const { settings, updateSettings } = useSession();
  const v = embedUrl(url);
  const ref = useRef<HTMLVideoElement>(null);
  const [speed, setSpeed] = useState(1);

  useEffect(() => {
    if (ref.current) ref.current.playbackRate = speed;
  }, [speed, url]);

  const reel = v.kind === 'none' && keySigns.length > 0;

  return (
    <figure style={{ margin: 0 }}>
      {reel ? (
        <KeySignReel title={title} keySigns={keySigns} />
      ) : (
      <div className="signer">
        {v.kind === 'youtube' || v.kind === 'vimeo' ? (
          <iframe src={v.src} title={'Signed video: ' + title} allow="fullscreen; picture-in-picture" allowFullScreen />
        ) : v.kind === 'file' ? (
          <video ref={ref} src={v.src} controls playsInline preload="metadata" aria-label={'Signed video: ' + title} />
        ) : (
          <div className="signer-empty">
            <span className="eyebrow" style={{ color: '#7cf2e8' }}>Sign glossary for this lesson</span>
            <p className="font-bold" style={{ fontFamily: 'var(--font-display)', fontSize: '1.5rem', margin: '6px 0 0', color: '#fff' }}>{title}</p>
            {keySigns.length > 0 && (
              <div className="gloss" aria-label="Key signs">
                {keySigns.map((k) => (
                  <span key={k} className="gloss-tag">{k}</span>
                ))}
              </div>
            )}
            <p style={{ margin: '12px 0 0', fontSize: '0.92rem', opacity: 0.9 }}>The course team has not added a signed video to this lesson yet. Read the transcript below.</p>
          </div>
        )}
      </div>
      )}
      {settings.captions && caption && <figcaption className="captionbar">{caption}</figcaption>}
      <div className="flex flex-wrap gap-2 items-center mt-3 no-print" style={{ width: 'var(--signer-w)', margin: '12px auto 0' }}>
        <span className="label mr-1">Signer size</span>
        {(['s', 'm', 'l'] as const).map((sz) => (
          <button key={sz} className={'btn btn-sm ' + (settings.signer === sz ? 'btn-primary' : 'btn-ghost')} aria-pressed={settings.signer === sz} onClick={() => updateSettings({ signer: sz })}>
            {sz === 's' ? 'Small' : sz === 'm' ? 'Medium' : 'Large'}
          </button>
        ))}
        <button className={'btn btn-sm ' + (settings.captions ? 'btn-primary' : 'btn-ghost')} aria-pressed={settings.captions} onClick={() => updateSettings({ captions: !settings.captions })}>
          Caption bar {settings.captions ? 'on' : 'off'}
        </button>
        {v.kind === 'file' && (
          <label className="flex items-center gap-2 ml-auto">
            <span className="label">Speed</span>
            <select className="select" style={{ minHeight: 40, width: 'auto' }} value={speed} onChange={(e) => setSpeed(parseFloat(e.target.value))}>
              <option value={0.5}>0.5x</option>
              <option value={0.75}>0.75x</option>
              <option value={1}>1x</option>
              <option value={1.25}>1.25x</option>
            </select>
          </label>
        )}
      </div>
    </figure>
  );
}
