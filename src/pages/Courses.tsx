import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '@appdeploy/client';
import { Search, X } from 'lucide-react';
import type { Catalogue } from '../lib/types';
import { CourseCard, Empty, Pager, SkeletonCards } from '../components/ui';
import { errMsg } from '../lib/util';

const SORTS: [string, string][] = [
  ['popular', 'Most learners'],
  ['rating', 'Best rated'],
  ['new', 'Newest'],
  ['az', 'A to Z']
];

export default function Courses() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const category = params.get('category') || '';
  const level = params.get('level') || '';
  const sort = params.get('sort') || 'popular';
  const page = Math.max(1, parseInt(params.get('page') || '1', 10) || 1);

  const [text, setText] = useState(q);
  const [data, setData] = useState<Catalogue | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [nonce, setNonce] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  const seq = useRef(0);

  const set = (patch: Record<string, string>, keepPage = false) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!keepPage) next.delete('page');
    setParams(next, { replace: true });
  };

  // Search as you type, after a short pause.
  useEffect(() => {
    if (text === q) return;
    const t = window.setTimeout(() => set({ q: text.trim() }), 320);
    return () => window.clearTimeout(t);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const my = ++seq.current;
    setLoading(true);
    setErr('');
    const qs = new URLSearchParams({ q, category, level, sort, page: String(page), size: '24' });
    api
      .get('/api/courses?' + qs.toString())
      .then(({ data: d }) => {
        if (my === seq.current) setData(d);
      })
      .catch((e) => {
        if (my === seq.current) setErr(errMsg(e, 'Could not load courses. Check your connection and try again.'));
      })
      .finally(() => {
        if (my === seq.current) setLoading(false);
      });
  }, [q, category, level, sort, page, nonce]);

  const goPage = (p: number) => {
    set({ page: String(p) }, true);
    top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const totalAll = data ? data.categories.reduce((n, c) => n + c.count, 0) : 0;
  const filtered = !!(q || category || level);

  return (
    <div className="wrap py-8">
      <div className="catalogue-head">
        <div>
          <span className="eyebrow">Course library</span>
          <h1 className="page-title">{totalAll ? totalAll.toLocaleString() + ' courses' : 'Courses'}, free to take</h1>
          <p className="muted" style={{ maxWidth: '62ch', margin: 0 }}>
            Plain English lessons with key signs, a check after every module and a certificate at 75 percent. From sign language and reading to solar installation, coding and your rights.
          </p>
        </div>
      </div>

      <div className="catalogue mt-6" ref={top} style={{ scrollMarginTop: 84 }}>
        <aside className="cat-rail" aria-label="Subjects">
          <button className={'cat-item' + (!category ? ' on' : '')} onClick={() => set({ category: '' })} aria-pressed={!category}>
            <span>All subjects</span>
            <span className="mono">{totalAll || ''}</span>
          </button>
          {(data ? data.categories : []).map((c) => (
            <button key={c.name} className={'cat-item' + (category === c.name ? ' on' : '')} onClick={() => set({ category: c.name })} aria-pressed={category === c.name}>
              <span>{c.name}</span>
              <span className="mono">{c.count}</span>
            </button>
          ))}
        </aside>

        <section aria-label="Courses">
          <div className="card pad catalogue-tools" role="search">
            <label className="field" style={{ flex: '1 1 260px' }}>
              <span>Search</span>
              <span className="relative">
                <Search size={18} className="absolute" style={{ left: 12, top: 15 }} aria-hidden="true" />
                <input className="input" style={{ paddingLeft: 38 }} value={text} onChange={(e) => setText(e.target.value)} placeholder="Try CV, solar, fingerspelling, baking" />
                {text && (
                  <button className="input-clear" onClick={() => { setText(''); set({ q: '' }); }} aria-label="Clear search">
                    <X size={16} aria-hidden="true" />
                  </button>
                )}
              </span>
            </label>
            <label className="field">
              <span>Level</span>
              <select className="select" value={level} onChange={(e) => set({ level: e.target.value })}>
                <option value="">Any level</option>
                {(data ? data.levels : ['Beginner', 'Intermediate', 'Advanced', 'All levels']).map((l) => <option key={l}>{l}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Sort</span>
              <select className="select" value={sort} onChange={(e) => set({ sort: e.target.value })}>
                {SORTS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>
            </label>
          </div>

          <div className="flex items-center justify-between gap-3 flex-wrap mt-5 mb-3" aria-live="polite">
            <p className="muted" style={{ margin: 0 }}>
              {loading && !data ? 'Loading courses' : data ? data.total.toLocaleString() + ' course' + (data.total === 1 ? '' : 's') + (category ? ' in ' + category : '') + (q ? ' matching "' + q + '"' : '') : ''}
            </p>
            {filtered && (
              <button className="linkish" onClick={() => { setText(''); setParams({}, { replace: true }); }}>Clear filters</button>
            )}
          </div>

          {err ? (
            <div className="alert alert-danger">
              {err} <button className="linkish ml-1" onClick={() => setNonce((n) => n + 1)}>Try again</button>
            </div>
          ) : loading && !data ? (
            <SkeletonCards count={9} />
          ) : data && data.courses.length === 0 ? (
            <Empty title="No courses match yet" action={<button className="btn btn-ghost" onClick={() => { setText(''); setParams({}, { replace: true }); }}>Show all courses</button>}>
              Try a shorter word, or ask DX, the assistant in the corner, to suggest a course.
            </Empty>
          ) : data ? (
            <div style={{ opacity: loading ? 0.55 : 1, transition: 'opacity 0.2s' }}>
              <div className="grid-3">
                {data.courses.map((c) => (
                  <CourseCard key={c.id} c={c} to={'/courses/' + c.id} />
                ))}
              </div>
              <Pager page={data.page} pages={data.pages} onPage={goPage} />
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
