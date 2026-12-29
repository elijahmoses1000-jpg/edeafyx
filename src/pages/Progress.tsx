import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@appdeploy/client';
import { Flame, Trophy, CheckCircle2, Circle, Lock } from 'lucide-react';
import { useSession } from '../lib/session';
import { Loading, LogoLockup } from '../components/ui';
import { errMsg, roleLabel } from '../lib/util';

export interface Progress {
  xp: number;
  weekXp: number;
  streak: number;
  bestStreak: number;
  level: { level: number; title: string; floor: number; next: number };
  badges: { key: string; title: string; detail: string; earned: boolean }[];
  quests: { key: string; title: string; done: number; target: number }[];
  questBonus: boolean;
}

interface Leader {
  rank: number;
  name: string;
  role: string;
  xp: number;
  weekXp: number;
  streak: number;
  level: number;
}

export function LevelRing({ p, size = 132 }: { p: Progress; size?: number }) {
  const span = Math.max(1, p.level.next - p.level.floor);
  const frac = Math.min(1, Math.max(0, (p.xp - p.level.floor) / span));
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label={'Level ' + p.level.level + ', ' + Math.round(frac * 100) + ' percent of the way to the next level'}>
      <defs>
        <linearGradient id="ring-g" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#6029f5" />
          <stop offset="1" stopColor="#04bbb1" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="60" r={r} fill="none" stroke="#e2def3" strokeWidth="10" />
      <circle cx="60" cy="60" r={r} fill="none" stroke="url(#ring-g)" strokeWidth="10" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} transform="rotate(-90 60 60)" />
      <text x="60" y="56" textAnchor="middle" fontFamily="Lexend, sans-serif" fontWeight="700" fontSize="30" fill="#0a0f33">{p.level.level}</text>
      <text x="60" y="78" textAnchor="middle" fontFamily="IBM Plex Mono, monospace" fontSize="10" fill="#4a4f70">LEVEL</text>
    </svg>
  );
}

export function ProgressCard() {
  const s = useSession();
  const [p, setP] = useState<Progress | null>(null);
  useEffect(() => {
    if (!s.signedIn) return;
    api.get('/api/me/progress').then(({ data }) => setP(data.progress)).catch(() => undefined);
  }, [s.signedIn, s.progressTick]);
  if (!p) return null;
  return (
    <Link to="/progress" className="card pad progress-card" aria-label="Open your progress and quests">
      <LevelRing p={p} size={96} />
      <div className="flex-1 min-w-0">
        <div className="eyebrow">{p.level.title}</div>
        <div className="font-bold" style={{ fontFamily: 'var(--font-display)', fontSize: '1.4rem' }}>{p.xp.toLocaleString()} XP</div>
        <div className="flex gap-3 flex-wrap mt-1 text-sm font-bold">
          <span className="flex items-center gap-1"><Flame size={16} style={{ color: '#d9480f' }} aria-hidden="true" /> {p.streak} day streak</span>
          <span className="muted">{p.quests.filter((q) => q.done >= q.target).length} of 3 daily quests</span>
        </div>
      </div>
    </Link>
  );
}

export default function ProgressPage() {
  const s = useSession();
  const [p, setP] = useState<Progress | null>(null);
  const [err, setErr] = useState('');
  const [scope, setScope] = useState<'week' | 'all'>('week');
  const [leaders, setLeaders] = useState<Leader[] | null>(null);

  useEffect(() => {
    if (!s.signedIn) return;
    api
      .get('/api/me/progress')
      .then(({ data }) => setP(data.progress))
      .catch((e) => setErr(errMsg(e, 'Could not load your progress.')));
  }, [s.signedIn, s.progressTick]);

  useEffect(() => {
    setLeaders(null);
    api
      .get('/api/leaderboard?scope=' + scope)
      .then(({ data }) => setLeaders(data.leaders || []))
      .catch(() => setLeaders([]));
  }, [scope, s.progressTick]);

  if (!s.ready) return <Loading />;
  if (!s.signedIn) {
    return (
      <div className="wrap py-12 text-center" style={{ maxWidth: 560 }}>
        <LogoLockup />
        <h1 className="page-title mt-6">Track your streak and badges</h1>
        <p className="muted">Sign in to earn XP for lessons, checks, Sign Lab practice and dictionary lookups.</p>
        <button className="btn btn-primary mt-5" onClick={() => s.signIn()}>Sign in</button>
      </div>
    );
  }

  return (
    <div className="wrap py-8 flex flex-col gap-8">
      <div>
        <span className="eyebrow">Progress</span>
        <h1 className="page-title">Quests, streaks and badges</h1>
      </div>
      {err && <p className="alert alert-danger">{err}</p>}
      {!p ? (
        <Loading />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
            <div className="stage pad-lg flex flex-wrap items-center gap-6">
              <div className="ring-wrap"><LevelRing p={p} size={150} /></div>
              <div className="flex-1 min-w-[200px]">
                <span className="eyebrow" style={{ color: '#7cf2e8' }}>{p.level.title}</span>
                <p className="stage-title" style={{ margin: '4px 0' }}>{p.xp.toLocaleString()} XP</p>
                <p style={{ color: '#c9c3ff', margin: 0 }}>{Math.max(0, p.level.next - p.xp)} XP to level {p.level.level + 1}. This week: {p.weekXp} XP.</p>
                <div className="flex gap-4 mt-4 flex-wrap">
                  <span className="streak-pill"><Flame size={18} aria-hidden="true" /> {p.streak} day streak</span>
                  <span className="streak-pill ghost">Best run {p.bestStreak} days</span>
                </div>
              </div>
            </div>
            <section className="card pad" aria-labelledby="quests-title">
              <h2 id="quests-title" className="section-title">Today's quests</h2>
              <ul className="flex flex-col gap-3" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {p.quests.map((q) => {
                  const done = q.done >= q.target;
                  return (
                    <li key={q.key} className="quest">
                      {done ? <CheckCircle2 size={22} style={{ color: 'var(--ok)' }} aria-hidden="true" /> : <Circle size={22} style={{ color: 'var(--ink-3)' }} aria-hidden="true" />}
                      <div className="flex-1">
                        <div className="font-bold">{q.title}</div>
                        <div className="bar mt-1"><i style={{ width: (q.done / q.target) * 100 + '%' }} /></div>
                      </div>
                      <span className="mono text-sm">{q.done}/{q.target}</span>
                    </li>
                  );
                })}
              </ul>
              <p className="hint mt-3">{p.questBonus ? 'You earned today’s 25 XP quest bonus.' : 'Finish all three for a 25 XP bonus.'}</p>
              <div className="flex gap-2 mt-3 flex-wrap">
                <Link to="/courses" className="btn btn-ghost btn-sm">Courses</Link>
                <Link to="/lab" className="btn btn-ghost btn-sm">Sign Lab</Link>
                <Link to="/signs" className="btn btn-ghost btn-sm">Dictionary</Link>
              </div>
            </section>
          </div>

          <section aria-labelledby="badges-title">
            <h2 id="badges-title" className="section-title">Badges</h2>
            <div className="badge-grid">
              {p.badges.map((b) => (
                <div key={b.key} className={'badge-tile' + (b.earned ? ' earned' : '')}>
                  <span className="badge-icon" aria-hidden="true">{b.earned ? <Trophy size={22} /> : <Lock size={18} />}</span>
                  <span className="font-bold">{b.title}</span>
                  <span className="hint">{b.detail}</span>
                  <span className="sr-only">{b.earned ? 'Earned' : 'Not earned yet'}</span>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      <section aria-labelledby="lb-title">
        <div className="flex items-end justify-between flex-wrap gap-3 mb-3">
          <h2 id="lb-title" className="section-title" style={{ margin: 0 }}>Leaderboard</h2>
          <div className="flex gap-2" role="tablist" aria-label="Leaderboard range">
            <button role="tab" aria-selected={scope === 'week'} className={'btn btn-sm ' + (scope === 'week' ? 'btn-primary' : 'btn-ghost')} onClick={() => setScope('week')}>This week</button>
            <button role="tab" aria-selected={scope === 'all'} className={'btn btn-sm ' + (scope === 'all' ? 'btn-primary' : 'btn-ghost')} onClick={() => setScope('all')}>All time</button>
          </div>
        </div>
        {leaders === null ? (
          <Loading />
        ) : leaders.length === 0 ? (
          <p className="card pad muted">Nobody has earned XP in this range yet. Finish a lesson to take the top spot.</p>
        ) : (
          <ol className="card leader-list">
            {leaders.map((l) => (
              <li key={l.rank} className={'leader' + (l.rank <= 3 ? ' top' : '')}>
                <span className="leader-rank">{l.rank}</span>
                <span className="flex-1 min-w-0">
                  <span className="font-bold block truncate">{l.name}</span>
                  <span className="hint">{roleLabel(l.role || 'LEARNER')} · Level {l.level}{l.streak > 1 ? ' · ' + l.streak + ' day streak' : ''}</span>
                </span>
                <span className="mono font-bold">{(scope === 'week' ? l.weekXp : l.xp).toLocaleString()} XP</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
