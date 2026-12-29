import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Pause, Play } from 'lucide-react';
import { loadMotions, planSigns } from '../lib/signer';
import { prepareSigns } from '../lib/learnSigns';
import { useSession } from '../lib/session';
import DigitalSigner from './DigitalSigner';

/** The digital signer performs a lesson's key signs in a loop. */
export default function KeySignReel({ title, keySigns }: { title: string; keySigns: string[] }) {
  const s = useSession();
  const [ready, setReady] = useState(false);
  const [idx, setIdx] = useState(0);
  const [startAt, setStartAt] = useState(0);
  const [run, setRun] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    let on = true;
    loadMotions()
      .then(() => on && setReady(true))
      .catch(() => on && setReady(true));
    return () => {
      on = false;
    };
  }, []);

  const [learnedTick, setLearnedTick] = useState(0);
  const items = useMemo(() => (ready ? planSigns(keySigns.join(' ')) : []), [ready, keySigns, learnedTick]); // eslint-disable-line react-hooks/exhaustive-deps

  // Learn any key sign the hands do not know yet, then restart the reel with full signs.
  useEffect(() => {
    if (!ready || !keySigns.length) return;
    let live = true;
    prepareSigns(keySigns.join(' '), { signedIn: s.signedIn, max: 5 })
      .then((r) => {
        if (live && r.added) {
          setLearnedTick((t) => t + 1);
          setRun((x) => x + 1);
        }
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [ready, keySigns]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setIdx(0);
    setStartAt(0);
    setPlaying(true);
    setRun((r) => r + 1);
  }, [title]);

  const cur = items[idx];

  return (
    <div className="reel" style={{ width: 'var(--signer-w)', margin: '0 auto' }}>
      <div className="reel-head">
        <span className="label" style={{ color: 'var(--ink-3)' }}>Key signs for this lesson</span>
        <div className="flex gap-2 flex-wrap items-center">
          {items.map((it, k) => (
            <button
              key={it.text + k}
              className={'token' + (k === idx ? ' on' : '') + (it.kind === 'sign' ? '' : ' spelled')}
              onClick={() => { setIdx(k); setStartAt(k); setRun((r) => r + 1); setPlaying(true); }}
              aria-pressed={k === idx}
            >
              {it.text.toUpperCase()}
            </button>
          ))}
          <button className="btn btn-ghost btn-sm" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause the digital signer' : 'Play the digital signer'}>
            {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
          </button>
        </div>
      </div>
      <DigitalSigner key={run} items={items} playing={playing} loop startAt={startAt} onIndex={setIdx} speed={0.85} />
      {cur && (
        <p className="hint" style={{ margin: '8px 0 0' }}>
          {cur.kind === 'sign' ? 'Signed with motion captured from a real signer. ' : 'Fingerspelled letter by letter. '}
          <Link to={'/signs?w=' + encodeURIComponent(cur.text.toLowerCase())}>Open {cur.text.toUpperCase()} in the dictionary</Link>
        </p>
      )}
    </div>
  );
}
