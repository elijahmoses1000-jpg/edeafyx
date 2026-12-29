import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { api } from '@appdeploy/client';
import { Award, BookOpen, Plus, BarChart3, Pencil, Users, ExternalLink, Hand, MessagesSquare, HeartHandshake, SlidersHorizontal } from 'lucide-react';
import type { CourseSummary, Interpreter, MyEnrollment } from '../lib/types';
import { useSession } from '../lib/session';
import { Empty, Loading, LogoLockup, Ribbon, Stat } from '../components/ui';
import Bookings from '../components/Bookings';
import { ProfileForm } from './Onboarding';
import { ProgressCard } from './Progress';
import { errMsg, minutes, naira, statusLabel } from '../lib/util';

export default function Dashboard() {
  const s = useSession();
  if (!s.ready) return <Loading />;
  if (!s.signedIn) {
    return (
      <div className="wrap py-12 text-center" style={{ maxWidth: 560 }}>
        <LogoLockup />
        <h1 className="page-title mt-6">Your space on EdeafyX</h1>
        <p className="muted">Sign in to see your courses, cohorts, bookings and reports.</p>
        <button className="btn btn-primary mt-5" onClick={() => s.signIn()}>Sign in</button>
      </div>
    );
  }
  if (!s.profile) return <Navigate to="/start" replace />;
  if (s.profile.role === 'ORGANIZATION') return <OrgHome />;
  if (s.profile.role === 'INTERPRETER') return <InterpreterHome />;
  return <LearnerHome />;
}

function Greeting({ sub }: { sub: string }) {
  const s = useSession();
  const name = s.profile?.role === 'ORGANIZATION' ? s.profile.orgName : (s.profile?.fullName || '').split(' ')[0];
  return (
    <div>
      <span className="eyebrow">My space</span>
      <h1 className="page-title">Welcome, {name}</h1>
      <p className="muted">{sub}</p>
    </div>
  );
}

function ToolRow() {
  const tools = [
    { to: '/lab', label: 'Sign Lab', text: 'Fingerspell to your camera', icon: Hand },
    { to: '/signs', label: 'Dictionary', text: '2,000 ASL signs', icon: BookOpen },
    { to: '/talk', label: 'Talk', text: 'Captions and text to signs', icon: MessagesSquare },
    { to: '/interpreters', label: 'Interpreters', text: 'Book a person', icon: HeartHandshake },
    { to: '/access', label: 'Access', text: 'Text, contrast, alerts', icon: SlidersHorizontal }
  ];
  return (
    <nav className="tool-row" aria-label="Tools">
      {tools.map((t) => {
        const Icon = t.icon;
        return (
          <Link key={t.to} to={t.to} className="tool-tile">
            <Icon size={22} aria-hidden="true" />
            <span className="font-bold">{t.label}</span>
            <span className="hint">{t.text}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function LearnerHome() {
  const [list, setList] = useState<MyEnrollment[] | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    api
      .get('/api/my/enrollments')
      .then(({ data }) => setList(data.enrollments || []))
      .catch((e) => {
        setErr(errMsg(e));
        setList([]);
      });
  }, []);

  const certs = (list || []).filter((e) => e.status === 'CERTIFIED');
  const active = (list || []).filter((e) => e.status !== 'CERTIFIED');

  return (
    <div className="wrap py-8 flex flex-col gap-10">
      <div className="grid gap-4 lg:grid-cols-[1fr_380px] items-end">
        <Greeting sub="Pick up where you stopped. Each chevron is one module." />
        <ProgressCard />
      </div>
      <ToolRow />
      {list === null ? (
        <Loading />
      ) : err ? (
        <p className="alert alert-danger">{err}</p>
      ) : (
        <>
          <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
            <Stat value={list.length} label="Courses joined" />
            <Stat value={active.filter((e) => e.status !== 'WAITLIST').length} label="In progress" tone="violet" />
            <Stat value={list.filter((e) => e.status === 'WAITLIST').length} label="On a waitlist" />
            <Stat value={certs.length} label="Certificates" tone="teal" />
          </div>

          <section aria-labelledby="my-courses">
            <h2 id="my-courses" className="section-title">My courses</h2>
            {active.length === 0 ? (
              <Empty title="You have no courses in progress" action={<Link to="/courses" className="btn btn-primary">Browse courses</Link>} />
            ) : (
              <div className="grid-3">
                {active.map((e) => (
                  <article key={e.id} className="card pad flex flex-col gap-3">
                    <div className="flex justify-between gap-2 items-start">
                      <span className={'chip ' + (e.status === 'WAITLIST' ? 'chip-amber' : 'chip-teal')}>{statusLabel(e.status)}</span>
                      {e.course.isCohort && e.cohort > 0 && <span className="chip chip-line">Cohort {e.cohort}</span>}
                    </div>
                    <h3 className="font-bold" style={{ fontSize: '1.15rem', margin: 0 }}>{e.course.title}</h3>
                    <p className="muted" style={{ margin: 0, fontSize: '0.92rem' }}>{e.course.orgName} · {minutes(e.course.totalMinutes)}</p>
                    <Ribbon total={e.course.moduleCount} done={e.doneModules} current={e.doneModules} />
                    <div className="flex justify-between text-sm font-bold"><span>{e.doneModules} of {e.course.moduleCount} modules</span><span className="mono">{e.progressPct}%</span></div>
                    {e.finalBest !== null && e.status === 'COMPLETED' && <p className="alert" style={{ margin: 0 }}>Best final score {e.finalBest} percent. You need 75 to pass.</p>}
                    <Link to={'/learn/' + e.id} className="btn btn-primary mt-auto">{e.status === 'WAITLIST' ? 'See waitlist place' : 'Continue'}</Link>
                  </article>
                ))}
              </div>
            )}
          </section>

          {certs.length > 0 && (
            <section aria-labelledby="my-certs">
              <h2 id="my-certs" className="section-title">Certificates</h2>
              <div className="grid-3">
                {certs.map((e) => (
                  <Link key={e.id} to={'/certificate/' + e.certificateId} className="card pad flex gap-3 items-center" style={{ textDecoration: 'none', color: 'inherit' }}>
                    <Award size={36} style={{ color: 'var(--teal-ink)' }} aria-hidden="true" />
                    <span><span className="font-bold block">{e.course.title}</span><span className="muted">Score {e.finalBest} percent</span></span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <Bookings side="requester" title="My interpreter bookings" />
        </>
      )}
    </div>
  );
}

function OrgHome() {
  const s = useSession();
  const [list, setList] = useState<CourseSummary[] | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    api
      .get('/api/org/courses')
      .then(({ data }) => setList(data.courses || []))
      .catch((e) => {
        setErr(errMsg(e));
        setList([]);
      });
  }, []);

  const totals = (list || []).reduce(
    (a, c) => ({ learners: a.learners + c.enrolledCount, waitlist: a.waitlist + c.waitlistCount, certified: a.certified + c.certifiedCount }),
    { learners: 0, waitlist: 0, certified: 0 }
  );

  return (
    <div className="wrap py-8 flex flex-col gap-10">
      <div className="flex flex-wrap justify-between items-end gap-4">
        <Greeting sub="Publish signed courses, manage cohorts and report impact." />
        <Link to="/studio/new" className="btn btn-primary"><Plus size={18} aria-hidden="true" /> New course</Link>
      </div>
      <ToolRow />
      {list === null ? (
        <Loading />
      ) : err ? (
        <p className="alert alert-danger">{err}</p>
      ) : (
        <>
          <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
            <Stat value={list.length} label="Courses" />
            <Stat value={totals.learners} label="Active learners" tone="violet" />
            <Stat value={totals.waitlist} label="On waitlists" />
            <Stat value={totals.certified} label="Certified" tone="teal" />
          </div>
          <section aria-labelledby="org-courses">
            <h2 id="org-courses" className="section-title">Your courses</h2>
            {list.length === 0 ? (
              <Empty title="You have not created a course yet" action={<Link to="/studio/new" className="btn btn-primary">Create your first course</Link>}>
                Start with a title and one module. You can save a draft at any point.
              </Empty>
            ) : (
              <div className="card table-wrap">
                <table className="data">
                  <thead>
                    <tr><th>Course</th><th>Status</th><th>Learners</th><th>Waitlist</th><th>Certified</th><th><span className="sr-only">Actions</span></th></tr>
                  </thead>
                  <tbody>
                    {list.map((c) => (
                      <tr key={c.id}>
                        <td><strong>{c.title}</strong><div className="muted" style={{ fontSize: '0.85rem' }}>{c.isCohort ? 'Cohort ' + c.cohortNumber + ', ' + c.maxCohortSize + ' seats' : 'Self paced'} · {c.moduleCount} modules</div></td>
                        <td><span className={'chip ' + (c.status === 'published' ? 'chip-ok' : 'chip-amber')}>{c.status === 'published' ? 'Published' : 'Draft'}</span></td>
                        <td className="num">{c.enrolledCount}</td>
                        <td className="num">{c.waitlistCount}</td>
                        <td className="num">{c.certifiedCount}</td>
                        <td>
                          <div className="flex gap-2 justify-end flex-wrap">
                            <Link to={'/studio/' + c.id} className="btn btn-ghost btn-sm"><Pencil size={14} aria-hidden="true" /> Edit</Link>
                            <Link to={'/manage/' + c.id} className="btn btn-primary btn-sm"><BarChart3 size={14} aria-hidden="true" /> Cohorts and reports</Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <Bookings side="requester" title="Interpreter bookings" />
          <section className="card pad">
            <h2 className="section-title">Organization profile</h2>
            <ProfileForm role="ORGANIZATION" onSaved={() => s.refresh()} />
          </section>
        </>
      )}
    </div>
  );
}

function InterpreterHome() {
  const s = useSession();
  const [me, setMe] = useState<Interpreter | null>(null);
  useEffect(() => {
    if (!s.profile?.listingId) return;
    api.get('/api/interpreters/' + s.profile.listingId).then(({ data }) => setMe(data.interpreter)).catch(() => undefined);
  }, [s.profile?.listingId]);

  return (
    <div className="wrap py-8 flex flex-col gap-10">
      <div className="flex flex-wrap justify-between items-end gap-4">
        <Greeting sub="Answer booking requests and keep your listing current." />
        <ProgressCard />
        {s.profile?.listingId && <Link to={'/interpreters/' + s.profile.listingId} className="btn btn-ghost"><ExternalLink size={16} aria-hidden="true" /> View my public listing</Link>}
      </div>
      {me && (
        <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
          <Stat value={me.vettingScore + '/100'} label="Vetting score" tone="violet" />
          <Stat value={me.ratingCount ? me.rating.toFixed(1) : 'New'} label={'Rating from ' + me.ratingCount + ' reviews'} />
          <Stat value={me.completedJobs} label="Jobs completed" tone="teal" />
          <Stat value={naira(me.hourlyRate)} label="Hourly rate" />
        </div>
      )}
      <Bookings side="interpreter" title="Booking requests" />
      <section className="card pad">
        <h2 className="section-title flex items-center gap-2"><Users size={20} aria-hidden="true" /> Marketplace profile</h2>
        <ProfileForm role="INTERPRETER" onSaved={() => s.refresh()} />
      </section>
    </div>
  );
}
