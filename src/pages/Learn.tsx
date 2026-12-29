import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '@appdeploy/client';
import { Check, Lock, ChevronLeft, ChevronRight, Award, ClipboardCheck, PlayCircle, ListChecks } from 'lucide-react';
import type { Enrollment, Gates, LearnerCourse, PublicCourse } from '../lib/types';
import { useSession } from '../lib/session';
import { Loading, Ribbon } from '../components/ui';
import VideoFrame from '../components/VideoFrame';
import AslPlayer from '../components/AslPlayer';
import Quiz from '../components/Quiz';
import type { QuizResult } from '../components/Quiz';
import Chat from '../components/Chat';
import { Announcements, CourseReview, LessonTools } from '../components/LessonTools';
import { errMsg, fmtDate } from '../lib/util';

type Step =
  | { kind: 'pre' }
  | { kind: 'lesson'; m: number; l: number }
  | { kind: 'quiz'; m: number }
  | { kind: 'mid' }
  | { kind: 'final' };

function stepKey(s: Step): string {
  if (s.kind === 'lesson') return 'l' + s.m + '-' + s.l;
  if (s.kind === 'quiz') return 'q' + s.m;
  return s.kind;
}

export default function Learn() {
  const { id = '' } = useParams();
  const s = useSession();
  const [enr, setEnr] = useState<Enrollment | null>(null);
  const [course, setCourse] = useState<LearnerCourse | null>(null);
  const [gates, setGates] = useState<Gates | null>(null);
  const [waitInfo, setWaitInfo] = useState<{ pos: number; course: PublicCourse } | null>(null);
  const [err, setErr] = useState('');
  const [step, setStep] = useState<Step | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<(QuizResult & { passed?: boolean; total?: number; kind: string }) | null>(null);
  const [attemptKey, setAttemptKey] = useState(0);
  const [line, setLine] = useState(0);
  const [clock, setClock] = useState(Date.now());

  useEffect(() => {
    const t = window.setInterval(() => setClock(Date.now()), 15000);
    return () => window.clearInterval(t);
  }, []);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/api/enrollments/' + id);
      if (data.waitPos !== undefined) {
        setWaitInfo({ pos: data.waitPos, course: data.course });
        return null;
      }
      setEnr(data.enrollment);
      setCourse(data.course);
      setGates(data.gates);
      return data as { enrollment: Enrollment; course: LearnerCourse; gates: Gates };
    } catch (e) {
      setErr(errMsg(e, 'Could not open this course.'));
      return null;
    }
  }, [id]);

  const steps = useMemo<Step[]>(() => {
    if (!course) return [];
    const list: Step[] = [];
    if (course.preEval.length) list.push({ kind: 'pre' });
    const mid = Math.ceil(course.modules.length / 2);
    course.modules.forEach((m, mi) => {
      m.lessons.forEach((_, li) => list.push({ kind: 'lesson', m: mi, l: li }));
      if (m.mcqs.length) list.push({ kind: 'quiz', m: mi });
      if (course.midEval.length && course.modules.length > 1 && mi === mid - 1) list.push({ kind: 'mid' });
    });
    if (course.finalEval.length) list.push({ kind: 'final' });
    return list;
  }, [course]);

  const isDone = useCallback(
    (st: Step): boolean => {
      if (!enr || !course) return false;
      if (st.kind === 'pre') return !!enr.pre;
      if (st.kind === 'mid') return !!enr.mid;
      if (st.kind === 'final') return enr.status === 'CERTIFIED';
      if (st.kind === 'lesson') return enr.lessonsDone.includes(course.modules[st.m].lessons[st.l].id);
      const ms = enr.modules[course.modules[st.m].id];
      return !!ms && ms.attempts > 0;
    },
    [enr, course]
  );

  const isOpen = useCallback(
    (st: Step): boolean => {
      if (!enr || !course || !gates) return false;
      if (st.kind === 'pre') return true;
      if (course.preEval.length && !enr.pre) return false;
      if (st.kind === 'mid') return gates.midReady;
      if (st.kind === 'final') return gates.finalReady;
      if (!gates.unlocked[st.m]) return false;
      if (st.kind === 'quiz') return course.modules[st.m].lessons.every((l) => enr.lessonsDone.includes(l.id));
      return true;
    },
    [enr, course, gates]
  );

  useEffect(() => {
    load();
  }, [load]);

  // Pick the first open step that is not done yet, once data first arrives.
  useEffect(() => {
    if (!course || !enr || step) return;
    const next = steps.find((st) => isOpen(st) && !isDone(st)) || steps[steps.length - 1] || null;
    setStep(next);
  }, [course, enr, steps, step, isOpen, isDone]);

  const go = (st: Step) => {
    setStep(st);
    setResult(null);
    setAttemptKey((k) => k + 1);
    setLine(0);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    window.setTimeout(() => document.getElementById('step-title')?.focus(), 50);
  };

  const goNext = (fromData?: { enrollment: Enrollment; course: LearnerCourse; gates: Gates } | null) => {
    if (!step) return;
    const idx = steps.findIndex((x) => stepKey(x) === stepKey(step));
    const after = steps.slice(idx + 1);
    // Use fresh gates when available, since the action that just ran may have opened new steps.
    const e2 = fromData ? fromData.enrollment : enr;
    const g2 = fromData ? fromData.gates : gates;
    const c2 = fromData ? fromData.course : course;
    const open = (st: Step) => {
      if (!e2 || !g2 || !c2) return false;
      if (st.kind === 'pre') return true;
      if (c2.preEval.length && !e2.pre) return false;
      if (st.kind === 'mid') return g2.midReady;
      if (st.kind === 'final') return g2.finalReady;
      if (!g2.unlocked[st.m]) return false;
      if (st.kind === 'quiz') return c2.modules[st.m].lessons.every((l) => e2.lessonsDone.includes(l.id));
      return true;
    };
    const next = after.find(open);
    if (next) go(next);
  };

  const completeLesson = async () => {
    if (!step || step.kind !== 'lesson' || !course) return;
    setBusy(true);
    try {
      const res = await api.post('/api/enrollments/' + id + '/lesson', { lessonId: course.modules[step.m].lessons[step.l].id });
      const d = await load();
      s.reward(res.data.reward, 'Lesson done.');
      goNext(d);
    } catch (e) {
      s.notify(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const submitQuiz = async (answers: Record<string, number>) => {
    if (!step || !course) return;
    setBusy(true);
    try {
      let url = '';
      if (step.kind === 'quiz') url = '/api/enrollments/' + id + '/quiz/' + course.modules[step.m].id;
      else url = '/api/enrollments/' + id + '/eval/' + step.kind;
      const { data } = await api.post(url, { answers });
      setResult({ score: data.score, results: data.results, passed: data.passed, total: data.total, kind: step.kind });
      await load();
      setClock(Date.now());
      if (step.kind === 'final') {
        if (data.passed) s.reward(data.reward, 'You passed with ' + data.score + ' percent. Your certificate is ready.');
        else s.notify('You scored ' + data.score + ' percent. You need ' + data.passMark + ' percent to pass.', 'error');
      } else {
        s.reward(data.reward, 'You scored ' + data.score + ' percent.');
      }
    } catch (e) {
      s.notify(errMsg(e), 'error');
      await load();
      setClock(Date.now());
    } finally {
      setBusy(false);
    }
  };

  if (err) return <div className="wrap py-10"><p className="alert alert-danger">{err}</p><Link to="/dashboard" className="inline-block mt-4">Go to my space</Link></div>;

  if (waitInfo) {
    return (
      <div className="wrap py-10" style={{ maxWidth: 720 }}>
        <span className="eyebrow">Waitlist</span>
        <h1 className="page-title">{waitInfo.course.title}</h1>
        <div className="card pad mt-4">
          <p className="text-lg font-bold" style={{ fontFamily: 'var(--font-display)' }}>You are number {waitInfo.pos} in line.</p>
          <p className="muted">This cohort is full. When a seat opens or the course team starts the next cohort, you move in and the course opens here.</p>
          <Link to="/dashboard" className="btn btn-ghost mt-3">Back to my space</Link>
        </div>
      </div>
    );
  }

  if (!enr || !course || !gates || !step) return <Loading label="Opening your course" />;

  const doneModules = gates.done.filter(Boolean).length;
  const currentModule = step.kind === 'lesson' || step.kind === 'quiz' ? step.m : -1;
  const mid = Math.ceil(course.modules.length / 2);
  const bestFinal = enr.finalAttempts.length ? Math.max(...enr.finalAttempts.map((a) => a.score)) : null;
  const waitMin = gates.nextFinalAt && gates.nextFinalAt > clock ? Math.ceil((gates.nextFinalAt - clock) / 60000) : 0;

  const OutlineButton = ({ st, label, icon }: { st: Step; label: string; icon?: React.ReactNode }) => {
    const open = isOpen(st);
    const done = isDone(st);
    const cur = stepKey(st) === stepKey(step);
    return (
      <button className="outline-step" disabled={!open} aria-current={cur ? 'step' : undefined} onClick={() => go(st)}>
        <span className={'dot' + (done ? ' done' : '')} aria-hidden="true">
          {done ? <Check size={14} /> : !open ? <Lock size={12} /> : icon}
        </span>
        <span className="flex-1">{label}</span>
        <span className="sr-only">{done ? 'done' : open ? 'open' : 'locked'}</span>
      </button>
    );
  };

  let body: React.ReactNode = null;
  let heading = '';
  let eyebrow = '';

  if (step.kind === 'lesson') {
    const m = course.modules[step.m];
    const lesson = m.lessons[step.l];
    const sentences = (lesson.transcript || '').split(/(?<=[.!?])\s+/).filter(Boolean);
    const cap = sentences[Math.min(line, Math.max(0, sentences.length - 1))] || '';
    heading = lesson.title;
    eyebrow = 'Module ' + (step.m + 1) + ' · Lesson ' + (step.l + 1) + ' · ' + lesson.durationMin + ' min';
    body = (
      <>
        <VideoFrame url={lesson.videoUrl} title={lesson.title} keySigns={lesson.keySigns} caption={cap} />
        {!lesson.videoUrl && sentences.length > 0 && (
          <section className="mt-6" aria-label="This lesson in ASL">
            <h3 className="section-title">This lesson in ASL</h3>
            <AslPlayer key={lesson.id} text={lesson.transcript} title={lesson.title} line={line} onLine={setLine} />
          </section>
        )}
        {sentences.length > 1 && (
          <div className="flex items-center gap-2 mt-3 flex-wrap" style={{ width: 'var(--signer-w)', margin: '12px auto 0' }}>
            <button className="btn btn-ghost btn-sm" onClick={() => setLine((x) => Math.max(0, x - 1))} disabled={line === 0}>
              <ChevronLeft size={16} aria-hidden="true" /> Previous line
            </button>
            <span className="mono muted" aria-live="polite">{Math.min(line + 1, sentences.length)} / {sentences.length}</span>
            <button className="btn btn-ghost btn-sm" onClick={() => setLine((x) => Math.min(sentences.length - 1, x + 1))} disabled={line >= sentences.length - 1}>
              Next line <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        )}
        {lesson.keySigns.length > 0 && (
          <div className="flex gap-2 flex-wrap items-center mt-4">
            <span className="label">Key signs</span>
            {lesson.keySigns.map((k) => (
              <Link key={k} to={'/signs?w=' + encodeURIComponent(k.toLowerCase())} className="gloss-chip" title={'See the ASL sign for ' + k.toLowerCase()}>{k}</Link>
            ))}
          </div>
        )}
        <details className="card pad mt-5" open>
          <summary className="font-bold cursor-pointer">Full transcript</summary>
          <p className="mt-3" style={{ maxWidth: '70ch' }}>{lesson.transcript || 'No transcript for this lesson.'}</p>
        </details>
        <div className="flex flex-wrap gap-3 mt-5">
          {isDone(step) ? (
            <button className="btn btn-primary" onClick={() => goNext()}>Next step <ChevronRight size={18} aria-hidden="true" /></button>
          ) : (
            <button className="btn btn-primary" onClick={completeLesson} disabled={busy}>
              {busy ? 'Saving' : 'I finished this lesson'}
            </button>
          )}
        </div>
        <div className="mt-6">
          <LessonTools enrollmentId={id} courseId={course.id} lessonId={lesson.id} lessonTitle={lesson.title} />
        </div>
      </>
    );
  } else if (step.kind === 'quiz') {
    const m = course.modules[step.m];
    const ms = enr.modules[m.id];
    heading = 'Module ' + (step.m + 1) + ' check';
    eyebrow = m.mcqs.length + ' questions · answers shown after you submit';
    body = (
      <>
        {ms && !result && (
          <p className="alert alert-ok mb-5">Best score so far: {ms.best} percent after {ms.attempts} attempt{ms.attempts === 1 ? '' : 's'}. You can retake it to improve.</p>
        )}
        {result && (
          <div className="card pad mb-5" role="status">
            <p className="font-bold text-xl" style={{ fontFamily: 'var(--font-display)' }}>You scored {result.score} percent</p>
            <p className="muted">Green shows the right answer. Red shows your answer where it was wrong. Read them, then retake or move on.</p>
            <div className="flex gap-3 mt-3 flex-wrap">
              <button className="btn btn-ghost" onClick={() => { setResult(null); setAttemptKey((k) => k + 1); }}>Retake check</button>
              <button className="btn btn-primary" onClick={() => goNext()}>Continue <ChevronRight size={18} aria-hidden="true" /></button>
            </div>
          </div>
        )}
        <Quiz key={'quiz' + step.m + '-' + attemptKey} questions={m.mcqs} onSubmit={submitQuiz} result={result} busy={busy} submitLabel="Check my answers" />
      </>
    );
  } else if (step.kind === 'pre' || step.kind === 'mid') {
    const qs = step.kind === 'pre' ? course.preEval : course.midEval;
    const taken = step.kind === 'pre' ? enr.pre : enr.mid;
    heading = step.kind === 'pre' ? 'Pre course evaluation' : 'Mid course evaluation';
    eyebrow = step.kind === 'pre' ? 'See what you already know' : 'Check your progress so far';
    body = taken ? (
      <div className="card pad">
        <p className="font-bold text-xl" style={{ fontFamily: 'var(--font-display)' }}>You scored {taken.score} percent</p>
        <p className="muted">Taken on {fmtDate(taken.at)}. {step.kind === 'pre' ? 'Compare it with your final score at the end of the course.' : 'Keep going to the next module.'}</p>
        <button className="btn btn-primary mt-3" onClick={() => goNext()}>Continue <ChevronRight size={18} aria-hidden="true" /></button>
      </div>
    ) : (
      <>
        <p className="muted mb-5">{step.kind === 'pre' ? 'There is no pass mark. Answer what you can so you and the course team can measure how much you learn.' : 'There is no pass mark. This shows you and the course team how the course is going.'}</p>
        <Quiz key={step.kind + attemptKey} questions={qs} onSubmit={submitQuiz} busy={busy} submitLabel="Submit evaluation" />
      </>
    );
  } else {
    heading = 'Final evaluation';
    eyebrow = course.finalEval.length + ' questions · pass mark ' + gates.passMark + ' percent';
    const passed = enr.status === 'CERTIFIED';
    body = passed ? (
      <div className="card pad" style={{ borderColor: 'var(--teal)' }}>
        <Award size={40} style={{ color: 'var(--teal-ink)' }} aria-hidden="true" />
        <p className="font-bold text-2xl mt-2" style={{ fontFamily: 'var(--font-display)' }}>You passed with {bestFinal} percent</p>
        <p className="muted">Your certificate carries a code anyone can check on EdeafyX.</p>
        <Link to={'/certificate/' + enr.certificateId} className="btn btn-primary mt-4">View certificate</Link>
      </div>
    ) : result && result.kind === 'final' ? (
      <div className="card pad" role="status">
        <p className="font-bold text-2xl" style={{ fontFamily: 'var(--font-display)' }}>You scored {result.score} percent</p>
        <p className="muted">You need {gates.passMark} percent to earn the certificate, so it stays locked for now. The final evaluation does not show which answers were wrong. Go back over the modules, then take it again after a 10 minute review break.</p>
        <div className="flex gap-3 mt-4 flex-wrap">
          <button className="btn btn-primary" onClick={() => { setResult(null); setAttemptKey((k) => k + 1); setClock(Date.now()); }}>Retake final evaluation</button>
          <button className="btn btn-ghost" onClick={() => go({ kind: 'lesson', m: 0, l: 0 })}>Review module 1</button>
        </div>
      </div>
    ) : (
      <>
        {enr.finalAttempts.length > 0 && (
          <p className="alert mb-5">Attempt {enr.finalAttempts.length + 1}. Your best score so far is {bestFinal} percent. Answers from earlier attempts stay hidden.</p>
        )}
        {waitMin > 0 ? (
          <div className="card pad">
            <p className="font-bold text-xl" style={{ fontFamily: 'var(--font-display)' }}>Review time</p>
            <p className="muted">The final evaluation opens again in about {waitMin} minute{waitMin === 1 ? '' : 's'}. Use the time to go back over the modules and your notes.</p>
            <button className="btn btn-ghost mt-2" onClick={() => go({ kind: 'lesson', m: 0, l: 0 })}>Review module 1</button>
          </div>
        ) : (
          <>
            <p className="muted mb-5">Answer every question. You need {gates.passMark} percent to pass. The results show your score only.</p>
            <Quiz key={'final' + attemptKey} questions={course.finalEval} onSubmit={submitQuiz} busy={busy} submitLabel="Submit final evaluation" />
          </>
        )}
      </>
    );
  }

  return (
    <div className="wrap py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/dashboard" className="font-bold">My space</Link>
          <h1 className="font-bold mt-1" style={{ fontFamily: 'var(--font-display)', fontSize: '1.5rem', margin: '4px 0 0' }}>{course.title}</h1>
        </div>
        <div style={{ minWidth: 240, flex: '0 1 360px' }}>
          <div className="flex justify-between text-sm font-bold mb-1">
            <span>{doneModules} of {course.modules.length} modules</span>
            <span className="mono">{enr.progressPct}%</span>
          </div>
          <Ribbon total={course.modules.length} done={doneModules} current={currentModule} />
        </div>
      </div>

      <div className="learn-grid mt-6">
        <nav className="card" style={{ padding: 12, alignSelf: 'start' }} aria-label="Course outline">
          {course.preEval.length > 0 && <OutlineButton st={{ kind: 'pre' }} label="Pre course evaluation" icon={<ClipboardCheck size={12} />} />}
          {course.modules.map((m, mi) => (
            <div key={m.id} className="mt-2">
              <div className="eyebrow px-3 py-2" style={{ color: gates.unlocked[mi] ? 'var(--teal-ink)' : 'var(--ink-3)' }}>Module {mi + 1} · {m.title}</div>
              {m.lessons.map((l, li) => (
                <OutlineButton key={l.id} st={{ kind: 'lesson', m: mi, l: li }} label={l.title} icon={<PlayCircle size={12} />} />
              ))}
              {m.mcqs.length > 0 && <OutlineButton st={{ kind: 'quiz', m: mi }} label="Module check" icon={<ListChecks size={12} />} />}
              {course.midEval.length > 0 && course.modules.length > 1 && mi === mid - 1 && (
                <OutlineButton st={{ kind: 'mid' }} label="Mid course evaluation" icon={<ClipboardCheck size={12} />} />
              )}
            </div>
          ))}
          <div className="mt-2" style={{ borderTop: '1px solid var(--line)', paddingTop: 8 }}>
            {course.finalEval.length > 0 && <OutlineButton st={{ kind: 'final' }} label="Final evaluation" icon={<Award size={12} />} />}
          </div>
          {enr.lessonsDone.length > 0 && (
            <div className="mt-3">
              <CourseReview courseId={course.id} />
            </div>
          )}
        </nav>

        <section aria-labelledby="step-title">
          <Announcements courseId={course.id} />
          <span className="eyebrow">{eyebrow}</span>
          <h2 id="step-title" tabIndex={-1} className="page-title" style={{ fontSize: '1.9rem', outline: 'none' }}>{heading}</h2>
          <div className="mt-4">{body}</div>
          <div className="mt-10">
            <Chat courseId={course.id} />
          </div>
        </section>
      </div>
    </div>
  );
}
