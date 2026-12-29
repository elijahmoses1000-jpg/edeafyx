import { useEffect, useRef, useState } from 'react';
import { api } from '@appdeploy/client';
import { Send } from 'lucide-react';
import type { ChatMessage } from '../lib/types';
import { useSession } from '../lib/session';
import { errMsg, fmtTime, roleLabel } from '../lib/util';

export default function Chat({ courseId }: { courseId: string }) {
  const s = useSession();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [sending, setSending] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const lastCount = useRef(0);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const { data } = await api.get('/api/courses/' + courseId + '/chat');
        if (!alive) return;
        setMessages(data.messages || []);
        setErr('');
      } catch (e) {
        if (alive) setErr(errMsg(e, 'Could not load the chat.'));
      }
    };
    load();
    const t = window.setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, 6000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [courseId]);

  useEffect(() => {
    if (messages.length !== lastCount.current && logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
      lastCount.current = messages.length;
    }
  }, [messages]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    setSending(true);
    try {
      const { data } = await api.post('/api/courses/' + courseId + '/chat', { text: t });
      setMessages((m) => [...m, data.message]);
      setText('');
    } catch (e2) {
      s.notify(errMsg(e2, 'Message not sent.'), 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="card pad" aria-labelledby="chat-title">
      <h2 id="chat-title" className="section-title">Course chat</h2>
      <p className="muted" style={{ marginTop: -8 }}>Talk with your cohort and the course team. Messages from the last three days show here.</p>
      {err && <p className="alert alert-danger mb-3">{err}</p>}
      <div className="chat-log" ref={logRef} role="log" aria-live="polite" aria-label="Chat messages">
        {messages.length === 0 && <p className="muted text-center my-auto">No messages yet. Say hello to your classmates.</p>}
        {messages.map((m, i) => {
          const me = s.user && m.userId === s.user.userId;
          return (
            <div key={i} className={'bubble' + (me ? ' me' : '')}>
              <div className="who">
                {me ? 'You' : m.name} <span style={{ opacity: 0.8 }}>· {roleLabel(m.role)} · {fmtTime(m.createdAt)}</span>
              </div>
              <div>{m.text}</div>
            </div>
          );
        })}
      </div>
      <form className="flex gap-2 mt-3" onSubmit={send}>
        <label htmlFor="chat-input" className="sr-only">Message</label>
        <input id="chat-input" className="input" value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} placeholder="Write a message" />
        <button className="btn btn-primary" disabled={sending || !text.trim()} aria-label="Send message">
          <Send size={18} aria-hidden="true" /> <span className="hidden sm:inline">Send</span>
        </button>
      </form>
    </section>
  );
}
