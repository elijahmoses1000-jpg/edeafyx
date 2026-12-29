import { useEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '@appdeploy/client';
import { ArrowUp, X, RotateCcw, BookOpen } from 'lucide-react';
import { useSession } from '../lib/session';
import { errMsg } from '../lib/util';

interface Msg {
  role: 'user' | 'dx';
  text: string;
  signs?: string[];
  pages?: { to: string; label: string }[];
  courses?: { id: string; title: string; category: string; level: string }[];
  error?: boolean;
}

const STARTERS = [
  'Which course should I start with to get a job?',
  'How do I ask my employer for an interpreter?',
  'Teach me to sign hello and thank you',
  'Abeg, which course go help me find work?',
  'Comment réserver un interprète ?',
  'What are my rights under the 2018 disability act?'
];

const KEY = 'edeafyx.dx';

function loadHistory(): Msg[] {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw) return (JSON.parse(raw) as Msg[]).slice(-30);
  } catch {
    /* storage unavailable */
  }
  return [];
}

export function DXChat({ embedded = false, onClose }: { embedded?: boolean; onClose?: () => void }) {
  const s = useSession();
  const loc = useLocation();
  const [msgs, setMsgs] = useState<Msg[]>(loadHistory);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(msgs.slice(-30)));
    } catch {
      /* storage unavailable */
    }
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [msgs, busy]);

  useEffect(() => {
    input.current?.focus();
  }, []);

  const send = async (raw: string) => {
    const message = raw.trim();
    if (!message || busy) return;
    const history = msgs.filter((m) => !m.error).slice(-10).map((m) => ({ role: m.role, text: m.text }));
    setMsgs((m) => [...m, { role: 'user', text: message }]);
    setText('');
    setBusy(true);
    try {
      const { data } = await api.post(s.signedIn ? '/api/dx' : '/api/dx/guest', { message, history, page: loc.pathname });
      setMsgs((m) => [...m, { role: 'dx', text: data.reply, signs: data.signs, pages: data.pages, courses: data.courses }]);
    } catch (e) {
      setMsgs((m) => [...m, { role: 'dx', text: errMsg(e, 'DX could not reply. Check your connection and try again.'), error: true }]);
    } finally {
      setBusy(false);
      window.setTimeout(() => input.current?.focus(), 30);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    send(text);
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send(text);
    }
  };

  return (
    <div className={'dx' + (embedded ? ' dx-embedded' : '')} role={embedded ? undefined : 'dialog'} aria-label="DX assistant" aria-modal={embedded ? undefined : false}>
      <header className="dx-head">
        <span className="dx-badge" aria-hidden="true">DX</span>
        <div className="flex-1 min-w-0">
          <p className="dx-title">DX</p>
          <p className="dx-sub">Your Deaf access assistant. Ask in any language.</p>
        </div>
        {msgs.length > 0 && (
          <button className="icon-btn" onClick={() => setMsgs([])} aria-label="Start a new conversation" title="New conversation">
            <RotateCcw size={18} aria-hidden="true" />
          </button>
        )}
        {onClose && (
          <button className="icon-btn" onClick={onClose} aria-label="Close DX">
            <X size={20} aria-hidden="true" />
          </button>
        )}
      </header>

      <div className="dx-log" ref={log} aria-live="polite">
        {msgs.length === 0 ? (
          <div className="dx-empty">
            <p className="font-bold" style={{ fontFamily: 'var(--font-display)', fontSize: '1.15rem', margin: 0 }}>What do you need today?</p>
            <p className="muted" style={{ margin: '4px 0 14px', fontSize: '0.95rem' }}>DX finds courses, explains your rights, helps you write messages and shows you signs. Replies come in your language.</p>
            <div className="flex flex-col gap-2">
              {STARTERS.map((t) => (
                <button key={t} className="phrase" onClick={() => send(t)}>{t}</button>
              ))}
            </div>
          </div>
        ) : (
          msgs.map((m, i) => (
            <div key={i} className={'dx-msg ' + m.role + (m.error ? ' err' : '')}>
              <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{m.text}</p>
              {m.signs && m.signs.length > 0 && (
                <div className="dx-row">
                  <span className="dx-label">Signs</span>
                  {m.signs.map((w) => (
                    <Link key={w} to={'/signs?w=' + encodeURIComponent(w)} className="gloss-chip" onClick={onClose}>{w.toUpperCase()}</Link>
                  ))}
                </div>
              )}
              {m.courses && m.courses.length > 0 && (
                <div className="dx-courses">
                  {m.courses.map((c) => (
                    <Link key={c.id} to={'/courses/' + c.id} className="dx-course" onClick={onClose}>
                      <BookOpen size={16} aria-hidden="true" />
                      <span className="min-w-0">
                        <span className="block font-bold truncate">{c.title}</span>
                        <span className="block muted truncate" style={{ fontSize: '0.8rem' }}>{c.category} · {c.level}</span>
                      </span>
                    </Link>
                  ))}
                </div>
              )}
              {m.pages && m.pages.length > 0 && (
                <div className="dx-row">
                  {m.pages.map((p) => (
                    <Link key={p.to} to={p.to} className="btn btn-ghost btn-sm" onClick={onClose}>{p.label}</Link>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
        {busy && (
          <div className="dx-msg dx typing" role="status">
            <span className="sr-only">DX is writing</span>
            <i /><i /><i />
          </div>
        )}
      </div>

      <form className="dx-form" onSubmit={submit}>
        <label className="sr-only" htmlFor="dx-input">Message DX</label>
        <textarea
          id="dx-input"
          ref={input}
          className="textarea"
          rows={1}
          maxLength={800}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKey}
          placeholder="Type in any language"
        />
        <button className="btn btn-primary dx-send" disabled={busy || !text.trim()} aria-label="Send">
          <ArrowUp size={20} aria-hidden="true" />
        </button>
      </form>
      <p className="dx-foot">DX can make mistakes. It gives general information, not medical, legal or money advice.</p>
    </div>
  );
}

export default function DXLauncher() {
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener('dx:open', onOpen);
    return () => window.removeEventListener('dx:open', onOpen);
  }, []);

  if (loc.pathname === '/dx') return null;

  const close = () => {
    setOpen(false);
    window.setTimeout(() => btn.current?.focus(), 20);
  };

  return (
    <>
      {open && <DXChat onClose={close} />}
      {!open && (
        <button ref={btn} className="dx-launch" onClick={() => setOpen(true)} aria-label="Ask DX, the assistant">
          <span className="dx-badge sm" aria-hidden="true">DX</span>
          <span className="dx-launch-text">Ask DX</span>
        </button>
      )}
    </>
  );
}
