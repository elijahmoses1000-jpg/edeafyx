import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '@appdeploy/client';
import { Printer, Download, FileText, Users, BarChart3, BellRing, Megaphone, Trash2 } from 'lucide-react';
import type { Analytics, Report } from '../lib/types';
import { useSession } from '../lib/session';
import { Empty, Loading, LogoLockup, Stat } from '../components/ui';
import Chat from '../components/Chat';
import { errMsg, fmtDate, minutes, statusLabel } from '../lib/util';

type Tab = 'cohorts' | 'analytics' | 'report' | 'news' | 'chat';

function pct(v: number | null): string {
  return v === null ? 'No data' : v + '%';
}

function PrePostChart({ pre, post }: { pre: number[]; post: number[] }) {
  const labels = ['0 to 19', '20 to 39', '40 to 59', '60 to 79', '80 to 100'];
  const max = Math.max(1, ...pre, ...post);
  const W = 560;
  const H = 220;
  const pad = 30;
  const gw = (W - pad * 2) / labels.length;
  const bw = gw / 3;
  return (
    <figure style={{ margin: 0 }}>
      <svg viewBox={'0 0 ' + W + ' ' + (H + 40)} width="100%" role="img" aria-label="Learners by score band, pre course compared with final">
        {[0, 0.5, 1].map((t) => (
          <line key={t} x1={pad} x2={W - pad} y1={H - t * (H - 20)} y2={H - t * (H - 20)} stroke="#d5d2e8" strokeWidth={1} />
        ))}
        {labels.map((l, i) => {
          const x = pad + i * gw + gw / 2 - bw;
          const h1 = (pre[i] / max) * (H - 20);
          const h2 = (post[i] / max) * (H - 20);
          return (
            <g key={l}>
              <rect x={x} y={H - h1} width={bw - 2} height={h1} rx={3} fill="#6029f5">
                <title>{'Pre course, ' + l + ': ' + pre[i]}</title>
              </rect>
              <rect x={x + bw} y={H - h2} width={bw - 2} height={h2} rx={3} fill="#04bbb1">
                <title>{'Final, ' + l + ': ' + post[i]}</title>
              </rect>
              {pre[i] > 0 && <text x={x + bw / 2 - 1} y={H - h1 - 5} textAnchor="middle" fontSize={12} fill="#2e3354">{pre[i]}</text>}
              {post[i] > 0 && <text x={x + bw * 1.5 - 1} y={H - h2 - 5} textAnchor="middle" fontSize={12} fill="#2e3354">{post[i]}</text>}
              <text x={pad + i * gw + gw / 2} y={H + 18} textAnchor="middle" fontSize={12} fill="#4a4f70">{l}</text>
            </g>
          );
        })}
        <text x={W / 2} y={H + 36} textAnchor="middle" fontSize={11} fill="#4a4f70">Score band in percent</text>
      </svg>
      <figcaption className="flex gap-4 mt-2 text-sm font-bold">
        <span className="flex items-center gap-2"><i style={{ width: 14, height: 14, background: '#6029f5', borderRadius: 3, display: 'inline-block' }} /> Pre course</span>
        <span className="flex items-center gap-2"><i style={{ width: 14, height: 14, background: '#04bbb1', borderRadius: 3, display: 'inline-block' }} /> Final best</span>
      </figcaption>
    </figure>
  );
}

function ModuleMatrix({ a }: { a: Analytics }) {
  return (
    <div className="table-wrap">
      <table className="data">
        <thead>
          <tr><th>Module</th><th>Reached</th><th>Completed</th><th>Completion</th><th>Avg best check</th><th>Avg last check</th><th>Avg attempts</th></tr>
        </thead>
        <tbody>
          {a.moduleMatrix.map((m, i) => (
            <tr key={m.id}>
              <td><strong>{i + 1}. {m.title}</strong><div className="hint">{m.lessons} lessons · {m.questions} questions</div></td>
              <td className="num">{m.reached}</td>
              <td className="num">{m.completed}</td>
              <td style={{ minWidth: 120 }}>
                <div className="bar" aria-hidden="true"><i style={{ width: m.completionRate + '%' }} /></div>
                <span className="mono" style={{ fontSize: '0.85rem' }}>{m.completionRate}%</span>
              </td>
              <td className="num">{pct(m.avgBest)}</td>
              <td className="num">{pct(m.avgFirst)}</td>
              <td className="num">{m.avgAttempts ?? 'No data'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function toCsv(a: Analytics): string {
  const rows: (string | number | null)[][] = [
    ['Metric', 'Value'],
    ['Course', a.title],
    ['Active learners', a.enrolled],
    ['Waitlist', a.waitlist],
    ['Certified', a.certified],
    ['Completion rate %', a.completionRate],
    ['Certification rate %', a.certificationRate],
    ['Average pre score %', a.avgPre],
    ['Average mid score %', a.avgMid],
    ['Average final best %', a.avgFinalBest],
    ['Average gain, points', a.avgUplift],
    ['First attempt pass rate %', a.firstAttemptPassRate],
    [],
    ['Module', 'Reached', 'Completed', 'Completion %', 'Avg best %', 'Avg attempts'],
    ...a.moduleMatrix.map((m) => [m.title, m.reached, m.completed, m.completionRate, m.avgBest, m.avgAttempts])
  ];
  if (a.learners.length) {
    rows.push([], ['Learner', 'Status', 'Cohort', 'Progress %', 'Pre %', 'Mid %', 'Final best %', 'Final attempts']);
    a.learners.forEach((l) => rows.push([l.name, statusLabel(l.status), l.cohort, l.progressPct, l.pre, l.mid, l.finalBest, l.finalAttempts]));
  }
  return rows.map((r) => r.map((v) => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')).join('\n');
}

function download(name: string, text: string) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function ReportView({ r }: { r: Report }) {
  const a = r.analytics;
  const external = r.format === 'external';
  return (
    <article className="card pad print-page" style={{ padding: 32 }} aria-label="Impact report">
      <div className="flex justify-between items-start gap-4 flex-wrap" style={{ borderBottom: '4px solid var(--violet)', paddingBottom: 16 }}>
        <div>
          <span className="eyebrow">{external ? 'Impact report for funders' : 'Internal program review'}</span>
          <h2 className="page-title" style={{ fontSize: '1.8rem', margin: '6px 0' }}>{a.title}</h2>
          <p className="muted" style={{ margin: 0 }}>{r.orgName}{r.period ? ' · ' + r.period : ''}{r.funder ? ' · Prepared for ' + r.funder : ''}</p>
        </div>
        <LogoLockup size={44} tagline={false} />
      </div>
      <div className="grid gap-3 grid-cols-2 md:grid-cols-4 mt-6">
        <Stat value={a.enrolled} label="Learners reached" tone="violet" />
        <Stat value={a.certified} label={'Certified at ' + a.passMark + '%'} tone="teal" />
        <Stat value={a.avgUplift === null ? 'No data' : '+' + a.avgUplift} label="Average gain in points" />
        <Stat value={a.waitlist} label="Still waiting for a seat" />
      </div>
      <h3 className="section-title mt-8">Summary</h3>
      {r.narrative.split(/\n+/).map((p, i) => <p key={i} style={{ maxWidth: '75ch' }}>{p}</p>)}
      <h3 className="section-title mt-6">Learning gains</h3>
      <div className="grid gap-6 md:grid-cols-[1fr_260px] items-start">
        <PrePostChart pre={a.preBuckets} post={a.finalBuckets} />
        <dl className="grid gap-3">
          <div><dt className="hint">Average pre course score</dt><dd className="font-bold mono">{pct(a.avgPre)}</dd></div>
          <div><dt className="hint">Average mid course score</dt><dd className="font-bold mono">{pct(a.avgMid)}</dd></div>
          <div><dt className="hint">Average best final score</dt><dd className="font-bold mono">{pct(a.avgFinalBest)}</dd></div>
          <div><dt className="hint">Passed on first final attempt</dt><dd className="font-bold mono">{pct(a.firstAttemptPassRate)}</dd></div>
          <div><dt className="hint">Completion rate</dt><dd className="font-bold mono">{a.completionRate}%</dd></div>
        </dl>
      </div>
      {external ? (
        <>
          <h3 className="section-title mt-6">Program design</h3>
          <p style={{ maxWidth: '75ch' }}>
            {a.moduleCount} modules and {a.lessonCount} signed lessons of 15 minutes or less, {minutes(a.totalMinutes)} in total. Each module ends with a short check that shows correct answers. Learners earn a certificate by scoring {a.passMark} percent in a final evaluation that does not reveal answers.
            {a.isCohort ? ' The course runs in cohorts of up to ' + a.maxCohortSize + ' learners, with ' + Math.max(1, a.cohorts.length) + ' cohort' + (a.cohorts.length === 1 ? '' : 's') + ' so far.' : ''}
          </p>
          <h3 className="section-title mt-6">Development goals</h3>
          <div className="meta-row">
            <span className="chip">SDG 4 Quality education</span>
            <span className="chip chip-teal">SDG 8 Decent work</span>
            <span className="chip chip-amber">SDG 10 Reduced inequalities</span>
          </div>
          <p className="hint mt-4">Learner level data stays private. Figures above are aggregates.</p>
        </>
      ) : (
        <>
          <h3 className="section-title mt-6">Module matrix</h3>
          <ModuleMatrix a={a} />
          <h3 className="section-title mt-6">Learners</h3>
          <div className="table-wrap">
            <table className="data">
              <thead><tr><th>Name</th><th>Status</th><th>Cohort</th><th>Progress</th><th>Pre</th><th>Mid</th><th>Final best</th><th>Attempts</th></tr></thead>
              <tbody>
                {a.learners.map((l) => (
                  <tr key={l.enrollmentId}><td>{l.name}</td><td>{statusLabel(l.status)}</td><td className="num">{l.cohort || 'Waiting'}</td><td className="num">{l.progressPct}%</td><td className="num">{pct(l.pre)}</td><td className="num">{pct(l.mid)}</td><td className="num">{pct(l.finalBest)}</td><td className="num">{l.finalAttempts}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <p className="hint mt-8">Generated on {fmtDate(r.generatedAt)} from live EdeafyX data{r.aiUsed ? '. Summary drafted with AI from these figures; review before you send it.' : '.'}</p>
    </article>
  );
}

function AnnouncementsAdmin({ courseId }: { courseId: string }) {
  const s = useSession();
  const [list, setList] = useState<{ id: string; text: string; createdAt: number }[] | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api
      .get('/api/courses/' + courseId + '/announcements')
      .then(({ data }) => setList(data.announcements || []))
      .catch(() => setList([]));
  }, [courseId]);

  useEffect(() => load(), [load]);

  const post = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try {
      await api.post('/api/org/courses/' + courseId + '/announcements', { text });
      setText('');
      s.notify('Announcement posted. Learners see it at the top of the course.', 'ok');
      load();
    } catch (e2) {
      s.notify(errMsg(e2), 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (annId: string) => {
    if (!window.confirm('Delete this announcement?')) return;
    try {
      await api.delete('/api/org/courses/' + courseId + '/announcements/' + annId);
      load();
    } catch (e2) {
      s.notify(errMsg(e2), 'error');
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <form className="card pad flex flex-col gap-3" onSubmit={post}>
        <label className="field">
          <span>New announcement</span>
          <textarea className="textarea" value={text} maxLength={1200} onChange={(e) => setText(e.target.value)} placeholder="Cohort 2 starts on Monday. The live session link is in the course chat." />
        </label>
        <button className="btn btn-primary self-start" disabled={busy || !text.trim()}>Post announcement</button>
      </form>
      {list === null ? (
        <Loading />
      ) : list.length === 0 ? (
        <Empty title="No announcements yet">The latest announcement shows at the top of every learner's course page.</Empty>
      ) : (
        <ul className="flex flex-col gap-3" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {list.map((a) => (
            <li key={a.id} className="card pad flex gap-3 items-start">
              <div className="flex-1">
                <p className="hint" style={{ margin: 0 }}>{fmtDate(a.createdAt)}</p>
                <p style={{ margin: '4px 0 0' }}>{a.text}</p>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => remove(a.id)} aria-label="Delete announcement"><Trash2 size={16} aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function Manage() {
  const { id = '' } = useParams();
  const s = useSession();
  const [a, setA] = useState<Analytics | null>(null);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState<Tab>('cohorts');
  const [reports, setReports] = useState<Report[]>([]);
  const [report, setReport] = useState<Report | null>(null);
  const [form, setForm] = useState({ format: 'external', funder: '', period: '' });
  const [busy, setBusy] = useState(false);
  const [startDate, setStartDate] = useState('');

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/api/org/courses/' + id + '/analytics');
      setA(data.analytics);
    } catch (e) {
      setErr(errMsg(e, 'Could not load this course.'));
    }
  }, [id]);

  useEffect(() => {
    load();
    api.get('/api/org/courses/' + id + '/reports').then(({ data }) => setReports(data.reports || [])).catch(() => undefined);
  }, [id, load]);

  const nextCohort = async () => {
    setBusy(true);
    try {
      const { data } = await api.post('/api/org/courses/' + id + '/next-cohort', { cohortStart: startDate });
      s.notify('Cohort ' + data.cohortNumber + ' opened. ' + data.moved + ' learners moved in from the waitlist.', 'ok');
      await load();
    } catch (e) {
      s.notify(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const generate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post('/api/org/courses/' + id + '/report', form);
      setReport(data.report);
      setReports((r) => [data.report, ...r]);
      s.notify('Report ready.', 'ok');
    } catch (e2) {
      s.notify(errMsg(e2, 'Could not create the report.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  if (err) return <div className="wrap py-10"><p className="alert alert-danger">{err}</p><Link to="/dashboard" className="inline-block mt-3">Go to my space</Link></div>;
  if (!a) return <Loading label="Loading course data" />;

  const tabs: { k: Tab; label: string; icon: typeof Users }[] = [
    { k: 'cohorts', label: 'Cohorts and learners', icon: Users },
    { k: 'analytics', label: 'Analytics', icon: BarChart3 },
    { k: 'report', label: 'Impact reports', icon: FileText },
    { k: 'news', label: 'Announcements', icon: Megaphone },
    { k: 'chat', label: 'Course chat', icon: BellRing }
  ];

  return (
    <div className="wrap py-8">
      <div className="no-print">
        <Link to="/dashboard" className="font-bold">My space</Link>
        <div className="flex flex-wrap justify-between items-end gap-3 mt-2">
          <div>
            <span className="eyebrow">{a.isCohort ? 'Cohort course, cohort ' + a.cohortNumber + ' running' : 'Self paced course'}</span>
            <h1 className="page-title">{a.title}</h1>
          </div>
          <div className="flex gap-2">
            <Link to={'/studio/' + id} className="btn btn-ghost btn-sm">Edit course</Link>
            <button className="btn btn-ghost btn-sm" onClick={() => download('edeafyx-' + a.title.replace(/\W+/g, '-').toLowerCase() + '.csv', toCsv(a))}><Download size={16} aria-hidden="true" /> Export CSV</button>
          </div>
        </div>

        {a.waitlistTriggered && (
          <div className="alert mt-4 flex flex-wrap gap-3 items-center justify-between" role="status">
            <span>{a.waitlist} people are waiting, which reached your trigger of {a.waitlistTrigger}. Open cohort {a.cohortNumber + 1} to move them in.</span>
            <button className="btn btn-primary btn-sm" onClick={() => setTab('cohorts')}>Manage cohorts</button>
          </div>
        )}

        <div className="grid gap-4 grid-cols-2 md:grid-cols-4 mt-6">
          <Stat value={a.enrolled} label="Active learners" tone="violet" />
          <Stat value={a.waitlist} label="Waitlist" />
          <Stat value={a.certified} label="Certified" tone="teal" />
          <Stat value={a.avgUplift === null ? 'No data' : '+' + a.avgUplift} label="Avg gain, pre to final" />
        </div>

        <div className="flex gap-2 mt-8 flex-wrap" role="tablist" aria-label="Course management">
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button key={t.k} role="tab" id={'tab-' + t.k} aria-selected={tab === t.k} aria-controls={'panel-' + t.k} className={'btn btn-sm ' + (tab === t.k ? 'btn-primary' : 'btn-ghost')} onClick={() => setTab(t.k)}>
                <Icon size={16} aria-hidden="true" /> {t.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-6" role="tabpanel" id={'panel-' + tab} aria-labelledby={'tab-' + tab}>
        {tab === 'cohorts' && (
          <div className="flex flex-col gap-6">
            {a.isCohort && (
              <section className="card pad">
                <h2 className="section-title">Cohorts</h2>
                <p className="muted">Each cohort holds up to {a.maxCohortSize} learners. When a learner leaves a full cohort, the first person on the waitlist moves in on their own. Open a new cohort to move a whole group.</p>
                <div className="flex flex-wrap gap-3 mt-3">
                  {a.cohorts.length === 0 && <span className="muted">No learners yet.</span>}
                  {a.cohorts.map((c) => (
                    <div key={c.cohort} className="card" style={{ padding: 14, minWidth: 160 }}>
                      <div className="eyebrow">Cohort {c.cohort}</div>
                      <div className="font-bold text-xl" style={{ fontFamily: 'var(--font-display)' }}>{c.learners} / {a.maxCohortSize}</div>
                      <div className="hint">{c.certified} certified</div>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap items-end gap-3 mt-5">
                  <label className="field"><span>Next cohort start date</span><input type="date" className="input" value={startDate} onChange={(e) => setStartDate(e.target.value)} /></label>
                  <button className="btn btn-primary" onClick={nextCohort} disabled={busy || a.waitlist === 0}>Open cohort {a.cohortNumber + 1} from waitlist</button>
                </div>
                {a.waitlist === 0 && <p className="hint mt-2">Nobody is waiting right now.</p>}
              </section>
            )}
            <section>
              <h2 className="section-title">Learners</h2>
              {a.learners.length === 0 ? (
                <Empty title="No learners yet">Share the course link so learners can enroll.</Empty>
              ) : (
                <div className="card table-wrap">
                  <table className="data">
                    <thead><tr><th>Name</th><th>Status</th><th>Cohort</th><th>Progress</th><th>Pre</th><th>Mid</th><th>Final best</th><th>Attempts</th><th>Joined</th></tr></thead>
                    <tbody>
                      {a.learners.map((l) => (
                        <tr key={l.enrollmentId}>
                          <td><strong>{l.name}</strong></td>
                          <td><span className={'chip ' + (l.status === 'CERTIFIED' ? 'chip-ok' : l.status === 'WAITLIST' ? 'chip-amber' : 'chip-line')}>{statusLabel(l.status)}</span></td>
                          <td className="num">{l.cohort || 'Waiting'}</td>
                          <td className="num">{l.progressPct}%</td>
                          <td className="num">{pct(l.pre)}</td>
                          <td className="num">{pct(l.mid)}</td>
                          <td className="num">{pct(l.finalBest)}</td>
                          <td className="num">{l.finalAttempts}</td>
                          <td>{fmtDate(l.joinedAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {tab === 'analytics' && (
          <div className="flex flex-col gap-6">
            <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
              <Stat value={pct(a.avgPre)} label="Avg pre course score" />
              <Stat value={pct(a.avgMid)} label="Avg mid course score" />
              <Stat value={pct(a.avgFinalBest)} label="Avg best final score" tone="teal" />
              <Stat value={pct(a.firstAttemptPassRate)} label="Pass on first final attempt" tone="violet" />
            </div>
            <section className="card pad">
              <h2 className="section-title">Pre course compared with final</h2>
              <p className="muted">Learners in each score band. {a.pairedLearners} learners have both scores.</p>
              <PrePostChart pre={a.preBuckets} post={a.finalBuckets} />
            </section>
            <section className="card pad">
              <h2 className="section-title">Module matrix</h2>
              <p className="muted">Low completion or low check scores point to lessons that need clearer signing or examples.</p>
              <ModuleMatrix a={a} />
            </section>
          </div>
        )}

        {tab === 'report' && (
          <div className="flex flex-col gap-6">
            <form className="card pad grid gap-4 md:grid-cols-4 items-end no-print" onSubmit={generate}>
              <label className="field"><span>Format</span>
                <select className="select" value={form.format} onChange={(e) => setForm({ ...form, format: e.target.value })}>
                  <option value="external">External, for funders</option>
                  <option value="internal">Internal, for your team</option>
                </select>
              </label>
              <label className="field"><span>Funder name</span><input className="input" value={form.funder} onChange={(e) => setForm({ ...form, funder: e.target.value })} placeholder="Optional" /></label>
              <label className="field"><span>Reporting period</span><input className="input" value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} placeholder="Q3 2026" /></label>
              <button className="btn btn-primary" disabled={busy}>{busy ? 'Writing report' : 'Create report'}</button>
            </form>
            {report && (
              <>
                <div className="flex gap-2 no-print">
                  <button className="btn btn-ghost btn-sm" onClick={() => window.print()}><Printer size={16} aria-hidden="true" /> Print or save PDF</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => download('edeafyx-report.csv', toCsv(report.analytics))}><Download size={16} aria-hidden="true" /> Data as CSV</button>
                </div>
                <ReportView r={report} />
              </>
            )}
            {reports.length > 0 && (
              <section className="card pad no-print">
                <h2 className="section-title">Earlier reports</h2>
                <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                  {reports.map((r) => (
                    <li key={r.id} className="flex justify-between items-center gap-3 py-2" style={{ borderBottom: '1px solid var(--line)' }}>
                      <span><strong>{r.format === 'external' ? 'Funder report' : 'Internal review'}</strong><span className="muted">{r.funder ? ' · ' + r.funder : ''}{r.period ? ' · ' + r.period : ''} · {fmtDate(r.generatedAt)}</span></span>
                      <button className="btn btn-ghost btn-sm" onClick={() => setReport(r)}>Open</button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}

        {tab === 'news' && <AnnouncementsAdmin courseId={id} />}

        {tab === 'chat' && <Chat courseId={id} />}
      </div>
    </div>
  );
}
