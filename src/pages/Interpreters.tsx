import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '@appdeploy/client';
import { MapPin, BadgeCheck, Languages, Video, Building, Briefcase, Clock } from 'lucide-react';
import type { Interpreter } from '../lib/types';
import { useSession } from '../lib/session';
import { Empty, Loading, Modal, Stars } from '../components/ui';
import { DAYS, SIGN_LANGUAGES, SPECIALTIES, errMsg, naira } from '../lib/util';

function Avatar({ name, size = 56 }: { name: string; size?: number }) {
  const n = name.replace('Demo listing: ', '');
  return (
    <span
      aria-hidden="true"
      className="grid place-items-center font-bold flex-none"
      style={{ width: size, height: size, borderRadius: size / 3.5, background: 'linear-gradient(135deg, var(--violet), var(--teal))', color: '#fff', fontFamily: 'var(--font-display)', fontSize: size / 2.4 }}
    >
      {n.slice(0, 1).toUpperCase()}
    </span>
  );
}

function VettingBar({ p }: { p: Interpreter }) {
  return (
    <div>
      <div className="flex justify-between text-sm font-bold"><span>Vetting score</span><span className="mono">{p.vettingScore}/100</span></div>
      <div className="bar mt-1" role="img" aria-label={'Vetting score ' + p.vettingScore + ' out of 100'}><i style={{ width: p.vettingScore + '%' }} /></div>
    </div>
  );
}

export default function Interpreters() {
  const [list, setList] = useState<Interpreter[] | null>(null);
  const [err, setErr] = useState('');
  const [f, setF] = useState({ q: '', location: '', language: '', specialty: '', maxRate: '', mode: '', sort: 'rating' });

  useEffect(() => {
    const t = window.setTimeout(() => {
      const params = new URLSearchParams();
      Object.entries(f).forEach(([k, v]) => v && params.set(k, v));
      api
        .get('/api/interpreters?' + params.toString())
        .then(({ data }) => {
          setList(data.interpreters || []);
          setErr('');
        })
        .catch((e) => {
          setErr(errMsg(e, 'Could not load interpreters.'));
          setList([]);
        });
    }, 250);
    return () => window.clearTimeout(t);
  }, [f]);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  return (
    <div className="wrap py-8">
      <span className="eyebrow">Interpreter marketplace</span>
      <h1 className="page-title">Book a sign language interpreter</h1>
      <p className="muted" style={{ maxWidth: '62ch' }}>Filter by city, sign language, specialty and hourly rate. Send a request and the interpreter confirms or declines it from their own dashboard.</p>

      <div className="card pad mt-6 grid gap-3 md:grid-cols-3 lg:grid-cols-6" role="search">
        <label className="field lg:col-span-2"><span>Name or topic</span><input className="input" value={f.q} onChange={set('q')} placeholder="For example medical" /></label>
        <label className="field"><span>City or country</span><input className="input" value={f.location} onChange={set('location')} placeholder="Lagos" /></label>
        <label className="field"><span>Sign language</span>
          <select className="select" value={f.language} onChange={set('language')}><option value="">Any</option>{SIGN_LANGUAGES.map((l) => <option key={l}>{l}</option>)}</select>
        </label>
        <label className="field"><span>Specialty</span>
          <select className="select" value={f.specialty} onChange={set('specialty')}><option value="">Any</option>{SPECIALTIES.map((l) => <option key={l}>{l}</option>)}</select>
        </label>
        <label className="field"><span>Max rate per hour</span><input className="input" inputMode="numeric" value={f.maxRate} onChange={set('maxRate')} placeholder="20000" /></label>
        <label className="field"><span>Work mode</span>
          <select className="select" value={f.mode} onChange={set('mode')}><option value="">Remote or on site</option><option value="remote">Remote</option><option value="onsite">On site</option></select>
        </label>
        <label className="field"><span>Sort by</span>
          <select className="select" value={f.sort} onChange={set('sort')}>
            <option value="rating">Highest rated</option>
            <option value="rate-low">Lowest rate</option>
            <option value="rate-high">Highest rate</option>
            <option value="experience">Most experience</option>
          </select>
        </label>
      </div>

      <div className="mt-6">
        {list === null ? (
          <Loading label="Loading interpreters" />
        ) : err ? (
          <p className="alert alert-danger">{err}</p>
        ) : list.length === 0 ? (
          Object.values({ ...f, sort: '' }).some(Boolean) ? (
            <Empty title="No interpreters match these filters">Widen the rate or clear the city to see more people.</Empty>
          ) : (
            <Empty
              title="Interpreters are joining now"
              action={<Link to="/start?role=INTERPRETER" className="btn btn-primary">List your services</Link>}
            >
              Sign language interpreters appear here as soon as they create a listing. If you interpret, list your languages, city and rate to start taking bookings.
            </Empty>
          )
        ) : (
          <div className="grid-3">
            {list.map((p) => (
              <article key={p.id} className="card pad flex flex-col gap-3">
                <div className="flex gap-3 items-start">
                  <Avatar name={p.name} />
                  <div className="min-w-0 flex-1">
                    <h2 className="font-bold" style={{ fontSize: '1.1rem', margin: 0 }}>{p.name}</h2>
                    <div className="muted flex items-center gap-1" style={{ fontSize: '0.92rem' }}><MapPin size={14} aria-hidden="true" /> {p.city}{p.country ? ', ' + p.country : ''}</div>
                    <div className="mt-1"><Stars value={p.rating} count={p.ratingCount} /></div>
                  </div>
                  {p.verified && <span className="chip chip-teal"><BadgeCheck size={14} aria-hidden="true" /> Verified</span>}
                </div>
                <div className="meta-row">
                  {p.languages.map((l) => <span key={l} className="chip">{l}</span>)}
                </div>
                <p className="muted" style={{ margin: 0, fontSize: '0.95rem' }}>{p.bio.slice(0, 140)}{p.bio.length > 140 ? '...' : ''}</p>
                <VettingBar p={p} />
                <div className="flex items-center justify-between mt-auto pt-2">
                  <span><span className="mono font-bold text-lg">{naira(p.hourlyRate)}</span><span className="muted"> per hour</span></span>
                  <Link to={'/interpreters/' + p.id} className="btn btn-primary btn-sm">View and book</Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function InterpreterView() {
  const { id = '' } = useParams();
  const s = useSession();
  const nav = useNavigate();
  const [p, setP] = useState<Interpreter | null>(null);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    api
      .get('/api/interpreters/' + id)
      .then(({ data }) => setP(data.interpreter))
      .catch((e) => setErr(errMsg(e, 'Interpreter not found.')));
  }, [id]);

  const startBooking = async () => {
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
      nav('/start?next=' + encodeURIComponent('/interpreters/' + id));
      return;
    }
    setOpen(true);
  };

  const verify = async () => {
    if (!p) return;
    try {
      const { data } = await api.post('/api/admin/interpreters/' + p.id + '/verify', { verified: !p.verified });
      setP(data.interpreter);
      s.notify(data.interpreter.verified ? 'Interpreter verified.' : 'Verification removed.', 'ok');
    } catch (e) {
      s.notify(errMsg(e), 'error');
    }
  };

  if (err) return <div className="wrap py-10"><p className="alert alert-danger">{err}</p></div>;
  if (!p) return <Loading label="Loading profile" />;

  return (
    <div className="wrap py-8" style={{ maxWidth: 980 }}>
      <Link to="/interpreters" className="font-bold">All interpreters</Link>
      <div className="grid gap-6 mt-4 lg:grid-cols-[1fr_320px]">
        <div className="card pad">
          <div className="flex gap-4 items-start flex-wrap">
            <Avatar name={p.name} size={84} />
            <div className="flex-1 min-w-0">
              <h1 className="page-title" style={{ margin: 0 }}>{p.name}</h1>
              <div className="muted flex items-center gap-1 mt-1"><MapPin size={16} aria-hidden="true" /> {p.city}{p.country ? ', ' + p.country : ''}</div>
              <div className="flex gap-2 mt-2 flex-wrap">
                <Stars value={p.rating} count={p.ratingCount} />
                {p.verified && <span className="chip chip-teal"><BadgeCheck size={14} aria-hidden="true" /> Verified by EdeafyX</span>}
                {p.demo && <span className="chip chip-amber">Sample listing</span>}
              </div>
            </div>
          </div>
          <p className="mt-5" style={{ maxWidth: '65ch' }}>{p.bio || 'No bio yet.'}</p>
          <div className="grid-2 mt-5">
            <div><div className="label flex items-center gap-2"><Languages size={16} aria-hidden="true" /> Sign languages</div><div className="meta-row mt-2">{p.languages.map((l) => <span className="chip" key={l}>{l}</span>)}</div></div>
            <div><div className="label flex items-center gap-2"><Briefcase size={16} aria-hidden="true" /> Specialties</div><div className="meta-row mt-2">{p.specialties.length ? p.specialties.map((l) => <span className="chip chip-teal" key={l}>{l}</span>) : <span className="muted">Not listed</span>}</div></div>
            <div><div className="label flex items-center gap-2"><Clock size={16} aria-hidden="true" /> Available days</div><div className="meta-row mt-2">{DAYS.map((d) => <span key={d} className={'chip ' + (p.availability.includes(d) ? 'chip-ink' : 'chip-line')} aria-label={d + (p.availability.includes(d) ? ' available' : ' not available')}>{d}</span>)}</div></div>
            <div><div className="label">Works</div><div className="meta-row mt-2">{p.remote && <span className="chip chip-line"><Video size={14} aria-hidden="true" /> Remote</span>}{p.onsite && <span className="chip chip-line"><Building size={14} aria-hidden="true" /> On site</span>}</div></div>
          </div>
          {p.certifications.length > 0 && (
            <div className="mt-5"><div className="label">Certifications</div><ul className="mt-2" style={{ paddingLeft: 20, listStyle: 'disc' }}>{p.certifications.map((c) => <li key={c}>{c}</li>)}</ul></div>
          )}
        </div>
        <aside className="flex flex-col gap-4">
          <div className="card pad">
            <div className="mono font-bold" style={{ fontSize: '1.8rem' }}>{naira(p.hourlyRate)}</div>
            <div className="muted">per hour</div>
            <button className="btn btn-primary btn-block mt-4" onClick={startBooking} disabled={!!s.profile && s.profile.listingId === p.id}>Request a booking</button>
            {p.demo && <p className="hint mt-3">This is a sample listing that shows how the marketplace works. Requests stay pending because no real interpreter manages it.</p>}
          </div>
          <div className="card pad flex flex-col gap-3">
            <h2 className="section-title" style={{ margin: 0, fontSize: '1.1rem' }}>Vetting metrics</h2>
            <VettingBar p={p} />
            <dl className="grid grid-cols-2 gap-3 mt-1">
              <div><dt className="hint">Experience</dt><dd className="font-bold">{p.yearsExperience} years</dd></div>
              <div><dt className="hint">Jobs completed</dt><dd className="font-bold">{p.completedJobs}</dd></div>
              <div><dt className="hint">Response rate</dt><dd className="font-bold">{p.responseRate === null ? 'No requests yet' : p.responseRate + '%'}</dd></div>
              <div><dt className="hint">Profile complete</dt><dd className="font-bold">{p.profileCompleteness}%</dd></div>
            </dl>
            {s.isAdmin && <button className="btn btn-ghost btn-sm" onClick={verify}>{p.verified ? 'Remove verification' : 'Mark as verified'}</button>}
          </div>
        </aside>
      </div>
      {open && <BookingModal p={p} onClose={() => setOpen(false)} />}
    </div>
  );
}

function BookingModal({ p, onClose }: { p: Interpreter; onClose: () => void }) {
  const s = useSession();
  const nav = useNavigate();
  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({ date: today, startTime: '10:00', hours: '2', topic: '', mode: p.remote ? 'remote' : 'onsite', location: '', notes: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm((x) => ({ ...x, [k]: e.target.value }));
  const hours = parseFloat(form.hours) || 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.topic.trim()) {
      setErr('Describe what the session is about.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      await api.post('/api/bookings', { listingId: p.id, ...form, hours });
      s.notify('Request sent to ' + p.name.replace('Demo listing: ', '') + '.', 'ok');
      onClose();
      nav('/dashboard');
    } catch (e2) {
      setErr(errMsg(e2, 'Could not send the request.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={'Book ' + p.name.replace('Demo listing: ', '')} onClose={onClose}>
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <div className="grid-2">
          <label className="field"><span>Date</span><input type="date" className="input" min={today} value={form.date} onChange={set('date')} required /></label>
          <label className="field"><span>Start time</span><input type="time" className="input" value={form.startTime} onChange={set('startTime')} /></label>
          <label className="field"><span>Hours</span><input type="number" className="input" min={0.5} max={12} step={0.5} value={form.hours} onChange={set('hours')} /></label>
          <label className="field"><span>Mode</span>
            <select className="select" value={form.mode} onChange={set('mode')}>
              {p.remote && <option value="remote">Remote</option>}
              {p.onsite && <option value="onsite">On site</option>}
            </select>
          </label>
        </div>
        <label className="field"><span>What is the session about?</span><input className="input" value={form.topic} onChange={set('topic')} placeholder="Staff training day, hospital visit, job interview" /></label>
        {form.mode === 'onsite' && <label className="field"><span>Address</span><input className="input" value={form.location} onChange={set('location')} /></label>}
        <label className="field"><span>Notes for the interpreter</span><textarea className="textarea" value={form.notes} onChange={set('notes')} placeholder="Names, vocabulary, documents to read first" /></label>
        <div className="card pad flex justify-between items-center" style={{ background: 'var(--paper)' }}>
          <span className="font-bold">Estimated total</span>
          <span className="mono font-bold text-lg">{naira(p.hourlyRate * hours)}</span>
        </div>
        {err && <p className="alert alert-danger" role="alert">{err}</p>}
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Sending' : 'Send booking request'}</button>
      </form>
    </Modal>
  );
}
