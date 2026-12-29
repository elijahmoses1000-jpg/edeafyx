import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, ws } from '@appdeploy/client';
import { Heart, MessageCircle, Flag, Trash2, Send } from 'lucide-react';
import type { CommunityPost, CommunityReply } from '../lib/types';
import { useSession } from '../lib/session';
import { Empty, SkeletonList } from '../components/ui';
import { errMsg, roleLabel } from '../lib/util';

const TOPICS = ['General', 'Learning sign', 'Jobs and work', 'Tech and apps', 'Rights and access', 'Business', 'Parents and family', 'Events', 'Wins'];

type Conn = ReturnType<typeof ws.connect>;

function ago(ts: number): string {
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return m + ' min ago';
  const h = Math.round(m / 60);
  if (h < 24) return h + ' h ago';
  const d = Math.round(h / 24);
  return d + ' day' + (d === 1 ? '' : 's') + ' ago';
}

function unwrap(raw: unknown): Record<string, unknown> | null {
  let m: unknown = raw;
  if (typeof m === 'string') {
    try {
      m = JSON.parse(m);
    } catch {
      return null;
    }
  }
  if (!m || typeof m !== 'object') return null;
  const o = m as Record<string, unknown>;
  if (o.event) return o;
  for (const k of ['data', 'payload', 'message']) {
    const inner = o[k];
    if (inner && typeof inner === 'object' && (inner as Record<string, unknown>).event) return inner as Record<string, unknown>;
  }
  return null;
}

export default function Community() {
  const s = useSession();
  const [posts, setPosts] = useState<CommunityPost[] | null>(null);
  const [err, setErr] = useState('');
  const [topic, setTopic] = useState('');
  const [live, setLive] = useState(false);
  const [open, setOpen] = useState<string>('');
  const [replies, setReplies] = useState<Record<string, CommunityReply[]>>({});
  const conn = useRef<Conn | null>(null);
  const topicRef = useRef(topic);
  topicRef.current = topic;
  const me = s.user ? s.user.userId : '';

  const load = useCallback(() => {
    setErr('');
    const qs = new URLSearchParams({ topic, me });
    api
      .get('/api/community/posts?' + qs.toString())
      .then(({ data }) => setPosts(data.posts || []))
      .catch((e) => {
        setErr(errMsg(e, 'Could not load the community. Check your connection.'));
        setPosts((p) => p || []);
      });
  }, [topic, me]);

  useEffect(() => {
    setPosts(null);
    load();
  }, [load]);

  // Catch up on anything missed while the tab was in the background.
  useEffect(() => {
    const onVis = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [load]);

  const handle = useCallback((raw: unknown) => {
    const m = unwrap(raw);
    if (!m) return;
    const id = String(m.id || '');
    if (m.event === 'post' && m.post) {
      const p = m.post as CommunityPost;
      if (topicRef.current && p.topic !== topicRef.current) return;
      setPosts((list) => (list && !list.some((x) => x.id === p.id) ? [{ ...p, mine: false, liked: false }, ...list] : list));
    } else if (m.event === 'like') {
      setPosts((list) => list && list.map((x) => (x.id === id ? { ...x, likes: Number(m.likes) || 0 } : x)));
    } else if (m.event === 'reply') {
      setPosts((list) => list && list.map((x) => (x.id === id ? { ...x, replyCount: Number(m.replyCount) || x.replyCount } : x)));
      const r = m.reply as CommunityReply | undefined;
      if (r) setReplies((all) => (all[id] && !all[id].some((y) => y.id === r.id) ? { ...all, [id]: [...all[id], r] } : all));
    } else if (m.event === 'delete') {
      setPosts((list) => list && list.filter((x) => x.id !== id));
    }
  }, []);

  useEffect(() => {
    let c: Conn;
    try {
      c = ws.connect();
    } catch {
      setLive(false);
      return;
    }
    conn.current = c;
    c.onMessage(handle);
    c.onClose(() => setLive(false));
    c.onError(() => setLive(false));
    c.ready
      .then(() => {
        if (!c.connectionId) return;
        return api.post('/api/community/subscribe', { connection_id: c.connectionId }).then(() => setLive(true));
      })
      .catch(() => setLive(false));
    return () => {
      const cid = c.connectionId;
      if (cid) api.post('/api/community/unsubscribe', { connection_id: cid }).catch(() => undefined);
      c.disconnect();
      conn.current = null;
    };
  }, [handle]);

  const cid = () => (conn.current && conn.current.connectionId) || '';

  const like = async (p: CommunityPost) => {
    if (!s.signedIn) return s.signIn();
    setPosts((list) => list && list.map((x) => (x.id === p.id ? { ...x, liked: !p.liked, likes: p.likes + (p.liked ? -1 : 1) } : x)));
    try {
      const { data } = await api.post('/api/community/posts/' + encodeURIComponent(p.id) + '/like', { connectionId: cid() });
      setPosts((list) => list && list.map((x) => (x.id === p.id ? { ...x, liked: data.liked, likes: data.likes } : x)));
    } catch (e) {
      setPosts((list) => list && list.map((x) => (x.id === p.id ? p : x)));
      s.notify(errMsg(e, 'Could not save your like.'), 'error');
    }
  };

  const toggleThread = (p: CommunityPost) => {
    if (open === p.id) return setOpen('');
    setOpen(p.id);
    if (!replies[p.id]) {
      api
        .get('/api/community/posts/' + encodeURIComponent(p.id) + '/replies')
        .then(({ data }) => setReplies((all) => ({ ...all, [p.id]: data.replies || [] })))
        .catch(() => setReplies((all) => ({ ...all, [p.id]: [] })));
    }
  };

  const remove = async (p: CommunityPost) => {
    try {
      await api.delete('/api/community/posts/' + encodeURIComponent(p.id));
      setPosts((list) => list && list.filter((x) => x.id !== p.id));
      s.notify('Post deleted.', 'ok');
    } catch (e) {
      s.notify(errMsg(e, 'Could not delete the post.'), 'error');
    }
  };

  const report = async (p: CommunityPost) => {
    if (!s.signedIn) return s.signIn();
    try {
      const { data } = await api.post('/api/community/posts/' + encodeURIComponent(p.id) + '/report');
      if (data.hidden) setPosts((list) => list && list.filter((x) => x.id !== p.id));
      s.notify('Thank you. The report was sent to the moderators.', 'ok');
    } catch (e) {
      s.notify(errMsg(e, 'Could not send the report.'), 'error');
    }
  };

  return (
    <div className="wrap py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="eyebrow">Community</span>
          <h1 className="page-title">Meet, ask and share</h1>
          <p className="muted" style={{ maxWidth: '60ch', margin: 0 }}>A live space for Deaf and hard of hearing people, families, interpreters and allies. New posts and replies appear as they happen.</p>
        </div>
        <span className={'chip ' + (live ? 'chip-ok' : 'chip-line')} role="status">
          {live ? <><span className="live-pip" aria-hidden="true" /> Live</> : 'Connecting'}
        </span>
      </div>

      <div className="community mt-6">
        <section aria-label="Posts">
          <Composer onPosted={(p) => setPosts((list) => [p, ...(list || []).filter((x) => x.id !== p.id)])} connectionId={cid} defaultTopic={topic || 'General'} />

          <div className="flex gap-2 flex-wrap mt-5" role="group" aria-label="Filter by topic">
            <button className={'cat-item' + (!topic ? ' on' : '')} aria-pressed={!topic} onClick={() => setTopic('')}>All topics</button>
            {TOPICS.map((t) => (
              <button key={t} className={'cat-item' + (topic === t ? ' on' : '')} aria-pressed={topic === t} onClick={() => setTopic(t)}>{t}</button>
            ))}
          </div>

          <div className="mt-5 flex flex-col gap-3">
            {err && <p className="alert alert-danger">{err} <button className="linkish ml-1" onClick={load}>Try again</button></p>}
            {posts === null ? (
              <SkeletonList count={4} label="Loading posts" />
            ) : posts.length === 0 ? (
              <Empty title={topic ? 'No posts in ' + topic + ' yet' : 'No posts yet'}>Start the conversation. Say hello, ask a question or share a win.</Empty>
            ) : (
              posts.map((p) => (
                <article key={p.id} className="card post">
                  <header className="post-head">
                    <span className="avatar" aria-hidden="true">{p.name.slice(0, 1).toUpperCase()}</span>
                    <div className="min-w-0 flex-1">
                      <p className="post-name">{p.name} <span className="muted" style={{ fontWeight: 400 }}>· {roleLabel(p.role)}</span></p>
                      <p className="post-meta"><span className="chip chip-line" style={{ padding: '1px 8px' }}>{p.topic}</span> <time dateTime={new Date(p.createdAt).toISOString()}>{ago(p.createdAt)}</time></p>
                    </div>
                  </header>
                  <p className="post-text">{p.text}</p>
                  <footer className="post-actions">
                    <button className={'post-btn' + (p.liked ? ' on' : '')} onClick={() => like(p)} aria-pressed={p.liked} aria-label={(p.liked ? 'Remove like. ' : 'Like. ') + p.likes + ' likes'}>
                      <Heart size={18} aria-hidden="true" fill={p.liked ? 'currentColor' : 'none'} /> {p.likes}
                    </button>
                    <button className={'post-btn' + (open === p.id ? ' on' : '')} onClick={() => toggleThread(p)} aria-expanded={open === p.id} aria-label={p.replyCount + ' replies. Show replies'}>
                      <MessageCircle size={18} aria-hidden="true" /> {p.replyCount}
                    </button>
                    <span className="flex-1" />
                    {p.mine || s.isAdmin ? (
                      <button className="post-btn" onClick={() => remove(p)} aria-label="Delete post"><Trash2 size={17} aria-hidden="true" /></button>
                    ) : (
                      <button className="post-btn" onClick={() => report(p)} aria-label="Report post"><Flag size={17} aria-hidden="true" /></button>
                    )}
                  </footer>
                  {open === p.id && <Thread post={p} list={replies[p.id]} onAdded={(r, count) => {
                    setReplies((all) => ({ ...all, [p.id]: [...(all[p.id] || []).filter((x) => x.id !== r.id), r] }));
                    setPosts((list) => list && list.map((x) => (x.id === p.id ? { ...x, replyCount: count } : x)));
                  }} connectionId={cid} />}
                </article>
              ))
            )}
          </div>
        </section>

        <aside className="community-side">
          <div className="card pad">
            <p className="font-bold" style={{ fontFamily: 'var(--font-display)', margin: 0 }}>House rules</p>
            <ol className="rules">
              <li>Be kind. Every sign language and every way of communicating is welcome here.</li>
              <li>No adverts, scams or requests for money.</li>
              <li>Keep private details out of posts, such as phone numbers and addresses.</li>
              <li>Report anything harmful. Three reports hide a post until a moderator checks it.</li>
            </ol>
          </div>
          <div className="stage pad mt-4">
            <p className="font-bold" style={{ fontFamily: 'var(--font-display)', color: '#fff', margin: 0 }}>Need an answer now?</p>
            <p style={{ color: '#c9c3ff', margin: '6px 0 12px', fontSize: '0.95rem' }}>DX answers questions about courses, rights, interpreters and signs in your language.</p>
            <button className="btn btn-teal btn-sm" onClick={() => window.dispatchEvent(new Event('dx:open'))}>Ask DX</button>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Composer({ onPosted, connectionId, defaultTopic }: { onPosted: (p: CommunityPost) => void; connectionId: () => string; defaultTopic: string }) {
  const s = useSession();
  const [text, setText] = useState('');
  const [topic, setTopic] = useState(defaultTopic);
  const [busy, setBusy] = useState(false);

  useEffect(() => setTopic(defaultTopic), [defaultTopic]);

  if (!s.signedIn) {
    return (
      <div className="card pad flex flex-wrap items-center justify-between gap-3">
        <p style={{ margin: 0 }}>Sign in to post, reply and like. Anyone can read.</p>
        <button className="btn btn-primary btn-sm" onClick={() => s.signIn()}>Sign in</button>
      </div>
    );
  }
  if (!s.profile) {
    return (
      <div className="card pad flex flex-wrap items-center justify-between gap-3">
        <p style={{ margin: 0 }}>Finish setting up your account to join the conversation.</p>
        <Link to="/start?next=%2Fcommunity" className="btn btn-primary btn-sm">Set up account</Link>
      </div>
    );
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    try {
      const { data } = await api.post('/api/community/posts', { text, topic, connectionId: connectionId() });
      onPosted(data.post);
      setText('');
      s.reward(data.reward, 'Posted.');
    } catch (err) {
      s.notify(errMsg(err, 'Could not post. Try again.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card pad composer" onSubmit={submit}>
      <label className="sr-only" htmlFor="post-text">Write a post</label>
      <textarea id="post-text" className="textarea" maxLength={1200} value={text} onChange={(e) => setText(e.target.value)} placeholder="Share something with the community" />
      <div className="flex flex-wrap gap-3 items-center justify-between mt-3">
        <label className="flex items-center gap-2">
          <span className="label">Topic</span>
          <select className="select" style={{ width: 'auto', minHeight: 40 }} value={topic} onChange={(e) => setTopic(e.target.value)}>
            {TOPICS.map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
        <div className="flex items-center gap-3">
          <span className="hint mono" aria-live="polite">{text.length} / 1200</span>
          <button className="btn btn-primary btn-sm" disabled={busy || text.trim().length < 3}><Send size={16} aria-hidden="true" /> {busy ? 'Posting' : 'Post'}</button>
        </div>
      </div>
    </form>
  );
}

function Thread({ post, list, onAdded, connectionId }: { post: CommunityPost; list?: CommunityReply[]; onAdded: (r: CommunityReply, count: number) => void; connectionId: () => string }) {
  const s = useSession();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    try {
      const { data } = await api.post('/api/community/posts/' + encodeURIComponent(post.id) + '/replies', { text, connectionId: connectionId() });
      onAdded(data.reply, data.replyCount);
      setText('');
    } catch (err) {
      s.notify(errMsg(err, 'Could not reply. Try again.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="thread">
      {!list ? (
        <div className="skel skel-line" style={{ width: '50%' }} aria-label="Loading replies" />
      ) : list.length === 0 ? (
        <p className="hint" style={{ margin: 0 }}>No replies yet.</p>
      ) : (
        <ul className="flex flex-col gap-2" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {list.map((r) => (
            <li key={r.id} className="reply">
              <p style={{ margin: 0 }}><strong>{r.name}</strong> <span className="hint">{ago(r.createdAt)}</span></p>
              <p style={{ margin: '2px 0 0' }}>{r.text}</p>
            </li>
          ))}
        </ul>
      )}
      {s.signedIn && s.profile ? (
        <form className="flex gap-2 mt-3" onSubmit={submit}>
          <label className="sr-only" htmlFor={'reply-' + post.id}>Write a reply</label>
          <input id={'reply-' + post.id} className="input" maxLength={600} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a reply" />
          <button className="btn btn-primary btn-sm" disabled={busy || text.trim().length < 2} aria-label="Send reply"><Send size={16} aria-hidden="true" /></button>
        </form>
      ) : (
        <p className="hint mt-2" style={{ margin: 0 }}>Sign in and set up your account to reply.</p>
      )}
    </div>
  );
}
