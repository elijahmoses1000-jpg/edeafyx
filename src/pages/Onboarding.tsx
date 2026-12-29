import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '@appdeploy/client';
import { GraduationCap, Building2, Hand } from 'lucide-react';
import type { Interpreter, Role } from '../lib/types';
import { useSession } from '../lib/session';
import { Loading, LogoLockup, Wordmark } from '../components/ui';
import { DAYS, SIGN_LANGUAGES, SPECIALTIES, errMsg } from '../lib/util';

const ROLES: { role: Role; title: string; text: string; icon: typeof Hand }[] = [
  { role: 'LEARNER', title: 'Learner', text: 'Take signed courses, track progress and earn certificates.', icon: GraduationCap },
  { role: 'ORGANIZATION', title: 'Organization', text: 'Publish courses, run cohorts and report impact to funders.', icon: Building2 },
  { role: 'INTERPRETER', title: 'Interpreter', text: 'List your services and accept bookings.', icon: Hand }
];

function toggle(list: string[], v: string): string[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

export function ProfileForm({ role, onSaved, submitLabel = 'Save profile' }: { role: Role; onSaved: () => void; submitLabel?: string }) {
  const s = useSession();
  const p = s.profile;
  const [listing, setListing] = useState<Interpreter | null>(null);
  const [f, setF] = useState({
    fullName: p?.fullName || s.user?.name || '',
    orgName: p?.orgName || '',
    orgType: p?.orgType || 'NGO',
    city: p?.city || '',
    country: p?.country || 'Nigeria',
    preferredSignLanguage: p?.preferredSignLanguage || 'Nigerian Sign Language',
    hourlyRate: '',
    bio: '',
    yearsExperience: '',
    certifications: '',
    languages: [] as string[],
    specialties: [] as string[],
    availability: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as string[],
    remote: true,
    onsite: true,
    active: true
  });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (role !== 'INTERPRETER' || !p?.listingId) return;
    api.get('/api/interpreters/' + p.listingId).then(({ data }) => {
      const l: Interpreter = data.interpreter;
      setListing(l);
      setF((x) => ({
        ...x,
        hourlyRate: String(l.hourlyRate),
        bio: l.bio,
        yearsExperience: String(l.yearsExperience),
        certifications: l.certifications.join('\n'),
        languages: l.languages,
        specialties: l.specialties,
        availability: l.availability,
        remote: l.remote,
        onsite: l.onsite
      }));
    }).catch(() => undefined);
  }, [role, p?.listingId]);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!f.fullName.trim()) return setErr('Add your name.');
    if (role === 'ORGANIZATION' && !f.orgName.trim()) return setErr('Add your organization name.');
    if (role === 'INTERPRETER') {
      if (!f.city.trim()) return setErr('Add your city so clients can find you.');
      if (!(parseFloat(f.hourlyRate) > 0)) return setErr('Set an hourly rate above zero.');
      if (!f.languages.length) return setErr('Pick at least one sign language you interpret.');
    }
    setBusy(true);
    try {
      const { data } = await api.post('/api/me/profile', {
        role,
        ...f,
        hourlyRate: parseFloat(f.hourlyRate) || 0,
        yearsExperience: parseInt(f.yearsExperience, 10) || 0,
        certifications: f.certifications.split('\n').map((x) => x.trim()).filter(Boolean)
      });
      s.setProfile(data.profile);
      s.notify('Profile saved.', 'ok');
      onSaved();
    } catch (e2) {
      setErr(errMsg(e2, 'Could not save your profile.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
      <label className="field"><span>{role === 'ORGANIZATION' ? 'Your name (account owner)' : 'Full name'}</span><input className="input" value={f.fullName} onChange={set('fullName')} autoComplete="name" /></label>
      {role === 'ORGANIZATION' && (
        <div className="grid-2">
          <label className="field"><span>Organization name</span><input className="input" value={f.orgName} onChange={set('orgName')} autoComplete="organization" /></label>
          <label className="field"><span>Type</span>
            <select className="select" value={f.orgType} onChange={set('orgType')}>
              {['NGO', 'School', 'Company', 'Government agency', 'Training provider', 'Faith based group'].map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
        </div>
      )}
      <div className="grid-2">
        <label className="field"><span>City</span><input className="input" value={f.city} onChange={set('city')} autoComplete="address-level2" /></label>
        <label className="field"><span>Country</span><input className="input" value={f.country} onChange={set('country')} autoComplete="country-name" /></label>
      </div>
      {role === 'LEARNER' && (
        <label className="field"><span>Sign language you prefer</span>
          <select className="select" value={f.preferredSignLanguage} onChange={set('preferredSignLanguage')}>{SIGN_LANGUAGES.map((l) => <option key={l}>{l}</option>)}</select>
        </label>
      )}
      {role === 'INTERPRETER' && (
        <>
          <div className="grid-2">
            <label className="field"><span>Hourly rate in naira</span><input className="input" inputMode="numeric" value={f.hourlyRate} onChange={set('hourlyRate')} placeholder="15000" /></label>
            <label className="field"><span>Years of experience</span><input className="input" inputMode="numeric" value={f.yearsExperience} onChange={set('yearsExperience')} /></label>
          </div>
          <fieldset className="field" style={{ border: 0, padding: 0 }}>
            <legend className="label mb-2">Sign languages you interpret</legend>
            <div className="flex flex-wrap gap-2">
              {SIGN_LANGUAGES.map((l) => (
                <button type="button" key={l} className={'btn btn-sm ' + (f.languages.includes(l) ? 'btn-primary' : 'btn-ghost')} aria-pressed={f.languages.includes(l)} onClick={() => setF((x) => ({ ...x, languages: toggle(x.languages, l) }))}>{l}</button>
              ))}
            </div>
          </fieldset>
          <fieldset className="field" style={{ border: 0, padding: 0 }}>
            <legend className="label mb-2">Specialties</legend>
            <div className="flex flex-wrap gap-2">
              {SPECIALTIES.map((l) => (
                <button type="button" key={l} className={'btn btn-sm ' + (f.specialties.includes(l) ? 'btn-teal' : 'btn-ghost')} aria-pressed={f.specialties.includes(l)} onClick={() => setF((x) => ({ ...x, specialties: toggle(x.specialties, l) }))}>{l}</button>
              ))}
            </div>
          </fieldset>
          <fieldset className="field" style={{ border: 0, padding: 0 }}>
            <legend className="label mb-2">Days you are available</legend>
            <div className="flex flex-wrap gap-2">
              {DAYS.map((d) => (
                <button type="button" key={d} className={'btn btn-sm ' + (f.availability.includes(d) ? 'btn-primary' : 'btn-ghost')} aria-pressed={f.availability.includes(d)} onClick={() => setF((x) => ({ ...x, availability: toggle(x.availability, d) }))}>{d}</button>
              ))}
            </div>
          </fieldset>
          <div className="flex gap-6 flex-wrap">
            <label className="check"><input type="checkbox" checked={f.remote} onChange={(e) => setF((x) => ({ ...x, remote: e.target.checked }))} /> I work remotely</label>
            <label className="check"><input type="checkbox" checked={f.onsite} onChange={(e) => setF((x) => ({ ...x, onsite: e.target.checked }))} /> I work on site</label>
            {listing && <label className="check"><input type="checkbox" checked={f.active} onChange={(e) => setF((x) => ({ ...x, active: e.target.checked }))} /> Show me in the directory</label>}
          </div>
          <label className="field"><span>About you</span><textarea className="textarea" value={f.bio} onChange={set('bio')} placeholder="Settings you work in, training, what clients can expect" /></label>
          <label className="field"><span>Certifications</span><textarea className="textarea" value={f.certifications} onChange={set('certifications')} placeholder="One per line" /><span className="hint">EdeafyX staff review certifications before adding the verified badge.</span></label>
        </>
      )}
      {err && <p className="alert alert-danger" role="alert">{err}</p>}
      <button className="btn btn-primary self-start" disabled={busy}>{busy ? 'Saving' : submitLabel}</button>
    </form>
  );
}

export default function Onboarding() {
  const s = useSession();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [role, setRole] = useState<Role | null>((params.get('role') as Role) || null);
  const next = params.get('next') || '/dashboard';

  useEffect(() => {
    if (s.profile) nav(next, { replace: true });
  }, [s.profile, nav, next]);

  if (!s.ready) return <Loading />;

  if (!s.signedIn) {
    return (
      <div className="wrap py-12 text-center" style={{ maxWidth: 560 }}>
        <LogoLockup />
        <h1 className="page-title mt-6">Sign in to get started</h1>
        <p className="muted">Use Google, Apple, X or an email link. No password needed.</p>
        <button className="btn btn-primary mt-5" onClick={() => s.signIn()}>Sign in</button>
      </div>
    );
  }

  return (
    <div className="wrap py-10" style={{ maxWidth: 820 }}>
      <span className="eyebrow">Set up your account</span>
      <h1 className="page-title">How will you use <Wordmark size="lg" />?</h1>
      <p className="muted">Each account has one role, so learners, organizations and interpreters each see their own workspace and data. Pick carefully, since you cannot change it later.</p>
      <div className="doors mt-6" role="radiogroup" aria-label="Account type">
        {ROLES.map((r) => {
          const Icon = r.icon;
          const on = role === r.role;
          return (
            <button
              key={r.role}
              role="radio"
              aria-checked={on}
              className="card door text-left"
              style={on ? { borderColor: 'var(--violet-ink)', borderWidth: 3, background: 'var(--violet-wash)' } : undefined}
              onClick={() => setRole(r.role)}
            >
              <span className="icon" style={{ background: '#fff', color: 'var(--violet-ink)', border: '1px solid var(--line)' }}><Icon aria-hidden="true" /></span>
              <span className="font-bold text-lg" style={{ fontFamily: 'var(--font-display)' }}>{r.title}</span>
              <span className="muted">{r.text}</span>
            </button>
          );
        })}
      </div>
      {role && (
        <div className="card pad mt-6">
          <h2 className="section-title">Your details</h2>
          <ProfileForm key={role} role={role} submitLabel="Create my account" onSaved={() => nav(next, { replace: true })} />
        </div>
      )}
    </div>
  );
}
