import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '@appdeploy/client';
import { Search, Hand, MessagesSquare } from 'lucide-react';
import { loadSigns, search, sourcesFor, wordCount } from '../lib/signs';
import { useSession } from '../lib/session';
import SignPlayer from '../components/SignPlayer';
import { Fingerspell } from '../components/HandShape';
import DigitalSigner from '../components/DigitalSigner';
import { hasMotion, loadMotions, planSigns } from '../lib/signer';
import type { SignItem } from '../lib/signer';
import { prepareSigns } from '../lib/learnSigns';
import { Loading } from '../components/ui';

const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export default function Dictionary() {
  const s = useSession();
  const [params, setParams] = useSearchParams();
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState('');
  const [q, setQ] = useState(params.get('q') || '');
  const [word, setWord] = useState<string>(params.get('w') || '');
  const [lib, setLib] = useState<Set<string>>(new Set());
  const [onlySigned, setOnlySigned] = useState(false);
  const counted = useRef<Set<string>>(new Set());
  const playerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    Promise.all([loadSigns(), loadMotions().catch(() => ({}))])
      .then(() => setReady(true))
      .catch(() => setErr('The dictionary did not load. Check your connection and refresh.'));
    // Words the shared library already signs in full.
    api
      .get('/api/motion/index')
      .then(({ data }) => setLib(new Set<string>(Array.isArray(data && data.words) ? data.words : [])))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const w = params.get('w');
    if (w) setWord(w.toLowerCase());
  }, [params]);

  // A link straight to a word (from a lesson, the tutor or captions) shows that word first on small screens.
  useEffect(() => {
    if (ready && params.get('w') && window.innerWidth < 960) {
      window.setTimeout(() => playerRef.current?.scrollIntoView({ block: 'start' }), 60);
    }
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const isSigned = (w: string) => lib.has(w) || hasMotion(w);
  const canLearn = (w: string) => sourcesFor(w).some((x) => x.kind === 'video' && (x.site === 'Spread The Sign' || x.site === 'ASL Deafined'));
  const signedCount = useMemo(() => (ready ? search('', 5000).filter(isSigned).length : 0), [ready, lib]); // eslint-disable-line react-hooks/exhaustive-deps
  // Every word is listed. A single letter shows the words that start with it.
  const results = useMemo(() => {
    if (!ready) return [];
    const t = q.trim().toLowerCase();
    let list = /^[a-z]$/.test(t) ? search('', 5000).filter((w) => w.startsWith(t)) : search(t, 5000);
    if (onlySigned) list = list.filter(isSigned);
    return list;
  }, [q, ready, onlySigned, lib]); // eslint-disable-line react-hooks/exhaustive-deps
  const typed = q.trim().toLowerCase().replace(/[^a-z' ]/g, ' ').replace(/\s+/g, ' ').trim();
  const typedIsWord = ready && !!typed && search(typed, 1)[0] === typed;
  const sources = useMemo(() => (ready && word ? sourcesFor(word) : []), [word, ready]);
  const [plan, setPlan] = useState<SignItem[]>([]);
  const [studying, setStudying] = useState(false);

  // Sign the word at once if the signer knows it; otherwise learn it from the dictionary video first.
  useEffect(() => {
    if (!ready || !word) {
      setPlan([]);
      return;
    }
    let live = true;
    const now = planSigns(word);
    setPlan(now);
    if (now.every((x) => x.kind === 'sign')) return;
    setStudying(true);
    prepareSigns(word, { signedIn: s.signedIn, max: 2 })
      .catch(() => undefined)
      .finally(() => {
        if (!live) return;
        setStudying(false);
        const next = planSigns(word);
        setPlan(next);
        if (next.length === 1 && next[0].kind === 'sign') setLib((old) => new Set(old).add(word));
      });
    return () => {
      live = false;
    };
  }, [word, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = (w: string) => {
    setWord(w);
    setParams(q ? { q, w } : { w }, { replace: true });
    window.setTimeout(() => {
      const el = playerRef.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      if (window.innerWidth < 960) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
    if (s.signedIn && !counted.current.has(w)) {
      counted.current.add(w);
      api.post('/api/progress/lookup').then(({ data }) => s.reward(data.reward)).catch(() => undefined);
    }
  };

  if (err) return <div className="wrap py-10"><p className="alert alert-danger">{err}</p></div>;

  return (
    <div className="wrap py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="eyebrow">Sign dictionary</span>
          <h1 className="page-title">Look up a sign</h1>
          <p className="muted" style={{ maxWidth: '64ch', margin: 0 }}>
            Every word in the dictionary is signed by the digital hand. Words with a full sign show the real movement; any other word or name you type is fingerspelled letter by letter. Nigerian Sign Language grew from ASL and shares many signs, though some local signs differ.
          </p>
        </div>
        <div className="flex gap-2 flex-wrap items-center">
          {ready && (
            <span className="dict-stats" aria-live="polite">
              <b>{wordCount().toLocaleString()}</b> words<span aria-hidden="true">·</span><b>{signedCount.toLocaleString()}</b> full signs
            </span>
          )}
          <Link to="/lab" className="btn btn-ghost btn-sm"><Hand size={16} aria-hidden="true" /> Practise in the Sign Lab</Link>
          <Link to="/talk" className="btn btn-ghost btn-sm"><MessagesSquare size={16} aria-hidden="true" /> Turn text into signs</Link>
        </div>
      </div>

      <div className="dict-grid mt-6">
        <section aria-label="Word list">
          <div className="card pad" role="search">
            <label className="field">
              <span>Search words</span>
              <span className="relative">
                <Search size={18} className="absolute" style={{ left: 12, top: 15 }} aria-hidden="true" />
                <input
                  className="input"
                  style={{ paddingLeft: 38 }}
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && typed) open(results[0] || typed);
                  }}
                  placeholder="Any word, name or short phrase"
                  autoFocus={!word}
                />
              </span>
            </label>
            {typed && !typedIsWord && (
              <button className="btn btn-primary btn-sm mt-3" onClick={() => open(typed)}>
                <Hand size={16} aria-hidden="true" /> Sign "{typed}" with the digital hand
              </button>
            )}
            <div className="flex flex-wrap gap-2 mt-3" role="group" aria-label="Show">
              <button className={'chip-toggle' + (!onlySigned ? ' on' : '')} aria-pressed={!onlySigned} onClick={() => setOnlySigned(false)}>All words</button>
              <button className={'chip-toggle' + (onlySigned ? ' on' : '')} aria-pressed={onlySigned} onClick={() => setOnlySigned(true)}>Full signs only</button>
              {q && <button className="chip-toggle" onClick={() => setQ('')}>Clear</button>}
            </div>
            <div className="flex flex-wrap gap-1 mt-3" aria-label="Jump to a letter">
              {ALPHA.map((a) => (
                <button key={a} className={'alpha-btn' + (q.toUpperCase() === a ? ' on' : '')} onClick={() => setQ(a.toLowerCase())} aria-label={'Words starting with ' + a}>
                  {a}
                </button>
              ))}
            </div>
          </div>
          <div className="card mt-3 word-list" role="listbox" aria-label="Matching words">
            {!ready ? (
              <Loading label="Loading the dictionary" />
            ) : results.length === 0 ? (
              <p className="muted pad">
                {onlySigned ? 'No full sign matches yet.' : 'That word is not in the dictionary list.'}
              </p>
            ) : (
              <>
                <p className="word-count">{results.length.toLocaleString()} {results.length === 1 ? 'word' : 'words'}</p>
                {results.map((w) => (
                  <button key={w} role="option" aria-selected={w === word} className={'word-row' + (w === word ? ' on' : '')} onClick={() => open(w)}>
                    <span>{w}</span>
                    {isSigned(w) ? (
                      <span className="word-tag">Full sign</span>
                    ) : canLearn(w) ? (
                      <span className="word-tag soon">Learns on open</span>
                    ) : (
                      <span className="word-tag spelled">Spelled</span>
                    )}
                  </button>
                ))}
              </>
            )}
          </div>
        </section>

        <section aria-live="polite" ref={playerRef} tabIndex={-1} style={{ outline: 'none', scrollMarginTop: 84 }}>
          {!word ? (
            <div className="stage pad-lg text-center">
              <span className="eyebrow" style={{ color: '#7cf2e8' }}>Pick a word</span>
              <p className="stage-title">The digital signer shows each sign slowly and on repeat so you can copy it.</p>
              <div className="mt-6 flex justify-center"><Fingerspell word="SIGN" dark size={150} speed={900} /></div>
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              <div>
                <span className="eyebrow">ASL sign</span>
                <h2 className="page-title" style={{ margin: '4px 0 0', textTransform: 'uppercase', letterSpacing: '0.02em' }}>{word}</h2>
              </div>
              <DigitalSigner key={word + (plan.some((x) => x.kind === 'sign') ? '-s' : '-f')} items={plan} loop speed={0.85} />
              <p className="hint" style={{ margin: 0 }} aria-live="polite">
                {studying
                  ? 'The hands are learning this sign from the dictionary video. They fingerspell it until it is ready.'
                  : plan.some((x) => x.kind === 'sign')
                    ? 'The digital signer performs this sign with motion captured from a real signer.'
                    : sources.length
                      ? 'The digital signer fingerspells this word. No dictionary video could be read for a full sign.'
                      : 'The digital signer fingerspells this letter by letter.'}
              </p>
              {sources.length > 0 ? (
                <details className="card pad">
                  <summary className="font-bold cursor-pointer">Watch a human signer</summary>
                  <div className="mt-3"><SignPlayer word={word} sources={sources} /></div>
                </details>
              ) : (
                <p className="alert">This word is not in the video dictionary yet.</p>
              )}
              <div className="stage pad-lg">
                <div className="flex justify-between items-center flex-wrap gap-2">
                  <span className="eyebrow" style={{ color: '#7cf2e8' }}>Fingerspell it</span>
                  <span style={{ color: '#c9c3ff', fontSize: '0.9rem' }}>Handshapes traced from recorded hands</span>
                </div>
                <div className="mt-4 flex justify-center">
                  <Fingerspell key={word} word={word} dark size={170} speed={850} />
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
