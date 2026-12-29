import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '@appdeploy/client';
import { Plus, Trash2, ArrowUp, ArrowDown, Upload, Film } from 'lucide-react';
import type { AuthorCourse, Lesson, Module, Question } from '../lib/types';
import { useSession } from '../lib/session';
import { Loading } from '../components/ui';
import { CATEGORIES, SIGN_LANGUAGES, errMsg, uid } from '../lib/util';

const blankQuestion = (): Question => ({ id: uid('q'), question: '', options: ['', ''], correctIndex: 0 });
const blankLesson = (): Lesson => ({ id: uid('l'), title: '', durationMin: 10, videoUrl: '', videoPath: '', transcript: '', keySigns: [] });
const blankModule = (): Module => ({ id: uid('m'), title: '', lessons: [blankLesson()], mcqs: [] });

const EMPTY: AuthorCourse = {
  title: '',
  shortDesc: '',
  detailedDesc: '',
  category: 'General',
  level: 'Beginner',
  signLanguage: 'Nigerian Sign Language',
  isCohort: false,
  maxCohortSize: 25,
  waitlistTrigger: 10,
  cohortStart: '',
  preEval: [],
  midEval: [],
  finalEval: [blankQuestion()],
  modules: [blankModule()]
};

function move<T>(list: T[], i: number, d: number): T[] {
  const j = i + d;
  if (j < 0 || j >= list.length) return list;
  const out = [...list];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

function QuestionEditor({ list, onChange, max, label, hint }: { list: Question[]; onChange: (l: Question[]) => void; max: number; label: string; hint: string }) {
  const update = (i: number, patch: Partial<Question>) => onChange(list.map((q, k) => (k === i ? { ...q, ...patch } : q)));
  return (
    <div className="flex flex-col gap-4">
      <p className="hint" style={{ margin: 0 }}>{hint} {list.length} of {max} questions.</p>
      {list.map((q, i) => (
        <fieldset key={q.id} className="card" style={{ padding: 16, background: 'var(--paper)' }}>
          <legend className="sr-only">{label} question {i + 1}</legend>
          <div className="flex gap-2 items-start">
            <label className="field flex-1">
              <span>Question {i + 1}</span>
              <input className="input" value={q.question} onChange={(e) => update(i, { question: e.target.value })} />
            </label>
            <button type="button" className="btn btn-ghost btn-sm mt-8" onClick={() => onChange(list.filter((_, k) => k !== i))} aria-label={'Remove question ' + (i + 1)}>
              <Trash2 size={16} aria-hidden="true" />
            </button>
          </div>
          <div className="flex flex-col gap-2 mt-3" role="radiogroup" aria-label={'Right answer for question ' + (i + 1)}>
            {q.options.map((o, oi) => (
              <div key={oi} className="flex gap-2 items-center">
                <label className="check" title="Mark as the right answer">
                  <input type="radio" name={'correct-' + q.id} checked={q.correctIndex === oi} onChange={() => update(i, { correctIndex: oi })} />
                  <span className="sr-only">Option {oi + 1} is right</span>
                </label>
                <input
                  className="input"
                  aria-label={'Option ' + (oi + 1)}
                  value={o}
                  placeholder={'Option ' + (oi + 1)}
                  onChange={(e) => update(i, { options: q.options.map((x, k) => (k === oi ? e.target.value : x)) })}
                />
                {q.options.length > 2 && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    aria-label={'Remove option ' + (oi + 1)}
                    onClick={() => {
                      const options = q.options.filter((_, k) => k !== oi);
                      const ci = q.correctIndex ?? 0;
                      update(i, { options, correctIndex: ci === oi ? 0 : ci > oi ? ci - 1 : ci });
                    }}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
            {q.options.length < 5 && (
              <button type="button" className="linkish self-start mt-1" onClick={() => update(i, { options: [...q.options, ''] })}>Add option</button>
            )}
            <span className="hint">Select the circle next to the right answer.</span>
          </div>
        </fieldset>
      ))}
      {list.length < max && (
        <button type="button" className="btn btn-ghost self-start" onClick={() => onChange([...list, blankQuestion()])}>
          <Plus size={16} aria-hidden="true" /> Add question
        </button>
      )}
    </div>
  );
}

function checkQuestions(list: Question[], label: string): string {
  for (let i = 0; i < list.length; i++) {
    const q = list[i];
    if (!q.question.trim()) return label + ': question ' + (i + 1) + ' needs text.';
    if (q.options.filter((o) => o.trim()).length < 2) return label + ': question ' + (i + 1) + ' needs at least two options.';
    if (q.options.some((o) => !o.trim())) return label + ': fill in or remove the empty option in question ' + (i + 1) + '.';
  }
  return '';
}

export default function Studio() {
  const { id = 'new' } = useParams();
  const s = useSession();
  const nav = useNavigate();
  const [c, setC] = useState<AuthorCourse | null>(id === 'new' ? EMPTY : null);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState('');

  useEffect(() => {
    if (id === 'new') return;
    api
      .get('/api/org/courses/' + id)
      .then(({ data }) => {
        setC(data.course);
        const map: Record<string, string> = {};
        (data.course.modules as Module[]).forEach((m) => m.lessons.forEach((l) => {
          if (l.videoPath && data.videoUrls[l.videoPath]) map[l.id] = data.videoUrls[l.videoPath];
        }));
        setPreviews(map);
      })
      .catch((e) => setErr(errMsg(e, 'Could not load this course.')));
  }, [id]);

  if (s.ready && (!s.profile || s.profile.role !== 'ORGANIZATION')) {
    return <div className="wrap py-10"><p className="alert">Course studio is for organization accounts.</p><Link to="/dashboard" className="inline-block mt-3">Go to my space</Link></div>;
  }
  if (!c) return err ? <div className="wrap py-10"><p className="alert alert-danger">{err}</p></div> : <Loading label="Loading course" />;

  const patch = (p: Partial<AuthorCourse>) => setC((x) => (x ? { ...x, ...p } : x));
  const setModule = (i: number, p: Partial<Module>) => patch({ modules: c.modules.map((m, k) => (k === i ? { ...m, ...p } : m)) });
  const setLesson = (mi: number, li: number, p: Partial<Lesson>) =>
    setModule(mi, { lessons: c.modules[mi].lessons.map((l, k) => (k === li ? { ...l, ...p } : l)) });

  const upload = async (mi: number, li: number, file: File) => {
    if (!file.type.startsWith('video/')) {
      s.notify('Choose a video file such as MP4 or WebM.', 'error');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      s.notify('This video is larger than 4 MB. Upload it to YouTube or Vimeo and paste the link instead.', 'error');
      return;
    }
    const lessonId = c.modules[mi].lessons[li].id;
    setUploading(lessonId);
    try {
      const data64: string = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result).split(',')[1] || '');
        r.onerror = () => reject(new Error('Could not read the file.'));
        r.readAsDataURL(file);
      });
      const { data } = await api.post('/api/org/upload', { name: file.name, contentType: file.type, data: data64 });
      setLesson(mi, li, { videoPath: data.path, videoUrl: '' });
      setPreviews((p) => ({ ...p, [lessonId]: data.url }));
      s.notify('Video uploaded. Save the course to keep it.', 'ok');
    } catch (e) {
      s.notify(errMsg(e, 'Upload failed.'), 'error');
    } finally {
      setUploading('');
    }
  };

  const validate = (publish: boolean): string => {
    if (!c.title.trim()) return 'Add a course title.';
    if (c.isCohort && !(c.maxCohortSize > 0)) return 'Set a cohort size of at least 1.';
    for (let mi = 0; mi < c.modules.length; mi++) {
      const m = c.modules[mi];
      if (!m.title.trim()) return 'Module ' + (mi + 1) + ' needs a title.';
      for (let li = 0; li < m.lessons.length; li++) {
        const l = m.lessons[li];
        if (!l.title.trim()) return 'Module ' + (mi + 1) + ', lesson ' + (li + 1) + ' needs a title.';
        if (!(l.durationMin >= 1 && l.durationMin <= 15)) return 'Lesson "' + l.title + '" must run between 1 and 15 minutes.';
      }
      const qe = checkQuestions(m.mcqs, 'Module ' + (mi + 1) + ' check');
      if (qe) return qe;
    }
    const e1 = checkQuestions(c.preEval, 'Pre course evaluation') || checkQuestions(c.midEval, 'Mid course evaluation') || checkQuestions(c.finalEval, 'Final evaluation');
    if (e1) return e1;
    if (publish) {
      if (!c.shortDesc.trim()) return 'Add a short description before you publish.';
      if (!c.modules.length) return 'Add at least one module before you publish.';
      if (c.modules.some((m) => !m.lessons.length)) return 'Each module needs at least one lesson before you publish.';
      if (!c.finalEval.length) return 'The final evaluation is compulsory. Add at least one question.';
    }
    return '';
  };

  const save = async (publish: boolean) => {
    const v = validate(publish);
    if (v) {
      setErr(v);
      s.notify(v, 'error');
      return;
    }
    setErr('');
    setBusy(true);
    try {
      const body = { ...c, publish };
      const { data } = id === 'new' ? await api.post('/api/org/courses', body) : await api.put('/api/org/courses/' + id, body);
      s.notify(publish ? 'Course published. Learners can enroll now.' : 'Draft saved.', 'ok');
      if (id === 'new') nav('/studio/' + data.id, { replace: true });
      else patch({ status: data.status });
    } catch (e) {
      const m = errMsg(e, 'Could not save the course.');
      setErr(m);
      s.notify(m, 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm('Delete this course for good? This cannot be undone.')) return;
    try {
      await api.delete('/api/org/courses/' + id);
      s.notify('Course deleted.', 'ok');
      nav('/dashboard');
    } catch (e) {
      s.notify(errMsg(e), 'error');
    }
  };

  const mins = c.modules.reduce((a, m) => a + m.lessons.reduce((b, l) => b + (Number(l.durationMin) || 0), 0), 0);

  return (
    <div className="wrap py-8" style={{ maxWidth: 960 }}>
      <Link to="/dashboard" className="font-bold">My space</Link>
      <div className="flex flex-wrap items-end justify-between gap-4 mt-2">
        <div>
          <span className="eyebrow">Course studio</span>
          <h1 className="page-title">{id === 'new' ? 'New course' : c.title || 'Untitled course'}</h1>
          <p className="muted" style={{ margin: 0 }}>{c.modules.length} modules · {mins} minutes of lessons · {c.status === 'published' ? 'Published' : 'Draft'}</p>
        </div>
      </div>

      <div className="flex flex-col gap-6 mt-6">
        <section className="card pad flex flex-col gap-4" aria-labelledby="s-basics">
          <h2 id="s-basics" className="section-title" style={{ margin: 0 }}>Basics</h2>
          <label className="field"><span>Course title</span><input className="input" value={c.title} onChange={(e) => patch({ title: e.target.value })} maxLength={140} /></label>
          <label className="field"><span>Short description</span><input className="input" value={c.shortDesc} onChange={(e) => patch({ shortDesc: e.target.value })} maxLength={240} /><span className="hint">Shows on the course card. One or two sentences.</span></label>
          <label className="field"><span>Full description</span><textarea className="textarea" value={c.detailedDesc} onChange={(e) => patch({ detailedDesc: e.target.value })} /></label>
          <div className="grid gap-4 md:grid-cols-3">
            <label className="field"><span>Topic</span><select className="select" value={c.category} onChange={(e) => patch({ category: e.target.value })}>{CATEGORIES.map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="field"><span>Level</span><select className="select" value={c.level} onChange={(e) => patch({ level: e.target.value })}>{['Beginner', 'Intermediate', 'Advanced', 'All levels'].map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="field"><span>Sign language</span><select className="select" value={c.signLanguage} onChange={(e) => patch({ signLanguage: e.target.value })}>{SIGN_LANGUAGES.map((x) => <option key={x}>{x}</option>)}</select></label>
          </div>
        </section>

        <section className="card pad flex flex-col gap-4" aria-labelledby="s-format">
          <h2 id="s-format" className="section-title" style={{ margin: 0 }}>Format</h2>
          <div className="flex gap-3 flex-wrap" role="radiogroup" aria-label="Course format">
            <button type="button" role="radio" aria-checked={!c.isCohort} className={'btn ' + (!c.isCohort ? 'btn-primary' : 'btn-ghost')} onClick={() => patch({ isCohort: false })}>Self paced</button>
            <button type="button" role="radio" aria-checked={c.isCohort} className={'btn ' + (c.isCohort ? 'btn-primary' : 'btn-ghost')} onClick={() => patch({ isCohort: true })}>Cohort based</button>
          </div>
          {c.isCohort && (
            <div className="grid gap-4 md:grid-cols-3">
              <label className="field"><span>Seats per cohort</span><input type="number" min={1} className="input" value={c.maxCohortSize} onChange={(e) => patch({ maxCohortSize: parseInt(e.target.value, 10) || 0 })} /></label>
              <label className="field"><span>Waitlist trigger</span><input type="number" min={0} className="input" value={c.waitlistTrigger} onChange={(e) => patch({ waitlistTrigger: parseInt(e.target.value, 10) || 0 })} /><span className="hint">When this many people wait, your dashboard prompts you to open the next cohort.</span></label>
              <label className="field"><span>Cohort start date</span><input type="date" className="input" value={c.cohortStart} onChange={(e) => patch({ cohortStart: e.target.value })} /></label>
            </div>
          )}
        </section>

        <section className="card pad flex flex-col gap-4" aria-labelledby="s-pre">
          <h2 id="s-pre" className="section-title" style={{ margin: 0 }}>Pre course evaluation</h2>
          <QuestionEditor list={c.preEval} onChange={(l) => patch({ preEval: l })} max={20} label="Pre course" hint="Learners take this before module 1. It measures what they know at the start and has no pass mark." />
        </section>

        <section aria-labelledby="s-modules" className="flex flex-col gap-4">
          <h2 id="s-modules" className="section-title" style={{ margin: 0 }}>Modules and lessons</h2>
          {c.modules.map((m, mi) => (
            <div key={m.id} className="card pad flex flex-col gap-4" style={{ borderLeft: '6px solid var(--violet)' }}>
              <div className="flex gap-2 items-end flex-wrap">
                <label className="field flex-1" style={{ minWidth: 220 }}><span>Module {mi + 1} title</span><input className="input" value={m.title} onChange={(e) => setModule(mi, { title: e.target.value })} /></label>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => patch({ modules: move(c.modules, mi, -1) })} aria-label={'Move module ' + (mi + 1) + ' up'} disabled={mi === 0}><ArrowUp size={16} aria-hidden="true" /></button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => patch({ modules: move(c.modules, mi, 1) })} aria-label={'Move module ' + (mi + 1) + ' down'} disabled={mi === c.modules.length - 1}><ArrowDown size={16} aria-hidden="true" /></button>
                <button type="button" className="btn btn-danger btn-sm" onClick={() => patch({ modules: c.modules.filter((_, k) => k !== mi) })} aria-label={'Remove module ' + (mi + 1)}><Trash2 size={16} aria-hidden="true" /></button>
              </div>

              {m.lessons.map((l, li) => (
                <div key={l.id} className="card" style={{ padding: 16, background: 'var(--paper)' }}>
                  <div className="grid gap-3 md:grid-cols-[1fr_140px_auto] items-end">
                    <label className="field"><span>Lesson {li + 1} title</span><input className="input" value={l.title} onChange={(e) => setLesson(mi, li, { title: e.target.value })} /></label>
                    <label className="field"><span>Minutes (max 15)</span><input type="number" min={1} max={15} className="input" value={l.durationMin} onChange={(e) => setLesson(mi, li, { durationMin: parseInt(e.target.value, 10) || 0 })} /></label>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setModule(mi, { lessons: m.lessons.filter((_, k) => k !== li) })} aria-label={'Remove lesson ' + (li + 1)}><Trash2 size={16} aria-hidden="true" /></button>
                  </div>
                  <div className="grid gap-3 md:grid-cols-2 mt-3">
                    <label className="field">
                      <span>Signed video link</span>
                      <input className="input" value={l.videoUrl} onChange={(e) => setLesson(mi, li, { videoUrl: e.target.value, videoPath: e.target.value ? '' : l.videoPath })} placeholder="YouTube, Vimeo or MP4 link" />
                    </label>
                    <div className="field">
                      <span className="label">Or upload a short video (4 MB max)</span>
                      <label className="btn btn-ghost" style={{ justifyContent: 'flex-start' }}>
                        <Upload size={16} aria-hidden="true" /> {uploading === l.id ? 'Uploading' : 'Choose video file'}
                        <input type="file" accept="video/*" className="sr-only" onChange={(e) => e.target.files && e.target.files[0] && upload(mi, li, e.target.files[0])} />
                      </label>
                      {l.videoPath && <span className="hint flex items-center gap-1"><Film size={14} aria-hidden="true" /> Uploaded video attached{previews[l.id] ? '' : ' (preview after save)'}</span>}
                    </div>
                  </div>
                  {previews[l.id] && l.videoPath && <video src={previews[l.id]} controls className="mt-3 rounded-xl" style={{ maxHeight: 220 }} aria-label={'Preview of ' + l.title} />}
                  <label className="field mt-3"><span>Transcript</span><textarea className="textarea" value={l.transcript} onChange={(e) => setLesson(mi, li, { transcript: e.target.value })} /><span className="hint">Learners read this line by line under the video.</span></label>
                  <label className="field mt-3"><span>Key signs</span><input className="input" value={l.keySigns.join(', ')} onChange={(e) => setLesson(mi, li, { keySigns: e.target.value.split(',').map((x) => x.trim().toUpperCase()).filter(Boolean) })} placeholder="EMAIL, SEND, DATE" /></label>
                </div>
              ))}
              <button type="button" className="btn btn-ghost self-start" onClick={() => setModule(mi, { lessons: [...m.lessons, blankLesson()] })}><Plus size={16} aria-hidden="true" /> Add lesson</button>

              <div>
                <h3 className="font-bold mb-2" style={{ fontSize: '1.05rem' }}>Module check</h3>
                <QuestionEditor list={m.mcqs} onChange={(list) => setModule(mi, { mcqs: list })} max={5} label={'Module ' + (mi + 1)} hint="Learners see the right answers after they submit and can retake." />
              </div>
            </div>
          ))}
          <button type="button" className="btn btn-ghost self-start" onClick={() => patch({ modules: [...c.modules, blankModule()] })}><Plus size={16} aria-hidden="true" /> Add module</button>
        </section>

        <section className="card pad flex flex-col gap-4" aria-labelledby="s-mid">
          <h2 id="s-mid" className="section-title" style={{ margin: 0 }}>Mid course evaluation</h2>
          <QuestionEditor list={c.midEval} onChange={(l) => patch({ midEval: l })} max={20} label="Mid course" hint="Opens after the first half of the modules and must be taken before the second half." />
        </section>

        <section className="card pad flex flex-col gap-4" aria-labelledby="s-final" style={{ borderColor: 'var(--violet-ink)' }}>
          <h2 id="s-final" className="section-title" style={{ margin: 0 }}>Final evaluation</h2>
          <QuestionEditor list={c.finalEval} onChange={(l) => patch({ finalEval: l })} max={20} label="Final" hint="Compulsory. Learners need 75 percent for a certificate. Wrong answers stay hidden and learners can retake." />
        </section>

        {err && <p className="alert alert-danger" role="alert">{err}</p>}
        <div className="card pad flex flex-wrap gap-3 items-center" style={{ position: 'sticky', bottom: 84, zIndex: 20 }}>
          <button className="btn btn-ghost" onClick={() => save(false)} disabled={busy}>Save draft</button>
          <button className="btn btn-primary" onClick={() => save(true)} disabled={busy}>{busy ? 'Saving' : c.status === 'published' ? 'Save and keep published' : 'Publish course'}</button>
          {id !== 'new' && <Link to={'/manage/' + id} className="btn btn-ghost">Cohorts and reports</Link>}
          {id !== 'new' && <button className="btn btn-danger ml-auto" onClick={remove}>Delete course</button>}
        </div>
      </div>
    </div>
  );
}
