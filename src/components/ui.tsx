import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Star, X, Users, Clock, Layers } from 'lucide-react';
import type { CourseSummary } from '../lib/types';
import { coverFor, minutes } from '../lib/util';

export function Wordmark({ size = 'md' }: { size?: 'md' | 'lg' }) {
  return (
    <span className="wordmark" style={size === 'lg' ? { fontSize: '2rem' } : undefined}>
      <span className="e">e</span>Deafy<span className="x">X</span>
    </span>
  );
}

export function Brand() {
  return (
    <Link to="/" className="brand" aria-label="EdeafyX home">
      <img src="./brand-mark.webp" alt="" width={38} height={38} />
      <Wordmark />
    </Link>
  );
}

/** Logo lockup: the fold mark over the wordmark and tagline, matching the brand sheet. */
export function LogoLockup({ size = 96, tagline = true }: { size?: number; tagline?: boolean }) {
  return (
    <div className="flex flex-col items-center" role="img" aria-label={'EdeafyX' + (tagline ? '. Learn in Sign. Grow Without Limits.' : '')}>
      <img src="./brand-mark.webp" alt="" width={size} height={size} style={{ width: size, height: size, objectFit: 'contain' }} />
      <span className="wordmark" style={{ fontSize: Math.max(18, size * 0.42) + 'px', marginTop: size * 0.08 }}>
        <span className="e">e</span>Deafy<span className="x">X</span>
      </span>
      {tagline && (
        <span style={{ fontFamily: 'var(--font-display)', fontStyle: 'italic', fontWeight: 600, fontSize: Math.max(13, size * 0.16) + 'px' }}>
          <span style={{ color: 'var(--violet-ink)' }}>Learn in Sign.</span> <span style={{ color: 'var(--teal-ink)' }}>Grow Without Limits.</span>
        </span>
      )}
    </div>
  );
}

/** The fold ribbon: one chevron per module, echoing the play fold in the logo. */
export function Ribbon({ total, done, current = -1, large = false, label }: { total: number; done: number; current?: number; large?: boolean; label?: string }) {
  const count = Math.max(total, 1);
  return (
    <div
      className={'ribbon' + (large ? ' lg' : '')}
      role="img"
      aria-label={label || done + ' of ' + total + ' modules finished'}
    >
      {Array.from({ length: count }).map((_, i) => (
        <span key={i} className={i < done ? 'done' : i === current ? 'now' : ''} />
      ))}
    </div>
  );
}

/** Loading state: a quiet skeleton of the content that is coming, with a label for screen readers. */
export function Loading({ label = 'Loading', lines = 4 }: { label?: string; lines?: number }) {
  return (
    <div className="skel-block" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      <div className="skel skel-title" aria-hidden="true" />
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="skel skel-line" style={{ width: 92 - ((i * 17) % 38) + '%' }} aria-hidden="true" />
      ))}
    </div>
  );
}

export function SkeletonCards({ count = 6, label = 'Loading courses' }: { count?: number; label?: string }) {
  return (
    <div className="grid-3" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="card skel-card" aria-hidden="true">
          <div className="skel skel-cover" />
          <div className="pad flex flex-col gap-2">
            <div className="skel skel-line" style={{ width: '80%', height: 18 }} />
            <div className="skel skel-line" style={{ width: '95%' }} />
            <div className="skel skel-line" style={{ width: '60%' }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SkeletonList({ count = 4, label = 'Loading' }: { count?: number; label?: string }) {
  return (
    <div className="flex flex-col gap-3" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="card pad flex flex-col gap-2" aria-hidden="true">
          <div className="skel skel-line" style={{ width: '30%' }} />
          <div className="skel skel-line" style={{ width: 90 - i * 7 + '%' }} />
          <div className="skel skel-line" style={{ width: 70 - i * 5 + '%' }} />
        </div>
      ))}
    </div>
  );
}

export function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null;
  const around = [page - 2, page - 1, page, page + 1, page + 2].filter((p) => p > 1 && p < pages);
  const list = [1, ...around, pages];
  const out: Array<number | 'gap'> = [];
  list.forEach((p, i) => {
    if (i > 0 && p - (list[i - 1] as number) > 1) out.push('gap');
    out.push(p);
  });
  return (
    <nav className="pager" aria-label="Pages">
      <button className="btn btn-ghost btn-sm" onClick={() => onPage(page - 1)} disabled={page <= 1}>Previous</button>
      {out.map((p, i) =>
        p === 'gap' ? (
          <span key={'g' + i} className="muted" aria-hidden="true">...</span>
        ) : (
          <button key={p} className={'pager-num' + (p === page ? ' on' : '')} aria-current={p === page ? 'page' : undefined} aria-label={'Page ' + p} onClick={() => onPage(p)}>
            {p}
          </button>
        )
      )}
      <button className="btn btn-ghost btn-sm" onClick={() => onPage(page + 1)} disabled={page >= pages}>Next</button>
    </nav>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="card pad text-center" style={{ padding: '36px 24px' }}>
      <p className="font-bold text-lg" style={{ fontFamily: 'var(--font-display)' }}>{title}</p>
      {children && <div className="muted mt-2">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const first = ref.current?.querySelector<HTMLElement>('input, select, textarea, button:not([data-close])');
    (first || ref.current)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && ref.current) {
        const f = Array.from(ref.current.querySelectorAll<HTMLElement>('a, button, input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter((el) => !el.hasAttribute('disabled'));
        if (!f.length) return;
        const a = f[0];
        const z = f[f.length - 1];
        if (e.shiftKey && document.activeElement === a) {
          e.preventDefault();
          z.focus();
        } else if (!e.shiftKey && document.activeElement === z) {
          e.preventDefault();
          a.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      prev?.focus();
    };
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" ref={ref} tabIndex={-1}>
        <div className="flex items-start justify-between gap-4 mb-4">
          <h2 id="modal-title" className="section-title" style={{ margin: 0 }}>{title}</h2>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close" data-close>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Stars({ value, count }: { value: number; count?: number }) {
  if (!count) return <span className="chip chip-line">New listing</span>;
  return (
    <span className="inline-flex items-center gap-1 font-bold" aria-label={value + ' out of 5 from ' + count + ' reviews'}>
      <Star size={16} fill="#ffb020" stroke="#8a5a00" aria-hidden="true" />
      {value.toFixed(1)}
      <span className="muted font-normal">({count})</span>
    </span>
  );
}

export function CourseCard({ c, to, footer }: { c: CourseSummary; to: string; footer?: ReactNode }) {
  return (
    <Link to={to} className="card course-card" aria-label={c.title + ', by ' + c.orgName}>
      <div className="course-top" style={{ background: coverFor(c.title) }}>
        <div className="flex justify-between items-start gap-2">
          <span className="eyebrow" style={{ color: '#dcf7f4' }}>{c.category}</span>
          {c.isCohort ? <span className="chip chip-amber">Cohort {c.cohortNumber}</span> : <span className="chip" style={{ background: 'rgba(255,255,255,0.18)', color: '#fff' }}>{c.level}</span>}
        </div>
        <div className="font-semibold" style={{ fontSize: '0.9rem', opacity: 0.95 }}>{c.signLanguage}</div>
      </div>
      <div className="course-body">
        <h3>{c.title}</h3>
        <p className="muted" style={{ margin: 0, fontSize: '0.95rem' }}>{c.shortDesc}</p>
        <div className="meta-row mt-auto">
          <span className="chip chip-line"><Layers size={14} aria-hidden="true" /> {c.lessonCount} lessons</span>
          <span className="chip chip-line"><Clock size={14} aria-hidden="true" /> {minutes(c.totalMinutes)}</span>
          {c.isCohort && <span className="chip chip-line"><Users size={14} aria-hidden="true" /> {c.maxCohortSize} seats</span>}
        </div>
        <div className="flex justify-between items-center gap-2" style={{ fontSize: '0.88rem' }}>
          <span className="muted">By {c.orgName}</span>
          {c.ratingCount ? (
            <span className="inline-flex items-center gap-1 font-bold" aria-label={c.ratingAvg + ' out of 5 from ' + c.ratingCount + ' reviews'}>
              <Star size={14} fill="#ffb020" stroke="#8a5a00" aria-hidden="true" /> {c.ratingAvg}
            </span>
          ) : null}
        </div>
        {footer}
      </div>
    </Link>
  );
}

export function Stat({ value, label, tone }: { value: ReactNode; label: string; tone?: 'violet' | 'teal' }) {
  return (
    <div className="card stat">
      <div className="v" style={{ color: tone === 'teal' ? 'var(--teal-ink)' : tone === 'violet' ? 'var(--violet-ink)' : 'var(--ink)' }}>{value}</div>
      <div className="k">{label}</div>
    </div>
  );
}

export function useInstallPrompt() {
  const [evt, setEvt] = useState<Event | null>(null);
  useEffect(() => {
    const h = (e: Event) => {
      e.preventDefault();
      setEvt(e);
    };
    window.addEventListener('beforeinstallprompt', h);
    return () => window.removeEventListener('beforeinstallprompt', h);
  }, []);
  const install = async () => {
    if (!evt) return;
    const p = evt as Event & { prompt: () => Promise<void> };
    await p.prompt();
    setEvt(null);
  };
  return { canInstall: !!evt, install };
}
