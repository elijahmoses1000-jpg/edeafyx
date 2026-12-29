import { error, db, storage } from '@appdeploy/sdk';
import type { RouterContext } from '@appdeploy/sdk';
import { seedCourses, seedInterpreters } from './seed';
import { isLib, loadCourse, saveLibStats } from './library';

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type Role = 'LEARNER' | 'ORGANIZATION' | 'INTERPRETER';

export interface Question {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
}

export interface Lesson {
  id: string;
  title: string;
  durationMin: number;
  videoUrl: string;
  videoPath: string;
  transcript: string;
  keySigns: string[];
}

export interface Module {
  id: string;
  title: string;
  lessons: Lesson[];
  mcqs: Question[];
}

export interface Course {
  orgUserId: string;
  orgName: string;
  title: string;
  shortDesc: string;
  detailedDesc: string;
  category: string;
  level: string;
  signLanguage: string;
  isCohort: boolean;
  maxCohortSize: number;
  waitlistTrigger: number;
  cohortNumber: number;
  cohortStart: string;
  status: 'draft' | 'published';
  preEval: Question[];
  midEval: Question[];
  finalEval: Question[];
  modules: Module[];
  enrolledCount: number;
  waitlistCount: number;
  certifiedCount: number;
  demo: boolean;
  ratingAvg?: number;
  ratingCount?: number;
  createdAt: number;
  updatedAt: number;
}

export interface Profile {
  userId: string;
  role: Role;
  fullName: string;
  email: string;
  orgName: string;
  orgType: string;
  city: string;
  country: string;
  preferredSignLanguage: string;
  listingId: string;
  createdAt: number;
  updatedAt: number;
}

export interface ModuleScore {
  best: number;
  last: number;
  attempts: number;
}

export interface Enrollment {
  learnerId: string;
  learnerName: string;
  courseId: string;
  orgUserId: string;
  status: 'STARTED' | 'WAITLIST' | 'COMPLETED' | 'CERTIFIED' | 'WITHDRAWN';
  cohort: number;
  lessonsDone: string[];
  modules: Record<string, ModuleScore>;
  pre: { score: number; at: number } | null;
  mid: { score: number; at: number } | null;
  finalAttempts: { score: number; at: number }[];
  certificateId: string;
  progressPct: number;
  createdAt: number;
  updatedAt: number;
}

export interface Listing {
  userId: string;
  name: string;
  city: string;
  country: string;
  languages: string[];
  specialties: string[];
  hourlyRate: number;
  bio: string;
  yearsExperience: number;
  certifications: string[];
  availability: string[];
  remote: boolean;
  onsite: boolean;
  rating: number;
  ratingCount: number;
  completedJobs: number;
  totalRequests: number;
  respondedRequests: number;
  verified: boolean;
  demo: boolean;
  active: boolean;
  updatedAt: number;
}

export interface Booking {
  listingId: string;
  interpreterUserId: string;
  interpreterName: string;
  requesterId: string;
  requesterName: string;
  requesterRole: Role;
  date: string;
  startTime: string;
  hours: number;
  topic: string;
  mode: 'remote' | 'onsite';
  location: string;
  notes: string;
  rate: number;
  total: number;
  status: 'pending' | 'accepted' | 'declined' | 'completed' | 'cancelled';
  stars: number;
  review: string;
  createdAt: number;
  updatedAt: number;
}

export interface Certificate {
  enrollmentId: string;
  learnerName: string;
  courseId: string;
  courseTitle: string;
  orgName: string;
  score: number;
  issuedAt: number;
}

export interface ChatMessage {
  userId: string;
  name: string;
  role: string;
  text: string;
  createdAt: number;
}

export const ADMIN_EMAILS = ['elijahmoses1000@gmail.com'];
export const PASS_MARK = 75;
export const MAX_LESSON_MIN = 15;
export const MAX_MODULE_MCQ = 5;
export const MAX_FINAL = 20;
export const FINAL_COOLDOWN_MS = 10 * 60 * 1000;

/** Accept only https links, so lesson videos cannot carry script or insecure URLs. */
export function safeUrl(v: string): string {
  const s = (v || '').trim();
  if (!s) return '';
  try {
    const u = new URL(s);
    return u.protocol === 'https:' ? u.toString().slice(0, 600) : '';
  } catch {
    return '';
  }
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

export function str(v: unknown, max = 2000): string {
  if (typeof v !== 'string') return '';
  return v.trim().slice(0, max);
}

export function num(v: unknown, fallback = 0): number {
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : fallback;
}

export function strList(v: unknown, maxItems = 20): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((x) => str(x, 120)).filter((x) => x.length > 0).slice(0, maxItems);
}

export function uid(prefix: string): string {
  return prefix + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function dayKey(ts: number): string {
  return new Date(ts).toISOString().slice(0, 10);
}

export function round(n: number): number {
  return Math.round(n * 10) / 10;
}

export function avg(list: number[]): number | null {
  if (!list.length) return null;
  return round(list.reduce((a, b) => a + b, 0) / list.length);
}

export function cleanText(t: string): string {
  return t
    .replace(/\*+/g, '')
    .replace(/#+\s?/g, '')
    .replace(/\s?[\u2014\u2013]\s?/g, ', ')
    .replace(/\s?--+\s?/g, ', ')
    .trim();
}

export async function getProfile(userId: string): Promise<(Profile & { id: string }) | null> {
  const { items } = await db.list<Profile>('profile:' + userId, { limit: 1 });
  return items.length ? (items[0] as Profile & { id: string }) : null;
}

export async function listAll<T>(table: string, limit = 200): Promise<Array<T & { id: string }>> {
  const { items } = await db.list<T>(table, { limit });
  return items as Array<T & { id: string }>;
}

export async function getOne<T>(table: string, id: string): Promise<T | null> {
  if (!id) return null;
  const [rec] = await db.get<T>(table, [id]);
  return rec || null;
}

export async function getMany<T>(table: string, ids: string[]): Promise<Array<T & { id: string }>> {
  if (!ids.length) return [];
  const out: Array<T & { id: string }> = [];
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    const recs = await db.get<T>(table, chunk);
    recs.forEach((r, idx) => {
      if (r) out.push({ ...(r as T), id: chunk[idx] });
    });
  }
  return out;
}

export async function requireProfile(ctx: RouterContext, role?: Role) {
  const profile = await getProfile(ctx.user!.userId);
  if (!profile) return { profile: null, fail: error('Finish setting up your account first.', 403) };
  if (role && profile.role !== role) {
    return { profile: null, fail: error('This action is only for ' + role.toLowerCase() + ' accounts.', 403) };
  }
  return { profile, fail: null };
}

export function isAdmin(ctx: RouterContext): boolean {
  const email = (ctx.user && ctx.user.email) || '';
  return ADMIN_EMAILS.includes(email.toLowerCase());
}

/* Seeding ----------------------------------------------------------- */

export async function ensureSeed(): Promise<void> {
  const { items } = await db.list('meta', { limit: 20 });
  if (items.some((i) => i.key === 'seed-v1')) return;
  const token = uid('seed');
  const now = Date.now();
  await db.add('meta', [{ key: 'seed-claim', at: now, token }]);
  const again = await db.list('meta', { limit: 20 });
  if (again.items.some((i) => i.key === 'seed-v1')) return;
  const claims = again.items
    .filter((i) => i.key === 'seed-claim')
    .sort((a, b) => (a.at === b.at ? String(a.token).localeCompare(String(b.token)) : a.at - b.at));
  if (claims.length && claims[0].token !== token) return;
  await db.add('meta', [{ key: 'seed-v1', at: now }]);
  const courses: Course[] = seedCourses.map((c, i) => ({
    ...c,
    orgUserId: 'edeafyx-academy',
    orgName: 'EdeafyX Academy',
    cohortNumber: 1,
    status: 'published',
    enrolledCount: 0,
    waitlistCount: 0,
    certifiedCount: 0,
    demo: true,
    createdAt: now - i * 1000,
    updatedAt: now
  }));
  await db.add('courses', courses as unknown as Record<string, unknown>[]);
  const listings: Listing[] = seedInterpreters.map((s) => ({
    ...s,
    userId: '',
    totalRequests: 0,
    respondedRequests: 0,
    verified: false,
    demo: true,
    active: true,
    updatedAt: now
  }));
  await db.add('interpreters', listings as unknown as Record<string, unknown>[]);
}

/* Course shaping ---------------------------------------------------- */

export function totalMinutes(c: Course): number {
  return c.modules.reduce((sum, m) => sum + m.lessons.reduce((s, l) => s + num(l.durationMin), 0), 0);
}

export function lessonCount(c: Course): number {
  return c.modules.reduce((sum, m) => sum + m.lessons.length, 0);
}

export function summary(c: Course & { id: string }) {
  return {
    id: c.id,
    title: c.title,
    shortDesc: c.shortDesc,
    category: c.category,
    level: c.level,
    signLanguage: c.signLanguage,
    orgName: c.orgName,
    isCohort: c.isCohort,
    maxCohortSize: c.maxCohortSize,
    cohortNumber: c.cohortNumber,
    cohortStart: c.cohortStart,
    moduleCount: c.modules.length,
    lessonCount: lessonCount(c),
    totalMinutes: totalMinutes(c),
    enrolledCount: c.enrolledCount,
    waitlistCount: c.waitlistCount,
    certifiedCount: c.certifiedCount,
    status: c.status,
    demo: !!c.demo,
    library: isLib(c.id),
    ratingAvg: c.ratingAvg || 0,
    ratingCount: c.ratingCount || 0,
    createdAt: c.createdAt
  };
}

export function stripQuestions(list: Question[]) {
  return list.map((qq) => ({ id: qq.id, question: qq.question, options: qq.options }));
}

export async function signVideos(c: Course): Promise<Record<string, string>> {
  const paths: string[] = [];
  c.modules.forEach((m) => m.lessons.forEach((l) => l.videoPath && paths.push(l.videoPath)));
  if (!paths.length) return {};
  try {
    const urls = await storage.url(paths);
    const map: Record<string, string> = {};
    urls.forEach((u) => (map[u.path] = u.url));
    return map;
  } catch (e) {
    console.warn('sign video failed', e);
    return {};
  }
}

export async function learnerView(c: Course & { id: string }) {
  const urls = await signVideos(c);
  return {
    ...summary(c),
    detailedDesc: c.detailedDesc,
    preEval: stripQuestions(c.preEval),
    midEval: stripQuestions(c.midEval),
    finalEval: stripQuestions(c.finalEval),
    finalCount: c.finalEval.length,
    modules: c.modules.map((m) => ({
      id: m.id,
      title: m.title,
      lessons: m.lessons.map((l) => ({
        id: l.id,
        title: l.title,
        durationMin: l.durationMin,
        transcript: l.transcript,
        keySigns: l.keySigns || [],
        videoUrl: l.videoPath ? urls[l.videoPath] || '' : l.videoUrl
      })),
      mcqs: stripQuestions(m.mcqs)
    }))
  };
}

export function publicView(c: Course & { id: string }) {
  return {
    ...summary(c),
    detailedDesc: c.detailedDesc,
    preCount: c.preEval.length,
    midCount: c.midEval.length,
    finalCount: c.finalEval.length,
    modules: c.modules.map((m) => ({
      id: m.id,
      title: m.title,
      mcqCount: m.mcqs.length,
      lessons: m.lessons.map((l) => ({ id: l.id, title: l.title, durationMin: l.durationMin }))
    }))
  };
}

/* Progress rules ---------------------------------------------------- */

export function moduleDone(m: Module, e: Enrollment): boolean {
  const lessonsOk = m.lessons.every((l) => e.lessonsDone.includes(l.id));
  const quizOk = m.mcqs.length === 0 || !!(e.modules[m.id] && e.modules[m.id].attempts > 0);
  return lessonsOk && quizOk;
}

export function midPoint(c: Course): number {
  return Math.ceil(c.modules.length / 2);
}

export function moduleUnlocked(c: Course, e: Enrollment, index: number): boolean {
  if (c.preEval.length && !e.pre) return false;
  for (let i = 0; i < index; i++) {
    if (!moduleDone(c.modules[i], e)) return false;
  }
  if (c.midEval.length && c.modules.length > 1 && index >= midPoint(c) && !e.mid) return false;
  return true;
}

export function allModulesDone(c: Course, e: Enrollment): boolean {
  return c.modules.every((m) => moduleDone(m, e));
}

export function computeProgress(c: Course, e: Enrollment): number {
  let total = lessonCount(c) + c.modules.filter((m) => m.mcqs.length).length;
  let done = e.lessonsDone.length + c.modules.filter((m) => m.mcqs.length && e.modules[m.id] && e.modules[m.id].attempts > 0).length;
  if (c.preEval.length) {
    total += 1;
    if (e.pre) done += 1;
  }
  if (c.midEval.length) {
    total += 1;
    if (e.mid) done += 1;
  }
  if (c.finalEval.length) {
    total += 1;
    if (e.status === 'CERTIFIED') done += 1;
  }
  if (!total) return 0;
  return Math.min(100, Math.round((done / total) * 100));
}

export function grade(questions: Question[], answers: unknown): { score: number; correct: number; results: { id: string; chosen: number; correctIndex: number; right: boolean }[] } {
  const a = (answers && typeof answers === 'object' ? answers : {}) as Record<string, unknown>;
  let correct = 0;
  const results = questions.map((qq) => {
    const chosen = num(a[qq.id], -1);
    const right = chosen === qq.correctIndex;
    if (right) correct += 1;
    return { id: qq.id, chosen, correctIndex: qq.correctIndex, right };
  });
  const score = questions.length ? Math.round((correct / questions.length) * 100) : 0;
  return { score, correct, results };
}

/* Validation for course authoring ----------------------------------- */

export function sanitizeQuestions(v: unknown, max: number, label: string): { list: Question[]; err: string } {
  if (!Array.isArray(v)) return { list: [], err: '' };
  if (v.length > max) return { list: [], err: label + ' can have at most ' + max + ' questions.' };
  const list: Question[] = [];
  for (const raw of v) {
    const r = (raw || {}) as Record<string, unknown>;
    const question = str(r.question, 500);
    const options = strList(r.options, 5).map((o) => o.slice(0, 200));
    const correctIndex = Math.floor(num(r.correctIndex, -1));
    if (!question) return { list: [], err: label + ': every question needs text.' };
    if (options.length < 2) return { list: [], err: label + ': "' + question.slice(0, 40) + '" needs at least two options.' };
    if (correctIndex < 0 || correctIndex >= options.length) return { list: [], err: label + ': pick the right answer for "' + question.slice(0, 40) + '".' };
    list.push({ id: str(r.id, 40) || uid('q'), question, options, correctIndex });
  }
  return { list, err: '' };
}

export function sanitizeCourse(body: unknown, publish: boolean): { data: Partial<Course>; err: string } {
  const b = (body || {}) as Record<string, unknown>;
  const title = str(b.title, 140);
  if (!title) return { data: {}, err: 'Add a course title.' };
  const shortDesc = str(b.shortDesc, 240);
  const detailedDesc = str(b.detailedDesc, 4000);
  const isCohort = !!b.isCohort;
  const maxCohortSize = Math.max(0, Math.floor(num(b.maxCohortSize)));
  const waitlistTrigger = Math.max(0, Math.floor(num(b.waitlistTrigger)));
  if (isCohort && maxCohortSize < 1) return { data: {}, err: 'Set a cohort size of at least 1 for a cohort course.' };

  const pre = sanitizeQuestions(b.preEval, 20, 'Pre course evaluation');
  if (pre.err) return { data: {}, err: pre.err };
  const mid = sanitizeQuestions(b.midEval, 20, 'Mid course evaluation');
  if (mid.err) return { data: {}, err: mid.err };
  const fin = sanitizeQuestions(b.finalEval, MAX_FINAL, 'Final evaluation');
  if (fin.err) return { data: {}, err: fin.err };

  const rawModules = Array.isArray(b.modules) ? b.modules : [];
  if (rawModules.length > 30) return { data: {}, err: 'A course can have at most 30 modules.' };
  const modules: Module[] = [];
  for (const rm of rawModules) {
    const r = (rm || {}) as Record<string, unknown>;
    const mTitle = str(r.title, 140);
    if (!mTitle) return { data: {}, err: 'Every module needs a title.' };
    const rawLessons = Array.isArray(r.lessons) ? r.lessons : [];
    const lessons: Lesson[] = [];
    for (const rl of rawLessons) {
      const x = (rl || {}) as Record<string, unknown>;
      const lTitle = str(x.title, 140);
      const durationMin = Math.floor(num(x.durationMin, 0));
      if (!lTitle) return { data: {}, err: 'Every lesson in "' + mTitle + '" needs a title.' };
      const rawUrl = str(x.videoUrl, 600);
      const videoUrl = safeUrl(rawUrl);
      if (rawUrl && !videoUrl) return { data: {}, err: 'The video link for "' + lTitle + '" must be a full https link.' };
      if (durationMin < 1 || durationMin > MAX_LESSON_MIN) {
        return { data: {}, err: 'Lesson "' + lTitle + '" must be between 1 and ' + MAX_LESSON_MIN + ' minutes.' };
      }
      lessons.push({
        id: str(x.id, 40) || uid('l'),
        title: lTitle,
        durationMin,
        videoUrl,
        videoPath: str(x.videoPath, 300).replace(/\.\./g, ''),
        transcript: str(x.transcript, 6000),
        keySigns: strList(x.keySigns, 12)
      });
    }
    const mcq = sanitizeQuestions(r.mcqs, MAX_MODULE_MCQ, 'Module "' + mTitle + '" check');
    if (mcq.err) return { data: {}, err: mcq.err };
    modules.push({ id: str(r.id, 40) || uid('m'), title: mTitle, lessons, mcqs: mcq.list });
  }

  if (publish) {
    if (!shortDesc) return { data: {}, err: 'Add a short description before you publish.' };
    if (!modules.length) return { data: {}, err: 'Add at least one module before you publish.' };
    if (modules.some((mm) => !mm.lessons.length)) return { data: {}, err: 'Each module needs at least one lesson before you publish.' };
    if (!fin.list.length) return { data: {}, err: 'The final evaluation is compulsory. Add at least one question before you publish.' };
  }

  return {
    data: {
      title,
      shortDesc,
      detailedDesc,
      category: str(b.category, 60) || 'General',
      level: str(b.level, 40) || 'Beginner',
      signLanguage: str(b.signLanguage, 60) || 'Nigerian Sign Language',
      isCohort,
      maxCohortSize: isCohort ? maxCohortSize : 0,
      waitlistTrigger: isCohort ? waitlistTrigger : 0,
      cohortStart: str(b.cohortStart, 20),
      preEval: pre.list,
      midEval: mid.list,
      finalEval: fin.list,
      modules,
      status: publish ? 'published' : 'draft'
    },
    err: ''
  };
}

/* Enrollment lookups ------------------------------------------------ */

export async function learnerEnrollments(userId: string) {
  const idx = await listAll<{ enrollmentId: string; courseId: string }>('enrIdxL:' + userId);
  return getMany<Enrollment>('enrollments', idx.map((i) => i.enrollmentId));
}

export async function courseEnrollments(courseId: string) {
  const idx = await listAll<{ enrollmentId: string }>('enrIdxC:' + courseId, 500);
  return getMany<Enrollment>('enrollments', idx.map((i) => i.enrollmentId));
}

export async function loadOwnEnrollment(ctx: RouterContext) {
  const id = ctx.params.id;
  const e = await getOne<Enrollment>('enrollments', id);
  if (!e || e.learnerId !== ctx.user!.userId) return { fail: error('Enrollment not found.', 404) };
  const c = await loadCourse(e.courseId, true);
  if (!c) return { fail: error('This course is no longer available.', 404) };
  if (e.status === 'WAITLIST') return { fail: error('You are on the waitlist. You can start when your cohort opens.', 403) };
  if (e.status === 'WITHDRAWN') return { fail: error('You left this course. Enroll again to continue.', 403) };
  return { e, c: { ...c, id: e.courseId }, fail: null };
}

export async function saveEnrollment(id: string, e: Enrollment, c: Course) {
  e.progressPct = computeProgress(c, e);
  if (e.status === 'STARTED' && allModulesDone(c, e) && !c.finalEval.length) e.status = 'COMPLETED';
  e.updatedAt = Date.now();
  await db.update('enrollments', [{ id, record: e as unknown as Record<string, unknown> }]);
}

export async function refreshCourseCounts(courseId: string) {
  const list = await courseEnrollments(courseId);
  if (isLib(courseId)) {
    await saveLibStats(courseId, {
      enrolledCount: list.filter((e) => e.status !== 'WAITLIST' && e.status !== 'WITHDRAWN').length,
      waitlistCount: list.filter((e) => e.status === 'WAITLIST').length,
      certifiedCount: list.filter((e) => e.status === 'CERTIFIED').length
    });
    return;
  }
  const c = await getOne<Course>('courses', courseId);
  if (!c) return;
  c.enrolledCount = list.filter((e) => e.status !== 'WAITLIST' && e.status !== 'WITHDRAWN').length;
  c.waitlistCount = list.filter((e) => e.status === 'WAITLIST').length;
  c.certifiedCount = list.filter((e) => e.status === 'CERTIFIED').length;
  await db.update('courses', [{ id: courseId, record: c as unknown as Record<string, unknown> }]);
}

/* Analytics --------------------------------------------------------- */

export function analytics(c: Course & { id: string }, list: Array<Enrollment & { id: string }>) {
  const active = list.filter((e) => e.status !== 'WAITLIST' && e.status !== 'WITHDRAWN');
  const waitlist = list.filter((e) => e.status === 'WAITLIST');
  const certified = active.filter((e) => e.status === 'CERTIFIED');
  const finished = active.filter((e) => allModulesDone(c, e));
  const preScores = active.filter((e) => e.pre).map((e) => e.pre!.score);
  const midScores = active.filter((e) => e.mid).map((e) => e.mid!.score);
  const finalBest = active.filter((e) => e.finalAttempts.length).map((e) => Math.max(...e.finalAttempts.map((a) => a.score)));
  const paired = active.filter((e) => e.pre && e.finalAttempts.length);
  const upliftList = paired.map((e) => Math.max(...e.finalAttempts.map((a) => a.score)) - e.pre!.score);
  const firstTry = active.filter((e) => e.finalAttempts.length);
  const firstPass = firstTry.filter((e) => e.finalAttempts[0].score >= PASS_MARK).length;
  const attemptsToPass = certified.map((e) => {
    const i = e.finalAttempts.findIndex((a) => a.score >= PASS_MARK);
    return i >= 0 ? i + 1 : e.finalAttempts.length;
  });

  const moduleMatrix = c.modules.map((m, i) => {
    const reached = active.filter((e) => moduleUnlocked(c, e, i)).length;
    const completed = active.filter((e) => moduleDone(m, e)).length;
    const scores = active.filter((e) => e.modules[m.id]).map((e) => e.modules[m.id]);
    return {
      id: m.id,
      title: m.title,
      reached,
      completed,
      completionRate: reached ? Math.round((completed / reached) * 100) : 0,
      avgBest: avg(scores.map((s) => s.best)),
      avgFirst: avg(scores.map((s) => s.last)),
      avgAttempts: avg(scores.map((s) => s.attempts)),
      lessons: m.lessons.length,
      questions: m.mcqs.length
    };
  });

  const buckets = (arr: number[]) => {
    const b = [0, 0, 0, 0, 0];
    arr.forEach((s) => {
      const i = Math.min(4, Math.floor(s / 20));
      b[i] += 1;
    });
    return b;
  };

  const cohorts: Record<string, { cohort: number; learners: number; certified: number }> = {};
  active.forEach((e) => {
    const k = String(e.cohort || 1);
    if (!cohorts[k]) cohorts[k] = { cohort: e.cohort || 1, learners: 0, certified: 0 };
    cohorts[k].learners += 1;
    if (e.status === 'CERTIFIED') cohorts[k].certified += 1;
  });

  return {
    courseId: c.id,
    title: c.title,
    orgName: c.orgName,
    isCohort: c.isCohort,
    cohortNumber: c.cohortNumber,
    maxCohortSize: c.maxCohortSize,
    waitlistTrigger: c.waitlistTrigger,
    enrolled: active.length,
    waitlist: waitlist.length,
    withdrawn: list.filter((e) => e.status === 'WITHDRAWN').length,
    certified: certified.length,
    completedContent: finished.length,
    completionRate: active.length ? Math.round((finished.length / active.length) * 100) : 0,
    certificationRate: active.length ? Math.round((certified.length / active.length) * 100) : 0,
    avgProgress: avg(active.map((e) => e.progressPct)),
    avgPre: avg(preScores),
    avgMid: avg(midScores),
    avgFinalBest: avg(finalBest),
    avgUplift: avg(upliftList),
    pairedLearners: paired.length,
    firstAttemptPassRate: firstTry.length ? Math.round((firstPass / firstTry.length) * 100) : null,
    avgAttemptsToPass: avg(attemptsToPass),
    preBuckets: buckets(preScores),
    finalBuckets: buckets(finalBest),
    moduleMatrix,
    cohorts: Object.values(cohorts).sort((a, b) => a.cohort - b.cohort),
    waitlistTriggered: c.isCohort && c.waitlistTrigger > 0 && waitlist.length >= c.waitlistTrigger,
    passMark: PASS_MARK,
    totalMinutes: totalMinutes(c),
    moduleCount: c.modules.length,
    lessonCount: lessonCount(c),
    learners: list.map((e) => ({
      enrollmentId: e.id,
      name: e.learnerName,
      status: e.status,
      cohort: e.cohort,
      progressPct: e.progressPct,
      pre: e.pre ? e.pre.score : null,
      mid: e.mid ? e.mid.score : null,
      finalAttempts: e.finalAttempts.length,
      finalBest: e.finalAttempts.length ? Math.max(...e.finalAttempts.map((a) => a.score)) : null,
      joinedAt: e.createdAt
    }))
  };
}

export type Analytics = ReturnType<typeof analytics>;

export function fallbackNarrative(a: Analytics, format: string, funder: string): string {
  const parts: string[] = [];
  parts.push(
    a.orgName + ' delivered "' + a.title + '" in sign language to ' + a.enrolled + ' Deaf and hard of hearing learners' +
      (a.isCohort ? ' across ' + Math.max(1, a.cohorts.length) + ' cohort' + (a.cohorts.length === 1 ? '' : 's') : '') + '.'
  );
  if (a.avgPre !== null && a.avgFinalBest !== null) {
    parts.push('Average knowledge scores moved from ' + a.avgPre + ' percent at the pre course evaluation to ' + a.avgFinalBest + ' percent at the final evaluation.');
  }
  parts.push(a.certified + ' learners earned a certificate by scoring at least ' + a.passMark + ' percent, a certification rate of ' + a.certificationRate + ' percent.');
  if (a.waitlist > 0) parts.push(a.waitlist + ' more learners are on the waitlist, which shows demand beyond current capacity.');
  if (format === 'external') {
    parts.push('This work supports SDG 4 on quality education, SDG 8 on decent work and SDG 10 on reduced inequalities' + (funder ? ', and it reflects the priorities of ' + funder : '') + '.');
  } else {
    const weak = a.moduleMatrix.filter((m) => m.avgBest !== null).sort((x, y) => (x.avgBest || 0) - (y.avgBest || 0))[0];
    if (weak) parts.push('The module with the lowest average check score is "' + weak.title + '" at ' + weak.avgBest + ' percent, which is the first place to improve signed content or examples.');
  }
  return parts.join(' ');
}

