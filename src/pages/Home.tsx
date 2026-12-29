import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@appdeploy/client';
import { GraduationCap, Building2, Hand, ArrowRight, BookOpen, MessagesSquare, Users, Camera } from 'lucide-react';
import type { CourseSummary, Interpreter } from '../lib/types';
import { CourseCard, Ribbon, Stars } from '../components/ui';
import DigitalSigner from '../components/DigitalSigner';
import { loadMotions, planSigns } from '../lib/signer';
import type { SignItem } from '../lib/signer';
import { naira } from '../lib/util';

function HeroSigner() {
  const [items, setItems] = useState<SignItem[]>([]);
  useEffect(() => {
    let on = true;
    loadMotions()
      .then(() => on && setItems(planSigns('hello nice meet you EDEAFYX')))
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, []);
  return (
    <div className="hero-signer">
      <DigitalSigner items={items} loop speed={0.9} label="Digital signer greeting you in ASL: hello, nice to meet you, then fingerspelling EdeafyX" />
      <p className="hero-note">A digital signer driven by motion captured from real signers</p>
    </div>
  );
}

export default function Home() {
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [cats, setCats] = useState<{ name: string; count: number }[]>([]);
  const [total, setTotal] = useState(0);
  const [people, setPeople] = useState<Interpreter[]>([]);

  useEffect(() => {
    api
      .get('/api/courses?size=6')
      .then(({ data }) => {
        setCourses((data.courses || []).slice(0, 6));
        setCats(data.categories || []);
        setTotal((data.categories || []).reduce((n: number, c: { count: number }) => n + c.count, 0));
      })
      .catch(() => undefined);
    api
      .get('/api/interpreters')
      .then(({ data }) => setPeople((data.interpreters || []).slice(0, 4)))
      .catch(() => undefined);
  }, []);

  return (
    <>
      <section className="hero">
        <div className="wrap hero-grid">
          <div className="rise">
            <span className="eyebrow">Courses and interpreters for Deaf and hard of hearing people</span>
            <h1>
              Learn in <span className="v">Sign</span>.<br />
              Grow <span className="t">Without Limits</span>.
            </h1>
            <p className="lede">
              Over 1,000 free courses in plain English with key signs, a camera lab that reads your fingerspelling, translation from any language into sign, and a community that answers back.
            </p>
            <div className="flex flex-wrap gap-3 mt-7">
              <Link to="/courses" className="btn btn-primary btn-lg">Browse courses <ArrowRight size={18} aria-hidden="true" /></Link>
              <Link to="/lab" className="btn btn-ghost btn-lg"><Camera size={18} aria-hidden="true" /> Try the Sign Lab</Link>
            </div>
            <dl className="hero-stats">
              <div><dt>Courses</dt><dd>{total ? total.toLocaleString() : '1,000+'}</dd></div>
              <div><dt>Signs to look up</dt><dd>1,999</dd></div>
              <div><dt>Letters the Lab reads</dt><dd>24</dd></div>
            </dl>
          </div>
          <div className="mt-10 lg:mt-0 rise" style={{ animationDelay: '120ms' }}>
            <HeroSigner />
          </div>
        </div>
      </section>

      <section className="wrap mt-4" aria-labelledby="tools-title">
        <h2 id="tools-title" className="sr-only">Tools</h2>
        <div className="feature-strip">
          <Link to="/signs" className="feature">
            <BookOpen aria-hidden="true" />
            <span className="feature-title">Sign dictionary</span>
            <span className="muted">Search about 2,000 ASL words, watch the digital signer, and open a human signer video when you want one.</span>
          </Link>
          <Link to="/lab" className="feature">
            <Hand aria-hidden="true" />
            <span className="feature-title">Sign Lab</span>
            <span className="muted">Your camera tracks 21 points on your hand and tells you which letter you signed.</span>
          </Link>
          <Link to="/talk" className="feature">
            <MessagesSquare aria-hidden="true" />
            <span className="feature-title">Talk</span>
            <span className="muted">Live captions, a voice for typed words, and any spoken or written language turned into signs.</span>
          </Link>
          <Link to="/community" className="feature">
            <Users aria-hidden="true" />
            <span className="feature-title">Community</span>
            <span className="muted">Post, reply and meet Deaf people, families and interpreters. New posts arrive live.</span>
          </Link>
        </div>
      </section>

      <section className="wrap mt-12" aria-labelledby="doors-title">
        <h2 id="doors-title" className="section-title">Pick your path</h2>
        <div className="doors">
          <Link to="/courses" className="card door">
            <span className="icon" style={{ background: 'var(--violet-wash)', color: 'var(--violet-ink)' }}><GraduationCap aria-hidden="true" /></span>
            <span className="font-bold text-lg" style={{ fontFamily: 'var(--font-display)' }}>I want to learn</span>
            <span className="muted">Module checks that show the right answer, a course chat, an AI tutor in plain English and a certificate anyone can verify.</span>
          </Link>
          <Link to="/dashboard" className="card door">
            <span className="icon" style={{ background: 'var(--teal-wash)', color: 'var(--teal-ink)' }}><Building2 aria-hidden="true" /></span>
            <span className="font-bold text-lg" style={{ fontFamily: 'var(--font-display)' }}>We run training</span>
            <span className="muted">Upload signed courses, run cohorts with a waitlist, post announcements, compare pre and final scores and report impact to funders.</span>
          </Link>
          <Link to="/interpreters" className="card door">
            <span className="icon" style={{ background: '#fff1d6', color: '#6b4200' }}><Hand aria-hidden="true" /></span>
            <span className="font-bold text-lg" style={{ fontFamily: 'var(--font-display)' }}>I interpret</span>
            <span className="muted">List your languages, city and hourly rate. Organizations and learners send you booking requests you accept or decline.</span>
          </Link>
        </div>
      </section>

      <section className="wrap mt-12" aria-labelledby="dx-title">
        <div className="dx-band">
          <div>
            <span className="dx-badge" aria-hidden="true" style={{ width: 56, height: 56, fontSize: '1.3rem', borderRadius: 16 }}>DX</span>
            <h2 id="dx-title" className="section-title" style={{ color: '#fff', marginTop: 16 }}>Meet DX, your Deaf access assistant</h2>
            <p style={{ color: '#c9c3ff', maxWidth: '46ch', margin: 0 }}>Ask in English, Yoruba, Hausa, Igbo, Pidgin, French or any language. DX finds the right course, explains your rights, helps you write to your boss and shows you the signs.</p>
            <div className="flex gap-3 flex-wrap mt-5">
              <button className="btn btn-teal" onClick={() => window.dispatchEvent(new Event('dx:open'))}>Ask DX now</button>
              <Link to="/dx" className="btn btn-ghost" style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.35)', background: 'transparent' }}>Open full screen</Link>
            </div>
          </div>
          <ul className="dx-samples" aria-label="Things people ask DX">
            <li><span className="who">You</span> How do I ask for an interpreter at my job interview?</li>
            <li className="ans"><span className="who">DX</span> Write to the employer before the day. Say you are Deaf, ask for a sign language interpreter, and give the date and time.</li>
            <li><span className="who">You</span> Abeg, which course go help me start business?</li>
          </ul>
        </div>
      </section>

      {cats.length > 0 && (
        <section className="wrap mt-12" aria-labelledby="subjects-title">
          <div className="flex items-end justify-between mb-4 gap-3 flex-wrap">
            <h2 id="subjects-title" className="section-title" style={{ margin: 0 }}>{total.toLocaleString()} courses across {cats.length} subjects</h2>
            <Link to="/courses" className="font-bold">Browse the library</Link>
          </div>
          <div className="subject-cloud">
            {cats.map((c) => (
              <Link key={c.name} to={'/courses?category=' + encodeURIComponent(c.name)} className="subject">
                <span>{c.name}</span>
                <span className="mono">{c.count}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {courses.length > 0 && (
        <section className="wrap mt-12" aria-labelledby="new-courses">
          <div className="flex items-end justify-between mb-4">
            <h2 id="new-courses" className="section-title" style={{ margin: 0 }}>Start learning today</h2>
            <Link to="/courses" className="font-bold">All courses</Link>
          </div>
          <div className="grid-3">
            {courses.map((c) => (
              <CourseCard key={c.id} c={c} to={'/courses/' + c.id} />
            ))}
          </div>
        </section>
      )}

      <section className="wrap mt-12" aria-labelledby="how-title">
        <div className="stage pad-lg how">
          <div>
            <span className="eyebrow" style={{ color: '#7cf2e8' }}>How a course works</span>
            <h2 id="how-title" className="stage-title" style={{ marginTop: 6 }}>Every fold is a module you finish.</h2>
            <p style={{ color: '#c9c3ff', maxWidth: '46ch' }}>Start with a short pre course evaluation, work through short lessons with key signs, take a check after each module, then pass the final evaluation at 75 percent to earn your certificate.</p>
          </div>
          <div className="how-ribbon">
            <Ribbon total={5} done={3} current={3} large label="Example progress: 3 of 5 modules finished" />
            <div className="flex justify-between mt-2 mono" style={{ color: '#c9c3ff', fontSize: '0.8rem' }}>
              <span>PRE</span><span>MODULES</span><span>FINAL</span>
            </div>
          </div>
        </div>
      </section>

      {people.length > 0 && (
        <section className="wrap mt-12" aria-labelledby="interp-title">
          <div className="flex items-end justify-between mb-4">
            <h2 id="interp-title" className="section-title" style={{ margin: 0 }}>Interpreters you can book</h2>
            <Link to="/interpreters" className="font-bold">See all</Link>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {people.map((p) => (
              <Link key={p.id} to={'/interpreters/' + p.id} className="card pad flex items-center gap-4 min-w-0" style={{ minWidth: 0, textDecoration: 'none', color: 'inherit', padding: 16 }}>
                <span className="grid place-items-center font-bold" style={{ width: 52, height: 52, borderRadius: 14, background: 'linear-gradient(135deg, var(--violet), var(--teal))', color: '#fff', fontFamily: 'var(--font-display)', flex: 'none' }}>
                  {p.name.replace('Demo listing: ', '').slice(0, 1)}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="font-bold block truncate">{p.name}</span>
                  <span className="muted block truncate" style={{ fontSize: '0.9rem' }}>{p.city} · {p.languages[0]}</span>
                </span>
                <span className="text-right">
                  <span className="mono font-bold block">{naira(p.hourlyRate)}/h</span>
                  <Stars value={p.rating} count={p.ratingCount} />
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
