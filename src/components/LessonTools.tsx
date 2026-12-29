import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@appdeploy/client';
import { Sparkles, PenLine, Send, Star, Megaphone } from 'lucide-react';
import { useSession } from '../lib/session';
import { errMsg, fmtDate } from '../lib/util';

interface QA {
  q: string;
  a: string;
  signs: string[];
}

/** Ask the tutor about the lesson, and keep private notes. */
export function LessonTools({ enrollmentId, courseId, lessonId, lessonTitle }: { enrollmentId: string; courseId: string; lessonId: string; lessonTitle: string }) {
  const s = useSession();
  const [tab, setTab] = useState<'tutor' | 'notes'>('tutor');
  const [question, setQuestion] = useState('');
  const [thread, setThread] = useState<QA[]>([]);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const loadedFor = useRef('');
  const timer = useRef(0);
  const pending = useRef<{ courseId: string; lessonId: string; text: string } | null>(null);

  useEffect(() => {
    setThread([]);
    setQuestion('');
    loadedFor.current = '';
    api
      .get('/api/notes/' + courseId)
      .then(({ data }) => {
        const n = (data.notes || []).find((x: { lessonId: string }) => x.lessonId === lessonId);
        setNote(n ? n.text : '');
        loadedFor.current = lessonId;
        setSaved('idle');
      })
      .catch(() => {
        loadedFor.current = lessonId;
      });
    return () => {
      // Save any note still waiting when the learner moves to another lesson.
      window.clearTimeout(timer.current);
      const p = pending.current;
      pending.current = null;
      if (p) api.put('/api/notes/' + p.courseId + '/' + p.lessonId, { text: p.text }).catch(() => undefined);
    };
  }, [courseId, lessonId]);

  const saveNote = (text: string) => {
    setNote(text);
    if (loadedFor.current !== lessonId) return;
    window.clearTimeout(timer.current);
    setSaved('saving');
    pending.current = { courseId, lessonId, text };
    timer.current = window.setTimeout(() => {
      pending.current = null;
      api
        .put('/api/notes/' + courseId + '/' + lessonId, { text })
        .then(() => setSaved('saved'))
        .catch(() => setSaved('error'));
    }, 700);
  };

  const ask = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (q.length < 3) return;
    setAsking(true);
    try {
      const { data } = await api.post('/api/enrollments/' + enrollmentId + '/tutor', { lessonId, question: q });
      setThread((t) => [...t, { q, a: data.answer, signs: data.signs || [] }]);
      setQuestion('');
    } catch (e2) {
      s.notify(errMsg(e2, 'The tutor could not answer right now.'), 'error');
    } finally {
      setAsking(false);
    }
  };

  return (
    <section className="card pad" aria-label="Lesson tools">
      <div className="flex gap-2 flex-wrap" role="tablist" aria-label="Lesson tools">
        <button role="tab" aria-selected={tab === 'tutor'} className={'btn btn-sm ' + (tab === 'tutor' ? 'btn-primary' : 'btn-ghost')} onClick={() => setTab('tutor')}>
          <Sparkles size={16} aria-hidden="true" /> Ask the tutor
        </button>
        <button role="tab" aria-selected={tab === 'notes'} className={'btn btn-sm ' + (tab === 'notes' ? 'btn-primary' : 'btn-ghost')} onClick={() => setTab('notes')}>
          <PenLine size={16} aria-hidden="true" /> My notes
        </button>
      </div>

      {tab === 'tutor' ? (
        <div className="mt-4 flex flex-col gap-3">
          <p className="hint" style={{ margin: 0 }}>Ask about "{lessonTitle}". Answers use short, plain English and list the key signs to look up.</p>
          {thread.map((t, i) => (
            <div key={i} className="flex flex-col gap-2">
              <p className="bubble me" style={{ alignSelf: 'flex-end', margin: 0 }}>{t.q}</p>
              <div className="bubble tutor-bubble">
                <p style={{ margin: 0 }}>{t.a}</p>
                {t.signs.length > 0 && (
                  <div className="flex gap-2 flex-wrap mt-2">
                    {t.signs.map((g) => (
                      <Link key={g} to={'/signs?w=' + encodeURIComponent(g.toLowerCase())} className="gloss-chip">{g}</Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
          <form className="flex gap-2" onSubmit={ask}>
            <label htmlFor="tutor-q" className="sr-only">Your question</label>
            <input id="tutor-q" className="input" value={question} maxLength={500} onChange={(e) => setQuestion(e.target.value)} placeholder="For example: what is two step verification?" />
            <button className="btn btn-primary" disabled={asking || question.trim().length < 3} aria-label="Ask">
              <Send size={18} aria-hidden="true" /> <span className="hidden sm:inline">{asking ? 'Thinking' : 'Ask'}</span>
            </button>
          </form>
        </div>
      ) : (
        <div className="mt-4">
          <label className="field">
            <span>Notes for this lesson (only you can see them)</span>
            <textarea className="textarea" value={note} maxLength={4000} onChange={(e) => saveNote(e.target.value)} placeholder="Signs to practise, questions for your cohort" />
          </label>
          <p className="hint mt-1" aria-live="polite">{saved === 'saving' ? 'Saving' : saved === 'saved' ? 'Saved' : saved === 'error' ? 'Not saved. Check your connection.' : ''}</p>
        </div>
      )}
    </section>
  );
}

export function Announcements({ courseId }: { courseId: string }) {
  const [list, setList] = useState<{ id: string; text: string; createdAt: number; orgName: string }[]>([]);
  useEffect(() => {
    api.get('/api/courses/' + courseId + '/announcements').then(({ data }) => setList(data.announcements || [])).catch(() => setList([]));
  }, [courseId]);
  if (!list.length) return null;
  const a = list[0];
  return (
    <div className="announce" role="note">
      <Megaphone size={20} aria-hidden="true" className="flex-none" />
      <div>
        <div className="font-bold">{a.orgName} · {fmtDate(a.createdAt)}</div>
        <p style={{ margin: 0 }}>{a.text}</p>
      </div>
    </div>
  );
}

export function StarInput({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="flex gap-1" role="radiogroup" aria-label="Stars">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={n + ' star' + (n > 1 ? 's' : '')} className="star-btn" onClick={() => onChange(n)}>
          <Star size={26} fill={n <= value ? '#ffb020' : 'none'} stroke={n <= value ? '#8a5a00' : '#4a4f70'} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}

export function CourseReview({ courseId }: { courseId: string }) {
  const s = useSession();
  const [stars, setStars] = useState(0);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stars) {
      s.notify('Choose how many stars first.', 'error');
      return;
    }
    setBusy(true);
    try {
      await api.post('/api/courses/' + courseId + '/reviews', { stars, text });
      setDone(true);
      s.reward({ gained: 0, xp: 0, newBadges: [], questBonus: 0, streak: 0 }, 'Thanks for your review.');
    } catch (e2) {
      s.notify(errMsg(e2), 'error');
    } finally {
      setBusy(false);
    }
  };

  if (done) return <p className="card pad hint" style={{ margin: 0 }}>Your review is on the course page. You can change it any time.</p>;
  return (
    <form className="card pad flex flex-col gap-3" onSubmit={submit}>
      <span className="label">Rate this course</span>
      <StarInput value={stars} onChange={setStars} />
      <label className="field">
        <span className="sr-only">Review</span>
        <textarea className="textarea" style={{ minHeight: 80 }} value={text} maxLength={800} onChange={(e) => setText(e.target.value)} placeholder="What helped you most?" />
      </label>
      <button className="btn btn-ghost btn-sm self-start" disabled={busy}>Post review</button>
    </form>
  );
}
