import { Suspense, lazy, useEffect } from 'react';
import { HashRouter, Routes, Route, Link, useLocation } from 'react-router-dom';
import { SessionProvider } from './lib/session';
import Layout from './components/Layout';
import { Loading } from './components/ui';
import Home from './pages/Home';
import Courses from './pages/Courses';
import CourseDetail from './pages/CourseDetail';
import Certificate, { Verify } from './pages/Certificate';
import Interpreters, { InterpreterView } from './pages/Interpreters';
import Onboarding from './pages/Onboarding';
import Dashboard from './pages/Dashboard';
import Access from './pages/Access';

// Heavier tools load on demand so the first screen stays fast on mobile data.
const Learn = lazy(() => import('./pages/Learn'));
const Studio = lazy(() => import('./pages/Studio'));
const Manage = lazy(() => import('./pages/Manage'));
const Dictionary = lazy(() => import('./pages/Dictionary'));
const Lab = lazy(() => import('./pages/Lab'));
const Bridge = lazy(() => import('./pages/Bridge'));
const Talk = lazy(() => import('./pages/Talk'));
const ProgressPage = lazy(() => import('./pages/Progress'));
const Community = lazy(() => import('./pages/Community'));
const Terms = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Terms })));
const Privacy = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Privacy })));
const DXPage = lazy(() => import('./pages/DXPage'));

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function NotFound() {
  return (
    <div className="wrap py-12">
      <h1 className="page-title">Page not found</h1>
      <p className="muted">Check the link or go back to the <Link to="/">home page</Link>.</p>
    </div>
  );
}

export default function App() {
  return (
    <HashRouter>
      <SessionProvider>
        <ScrollTop />
        <Layout>
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/courses" element={<Courses />} />
              <Route path="/courses/:id" element={<CourseDetail />} />
              <Route path="/learn/:id" element={<Learn />} />
              <Route path="/certificate/:id" element={<Certificate />} />
              <Route path="/verify" element={<Verify />} />
              <Route path="/interpreters" element={<Interpreters />} />
              <Route path="/interpreters/:id" element={<InterpreterView />} />
              <Route path="/signs" element={<Dictionary />} />
              <Route path="/lab" element={<Lab />} />
              <Route path="/bridge" element={<Bridge />} />
              <Route path="/talk" element={<Talk />} />
              <Route path="/progress" element={<ProgressPage />} />
              <Route path="/start" element={<Onboarding />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/studio/:id" element={<Studio />} />
              <Route path="/manage/:id" element={<Manage />} />
              <Route path="/access" element={<Access />} />
              <Route path="/community" element={<Community />} />
              <Route path="/dx" element={<DXPage />} />
              <Route path="/terms" element={<Terms />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </Layout>
      </SessionProvider>
    </HashRouter>
  );
}
