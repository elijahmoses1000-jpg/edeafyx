import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '@appdeploy/client';
import { CheckCircle2, Clock, ClipboardCheck, MessageSquare, Award, Users, Star } from 'lucide-react';
import type { MyEnrollment, PublicCourse } from '../lib/types';
import { useSession } from '../lib/session';
import { Loading, Ribbon } from '../components/ui';
import AslPlayer from '../components/AslPlayer';
import { coverFor, errMsg, fmtDate, minutes } from '../lib/util';

export default function CourseDetail() {
  const { id = '' } = useParams();
  const s = useSession();
  const nav = useNavigate();
  const [course, setCourse] = useState<PublicCourse | null>(null);
  const [err, setErr] = useState('');
  const [mine, setMine] = useState<MyEnrollment | null>(null);
  const [busy, setBusy] = useState(false);
  const [reviews, setReviews] = useState<{ id: string; name: string; stars: number; text: string; createdAt: number }[]>([]);

  useEffect(() => {
    api
      .get('/api/courses/' + id)
      .then(({ data }) => setCourse(data.course))
      .catch((e) => setErr(errMsg(e, 'Could not load this course.')));
    api
      .get('/api/courses/' + id + '/reviews')
      .then(({ data }) => setReviews(data.reviews || []))
      .catch(() => setReviews([]));
  }, [id]);

  useEffect(() => {
    if (!s.signedIn || !s.profile || s.profile.role !== 'LEARNER') {
      setMine(null);
      return;
    }
    api
      .get('/api/my/enrollments')
      .then(({ data }) => setMine((data.enrollments || []).find((e: MyEnrollment) => e.course.id === id) || null))
      .catch(() => setMine(null));
  }, [s.signedIn, s.profile, id]);

  const enroll = async () => {
    if (!s.signedIn) {
      const ok = await s.signIn();
      if (!ok) return;
    }
    let profile = s.profile;
    if (!profile) {
      try {
        profile = (await api.get('/api/me')).data.profile || null;
      } catch {
        profile = null;
      }
    }
    if (!profile) {
      nav('/start?role=LEARNER&next=' + encodeURIComponent('/courses/' + id));
      return;
    }
    if (profile.role !== 'LEARNER') {
      s.notify('Enrollment is for learner accounts. Sign in with a learner account to take this course.', 'error');
      return;
    }
    setBusy(true);
    try {
      const { data } = await api.post('/api/courses/' + id + '/enroll');
      if (data.status === 'WAITLIST') {
        s.notify('This cohort is full. You joined the waitlist and we will move you in when a seat opens.', 'info');
        nav('/dashboard');
      } else {
        s.notify('You are enrolled. Start with the pre course evaluation.', 'ok');
        nav('/learn/' + data.enrollmentId);
      }
    } catch (e) {
      s.notify(errMsg(e, 'Could not enroll you.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  if (err) return <div className="wrap py-10"><p className="alert alert-danger">{err}</p><Link to="/courses" className="mt-4 inline-block">Back to courses</Link></div>;
  if (!course) return <Loading label="Loading course" />;

  const full = course.isCohort && course.maxCohortSize > 0 && course.enrolledCount >= course.maxCohortSize;

  return (
    <div>
      <section style={{ background: coverFor(course.title), color: '#fff' }}>
        <div className="wrap py-10">
          <Link to="/courses" style={{ color: '#dcf7f4' }} className="font-bold">All courses</Link>
          <div className="flex flex-wrap gap-2 mt-4">
            <span className="chip" style={{ background: 'rgba(255,255,255,0.18)', color: '#fff' }}>{course.category}</span>
            <span className="chip" style={{ background: 'rgba(255,255,255,0.18)', color: '#fff' }}>{course.level}</span>
            <span className="chip" style={{ background: 'rgba(255,255,255,0.18)', color: '#fff' }}>{course.signLanguage}</span>
            {course.isCohort && <span className="chip chip-amber">Cohort {course.cohortNumber}{course.cohortStart ? ', starts ' + fmtDate(course.cohortStart) : ''}</span>}
          </div>
          <h1 className="page-title" style={{ color: '#fff', maxWidth: '22ch' }}>{course.title}</h1>
          <p style={{ maxWidth: '60ch', fontSize: '1.1rem', opacity: 0.95 }}>{course.shortDesc}</p>
          <p className="mt-2 flex items-center gap-3 flex-wrap" style={{ opacity: 0.95 }}>
            <span>By {course.orgName}</span>
            {course.ratingCount ? (
              <span className="flex items-center gap-1 font-bold"><Star size={16} fill="#ffb020" stroke="#ffb020" aria-hidden="true" /> {course.ratingAvg} from {course.ratingCount} review{course.ratingCount === 1 ? '' : 's'}</span>
            ) : null}
          </p>
        </div>
      </section>

      <div className="wrap py-8 grid gap-8 lg:grid-cols-[1fr_340px]">
        <div>
          <h2 className="section-title">About this course</h2>
          <p style={{ maxWidth: '68ch' }}>{course.detailedDesc}</p>
          <div className="mt-5"><AslPlayer key={course.id} text={course.detailedDesc} title={'About ' + course.title} /></div>

          <h2 className="section-title mt-8">Your path through the course</h2>
          <ol className="card" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {course.preCount > 0 && (
              <li className="pad flex gap-3" style={{ borderBottom: '1px solid var(--line)' }}>
                <ClipboardCheck className="flex-none" style={{ color: 'var(--teal-ink)' }} aria-hidden="true" />
                <div><strong>Pre course evaluation</strong><div className="muted">{course.preCount} questions to see what you already know</div></div>
              </li>
            )}
            {course.modules.map((m, i) => (
              <li key={m.id} className="pad" style={{ borderBottom: '1px solid var(--line)' }}>
                <div className="flex justify-between gap-3 flex-wrap">
                  <strong>Module {i + 1}: {m.title}</strong>
                  <span className="muted mono" style={{ fontSize: '0.85rem' }}>{m.lessons.length} lessons · {m.mcqCount} question check</span>
                </div>
                <ul className="mt-2" style={{ paddingLeft: 0, listStyle: 'none' }}>
                  {m.lessons.map((l) => (
                    <li key={l.id} className="flex justify-between gap-3 py-1">
                      <span>{l.title}</span>
                      <span className="muted mono" style={{ fontSize: '0.85rem' }}>{l.durationMin} min</span>
                    </li>
                  ))}
                </ul>
                {course.midCount > 0 && course.modules.length > 1 && i === Math.ceil(course.modules.length / 2) - 1 && (
                  <div className="mt-3 chip chip-teal">Mid course evaluation after this module</div>
                )}
              </li>
            ))}
            <li className="pad flex gap-3">
              <Award className="flex-none" style={{ color: 'var(--violet-ink)' }} aria-hidden="true" />
              <div><strong>Final evaluation</strong><div className="muted">{course.finalCount} questions. Score 75 percent or more to earn your certificate. You can retake it after a short review break if you do not pass.</div></div>
            </li>
          </ol>

          <h2 className="section-title mt-8">What learners say</h2>
          {reviews.length === 0 ? (
            <p className="muted">No reviews yet. Learners can review once they finish a lesson.</p>
          ) : (
            <ul className="flex flex-col gap-3" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {reviews.slice(0, 12).map((r) => (
                <li key={r.id} className="card pad">
                  <div className="flex justify-between gap-3 flex-wrap">
                    <strong>{r.name}</strong>
                    <span className="flex items-center gap-1" aria-label={r.stars + ' out of 5 stars'}>
                      {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={15} fill={n <= r.stars ? '#ffb020' : 'none'} stroke={n <= r.stars ? '#8a5a00' : '#9a98b3'} aria-hidden="true" />)}
                    </span>
                  </div>
                  {r.text && <p style={{ margin: '6px 0 0' }}>{r.text}</p>}
                  <p className="hint" style={{ margin: '4px 0 0' }}>{fmtDate(r.createdAt)}</p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <aside>
          <div className="card pad lg:sticky" style={{ top: 88 }}>
            <Ribbon total={course.moduleCount} done={0} large label={course.moduleCount + ' modules'} />
            <ul className="mt-5 flex flex-col gap-3" style={{ listStyle: 'none', padding: 0 }}>
              <li className="flex gap-3"><Clock size={20} aria-hidden="true" /> {minutes(course.totalMinutes)} of {course.library ? 'lessons with key signs' : 'signed lessons'}</li>
              <li className="flex gap-3"><CheckCircle2 size={20} aria-hidden="true" /> {course.lessonCount} lessons, 15 minutes or less</li>
              <li className="flex gap-3"><MessageSquare size={20} aria-hidden="true" /> Course chat with classmates</li>
              {course.isCohort && <li className="flex gap-3"><Users size={20} aria-hidden="true" /> {course.enrolledCount} of {course.maxCohortSize} seats taken</li>}
            </ul>
            <div className="mt-6">
              {mine ? (
                mine.status === 'WAITLIST' ? (
                  <p className="alert">You are on the waitlist for this course.</p>
                ) : (
                  <Link to={'/learn/' + mine.id} className="btn btn-primary btn-block">{mine.status === 'CERTIFIED' ? 'Review course' : 'Continue learning'}</Link>
                )
              ) : (
                <button className="btn btn-primary btn-block" onClick={enroll} disabled={busy}>
                  {busy ? (course.library ? 'Preparing your lessons' : 'Enrolling') : full ? 'Join the waitlist' : 'Enroll for free'}
                </button>
              )}
              {busy && course.library && <p className="hint mt-3" role="status">The first time anyone joins this course, EdeafyX writes its lessons and checks. This can take up to 30 seconds.</p>}
              {!s.signedIn && <p className="hint mt-3">You will sign in first. It takes a few seconds.</p>}
              {full && !mine && <p className="hint mt-3">This cohort is full. Joining puts you in line for the next cohort.</p>}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
