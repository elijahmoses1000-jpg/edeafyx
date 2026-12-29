import type { ReactNode } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { BookOpen, Hand, LayoutDashboard, SlidersHorizontal, Download, LogOut, X, HeartHandshake, MessagesSquare, Users } from 'lucide-react';
import DXLauncher from './DX';
import InstallHint from './InstallHint';
import { useSession } from '../lib/session';
import { Brand, useInstallPrompt } from './ui';
import { roleLabel } from '../lib/util';

export default function Layout({ children }: { children: ReactNode }) {
  const s = useSession();
  const loc = useLocation();
  const { canInstall, install } = useInstallPrompt();

  const links = [
    { to: '/bridge', label: 'Bridge' },
    { to: '/courses', label: 'Courses' },
    { to: '/signs', label: 'Signs' },
    { to: '/lab', label: 'Sign Lab' },
    { to: '/talk', label: 'Talk' },
    { to: '/community', label: 'Community' },
    { to: '/interpreters', label: 'Interpreters' },
    { to: '/dashboard', label: 'My space' }
  ];
  const tabs = [
    { to: '/courses', label: 'Learn', icon: BookOpen },
    { to: '/bridge', label: 'Bridge', icon: MessagesSquare },
    { to: '/lab', label: 'Lab', icon: Hand },
    { to: '/community', label: 'Community', icon: Users },
    { to: '/interpreters', label: 'Hire', icon: HeartHandshake },
    { to: '/dashboard', label: 'Me', icon: LayoutDashboard }
  ];
  const isOn = (to: string) => loc.pathname === to || loc.pathname.startsWith(to + '/') || (to === '/dashboard' && ['/progress', '/studio', '/manage', '/start', '/learn'].some((p) => loc.pathname.startsWith(p)));

  return (
    <div className="shell">
      <a href="#main" className="skip-link" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>
        Skip to content
      </a>
      <header className="topbar">
        <div className="wrap topbar-inner">
          <Brand />
          <nav className="nav" aria-label="Main">
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} aria-current={isOn(l.to) ? 'page' : undefined}>
                {l.label}
              </NavLink>
            ))}
          </nav>
          <div className="topbar-actions">
            <button className="dx-top" onClick={() => window.dispatchEvent(new Event('dx:open'))} aria-label="Ask DX, the assistant">
              <span className="dx-badge sm" aria-hidden="true">DX</span>
              <span className="dx-top-text">Ask DX</span>
            </button>
            <NavLink to="/access" className="icon-btn" aria-label="Access settings" title="Access settings" aria-current={isOn('/access') ? 'page' : undefined}>
              <SlidersHorizontal size={20} aria-hidden="true" />
            </NavLink>
            {canInstall && (
              <button className="btn btn-ghost btn-sm" onClick={install} aria-label="Install app">
                <Download size={16} aria-hidden="true" /> <span className="hidden sm:inline">Install app</span>
              </button>
            )}
            {s.signedIn ? (
              <>
                {s.profile && <span className="chip chip-teal hidden md:inline-flex">{roleLabel(s.profile.role)}</span>}
                <button className="btn btn-ghost btn-sm" onClick={s.signOut} aria-label="Sign out">
                  <LogOut size={16} aria-hidden="true" /> <span className="hidden sm:inline">Sign out</span>
                </button>
              </>
            ) : (
              <button className="btn btn-primary btn-sm" onClick={() => s.signIn()}>Sign in</button>
            )}
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1} style={{ outline: 'none' }}>
        {children}
      </main>

      <footer className="footer">
        <div className="wrap flex flex-col md:flex-row gap-3 md:items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="./brand-mark.webp" alt="" width={28} height={28} />
            <span>Learn in Sign. Grow Without Limits.</span>
          </div>
          <div className="flex gap-4 flex-wrap">
            <Link to="/community">Community</Link>
            <Link to="/progress">Quests and leaderboard</Link>
            <Link to="/verify">Check a certificate</Link>
            <Link to="/access">Access settings</Link>
            <Link to="/terms">Terms</Link>
            <Link to="/privacy">Privacy</Link>
            <span>EdeafyX</span>
          </div>
        </div>
      </footer>

      <nav className="tabbar" aria-label="App">
        {tabs.map((l) => {
          const Icon = l.icon;
          const active = isOn(l.to);
          return (
            <NavLink key={l.to} to={l.to} aria-current={active ? 'page' : undefined}>
              <Icon size={22} aria-hidden="true" />
              {l.label}
            </NavLink>
          );
        })}
      </nav>

      {!/^\/(bridge|lab|learn)/.test(loc.pathname) && <InstallHint />}
      <DXLauncher />

      <div className="toasts" aria-live="assertive" role="status">
        {s.toasts.map((t) => (
          <div key={t.id} className={'toast ' + t.kind}>
            <span className="flex-1">{t.text}</span>
            <button className="linkish" style={{ color: '#fff' }} onClick={() => s.dismiss(t.id)} aria-label="Dismiss message">
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
      {s.flashKey > 0 && s.settings.flash && <div key={s.flashKey} className="flash-edge" aria-hidden="true" />}
    </div>
  );
}
