import { db, ai } from '@appdeploy/sdk';
import type { Course, Lesson, Module, Question } from './core';
import { D01 } from './catalogue/d01';
import { D02 } from './catalogue/d02';
import { D03 } from './catalogue/d03';
import { D04 } from './catalogue/d04';
import { D05 } from './catalogue/d05';
import { D06 } from './catalogue/d06';
import { D07 } from './catalogue/d07';
import { D08 } from './catalogue/d08';
import { D09 } from './catalogue/d09';
import { D10 } from './catalogue/d10';
import { D11 } from './catalogue/d11';
import { D12 } from './catalogue/d12';
import { D13 } from './catalogue/d13';
import { D14 } from './catalogue/d14';
import { D15 } from './catalogue/d15';
import { D16 } from './catalogue/d16';
import { D17 } from './catalogue/d17';
import { D18 } from './catalogue/d18';
import { D19 } from './catalogue/d19';
import { D20 } from './catalogue/d20';

/*
 * The EdeafyX library: 1,000 courses written as outlines in code.
 * Lesson text, key signs, module checks and evaluations are written once per course,
 * the first time a learner enrolls, then stored and never rewritten, so every learner
 * of a course sees and is graded on the same questions.
 */

export type LibRow = [string, number, number, string, Array<[string, string[]]>];

export const CATEGORIES = [
  'Sign language and Deaf culture',
  'Reading and writing English',
  'Everyday maths and numeracy',
  'Digital skills',
  'Coding and web development',
  'Data and AI literacy',
  'Design and creative media',
  'Entrepreneurship',
  'Money and personal finance',
  'Career and job readiness',
  'Workplace communication',
  'Rights and advocacy',
  'Health and wellbeing',
  'Safety and emergencies',
  'Fashion and tailoring',
  'Food, catering and baking',
  'Beauty and hair',
  'Building trades and repairs',
  'Agriculture and agribusiness',
  'Phone and electronics repair',
  'Science and nature',
  'Parenting and family',
  'Teaching Deaf learners',
  'Interpreting and access',
  'Inclusion for employers'
];

export const LEVELS = ['Beginner', 'Intermediate', 'Advanced', 'All levels'];

const ROWS: LibRow[] = [
  ...D01, ...D02, ...D03, ...D04, ...D05, ...D06, ...D07, ...D08, ...D09, ...D10,
  ...D11, ...D12, ...D13, ...D14, ...D15, ...D16, ...D17, ...D18, ...D19, ...D20
];
export const LIB_COUNT = ROWS.length;
export const LIB_ORG_ID = 'edeafyx-academy';
export const LIB_ORG_NAME = 'EdeafyX Academy';
const LIB_CREATED = Date.UTC(2026, 8, 1);
const MODULE_QS = 3;
const PRE_QS = 4;
const MID_QS = 4;
const FINAL_QS = 8;

export function libId(index: number): string {
  return 'lib-' + String(index + 1).padStart(4, '0');
}

export function isLib(id: string): boolean {
  return /^lib-\d{4}$/.test(id || '');
}

function rowIndex(id: string): number {
  if (!isLib(id)) return -1;
  const i = parseInt(id.slice(4), 10) - 1;
  return i >= 0 && i < ROWS.length ? i : -1;
}

/* Stats ------------------------------------------------------------- */

export interface LibStats {
  enrolledCount: number;
  waitlistCount: number;
  certifiedCount: number;
  ratingAvg: number;
  ratingCount: number;
}

const EMPTY_STATS: LibStats = { enrolledCount: 0, waitlistCount: 0, certifiedCount: 0, ratingAvg: 0, ratingCount: 0 };

async function readStats(id: string): Promise<(LibStats & { id?: string }) | null> {
  const { items } = await db.list<LibStats>('libs:' + id, { limit: 1 });
  return items.length ? (items[0] as LibStats & { id: string }) : null;
}

/** Save counts and ratings for one library course, and mirror them into the catalogue cache. */
export async function saveLibStats(id: string, patch: Partial<LibStats>): Promise<void> {
  const prev = await readStats(id);
  const next: LibStats = { ...EMPTY_STATS, ...(prev || {}), ...patch };
  delete (next as LibStats & { id?: string }).id;
  if (prev && prev.id) await db.update('libs:' + id, [{ id: prev.id, record: next as unknown as Record<string, unknown> }]);
  else await db.add('libs:' + id, [next as unknown as Record<string, unknown>]);
  try {
    const { items } = await db.list<{ stats: Record<string, LibStats> }>('libagg', { limit: 1 });
    const agg = items[0];
    const stats = { ...((agg && agg.stats) || {}) };
    stats[id] = next;
    if (agg) await db.update('libagg', [{ id: agg.id, record: { stats } }]);
    else await db.add('libagg', [{ stats }]);
  } catch (e) {
    console.warn('libagg update failed', e);
  }
}

export async function allLibStats(): Promise<Record<string, LibStats>> {
  try {
    const { items } = await db.list<{ stats: Record<string, LibStats> }>('libagg', { limit: 1 });
    return (items[0] && items[0].stats) || {};
  } catch {
    return {};
  }
}

/* Content ----------------------------------------------------------- */

interface LessonContent {
  transcript: string;
  keySigns: string[];
  durationMin: number;
}

interface LibContent {
  courseId: string;
  lessons: Record<string, LessonContent>;
  mcqs: Record<string, Question[]>;
  preEval: Question[];
  midEval: Question[];
  finalEval: Question[];
  aiParts: number;
  createdAt: number;
}

async function readContent(id: string): Promise<LibContent | null> {
  const { items } = await db.list<LibContent>('libc:' + id, { limit: 5 });
  if (!items.length) return null;
  // Two learners can enroll at the same moment. The first record written wins for everyone.
  items.sort((a, b) => a.createdAt - b.createdAt);
  return items[0] as LibContent;
}

const STOP = new Set('a an and the of for to in on at with your you how what when why from into by or as is are be it its use using make build set get keep find learn basic basics simple first new more about this that their our work'.split(' '));

function keyWords(title: string): string[] {
  return Array.from(
    new Set(
      title
        .replace(/[^A-Za-z ]/g, ' ')
        .split(/\s+/)
        .map((w) => w.toLowerCase())
        .filter((w) => w.length > 2 && !STOP.has(w))
    )
  )
    .slice(0, 4)
    .map((w) => w.toUpperCase());
}

function lower(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}

function rotate(qid: string, question: string, options: string[], correct: number, seed: number): Question {
  const shift = seed % options.length;
  const rotated = options.map((_, i) => options[(i + shift) % options.length]);
  return { id: qid, question, options: rotated, correctIndex: (correct - shift + options.length) % options.length };
}

function fallbackLesson(row: LibRow, mi: number, li: number): LessonContent {
  const [title, , , desc, mods] = row;
  const [mTitle, lessons] = mods[mi];
  const lt = lessons[li];
  const next = lessons[li + 1] || (mods[mi + 1] ? mods[mi + 1][1][0] : '');
  const transcript = [
    'This lesson belongs to the module "' + mTitle + '" in the course ' + title + '.',
    'The goal is simple: ' + lower(lt) + '.',
    desc,
    'Read each step slowly. Watch the key signs for this lesson in the sign dictionary, then copy them with your own hands.',
    'Write down one way you will use this at home, at school or at work this week.',
    next ? 'When you are ready, move on to "' + next + '".' : 'When you are ready, take the check at the end of this module.'
  ].join(' ');
  return { transcript, keySigns: keyWords(lt), durationMin: 8 + ((mi * 3 + li) % 5) };
}

function fallbackModuleQs(id: string, row: LibRow, mi: number): Question[] {
  const mods = row[4];
  const [mTitle, lessons] = mods[mi];
  const other = mods[(mi + 1) % mods.length][1];
  const otherModule = mods[(mi + 1) % mods.length][0];
  return lessons.slice(0, MODULE_QS).map((lt, qi) =>
    rotate(
      id + '-m' + (mi + 1) + '-q' + (qi + 1),
      'Which lesson belongs to the module "' + mTitle + '"?',
      [lt, other[qi % other.length], otherModule, 'None of these'],
      0,
      qi + mi + 1
    )
  );
}

function fallbackEval(id: string, row: LibRow, kind: 'pre' | 'mid' | 'final', count: number): Question[] {
  const [title, cat, , , mods] = row;
  const pool: Question[] = [];
  const flat: Array<{ m: string; l: string; mi: number }> = [];
  mods.forEach(([m, ls], mi) => ls.forEach((l) => flat.push({ m, l, mi })));
  const scope = kind === 'mid' ? flat.filter((f) => f.mi < Math.ceil(mods.length / 2)) : flat;
  scope.forEach((f, i) => {
    const wrongModule = mods[(f.mi + 1) % mods.length][0];
    const wrongModule2 = mods[(f.mi + 2) % mods.length][0];
    pool.push(
      rotate(
        id + '-' + kind + '-q' + (i + 1),
        'In ' + title + ', which module teaches "' + lower(f.l) + '"?',
        [f.m, wrongModule, wrongModule2, 'It is not part of this course'],
        0,
        i + 2
      )
    );
  });
  if (kind === 'pre') {
    pool.unshift(
      rotate(id + '-pre-q0', 'Which subject area is this course part of?', [CATEGORIES[cat], CATEGORIES[(cat + 3) % CATEGORIES.length], CATEGORIES[(cat + 7) % CATEGORIES.length], CATEGORIES[(cat + 11) % CATEGORIES.length]], 0, 1)
    );
  }
  return pool.slice(0, count);
}

function fallbackContent(id: string, row: LibRow): LibContent {
  const lessons: Record<string, LessonContent> = {};
  const mcqs: Record<string, Question[]> = {};
  row[4].forEach(([, ls], mi) => {
    ls.forEach((_, li) => (lessons[id + '-m' + (mi + 1) + '-l' + (li + 1)] = fallbackLesson(row, mi, li)));
    mcqs[id + '-m' + (mi + 1)] = fallbackModuleQs(id, row, mi);
  });
  return {
    courseId: id,
    lessons,
    mcqs,
    preEval: fallbackEval(id, row, 'pre', PRE_QS),
    midEval: fallbackEval(id, row, 'mid', MID_QS),
    finalEval: fallbackEval(id, row, 'final', FINAL_QS),
    aiParts: 0,
    createdAt: Date.now()
  };
}

/* AI writing -------------------------------------------------------- */

const WRITER_SYSTEM =
  'You write course content for EdeafyX, a learning platform for Deaf and hard of hearing adults. Many learners read English as a second language after a sign language. ' +
  'Write short, plain, active sentences with concrete steps and local examples from Nigeria and West Africa where they help. No idioms, no filler, no motivational talk. ' +
  'Be factually careful. For health, law and money give general information and say when to ask a professional. ' +
  'Never use asterisks, hash signs, bullet symbols, em dashes, en dashes or double hyphens. Return JSON only.';

const QUESTION_SCHEMA = {
  type: 'object',
  properties: {
    question: { type: 'string' },
    options: { type: 'array', items: { type: 'string' }, minItems: 4, maxItems: 4 },
    correctIndex: { type: 'integer' }
  },
  required: ['question', 'options', 'correctIndex']
};

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      }
    );
  });
}

function clean(t: unknown, max = 3000): string {
  if (typeof t !== 'string') return '';
  return t
    .replace(/\*+/g, '')
    .replace(/#+\s?/g, '')
    .replace(/\s?[\u2014\u2013]\s?/g, ', ')
    .replace(/\s?--+\s?/g, ', ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function cleanQuestions(raw: unknown, idPrefix: string, count: number, fallback: Question[]): { list: Question[]; ok: boolean } {
  const arr = Array.isArray(raw) ? raw : [];
  const list: Question[] = [];
  arr.forEach((r) => {
    const x = (r || {}) as Record<string, unknown>;
    const question = clean(x.question, 400);
    const options = (Array.isArray(x.options) ? x.options : []).map((o) => clean(o, 200)).filter(Boolean);
    const ci = typeof x.correctIndex === 'number' ? Math.floor(x.correctIndex) : -1;
    if (!question || options.length < 3 || ci < 0 || ci >= options.length) return;
    if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) return;
    list.push({ id: '', question, options, correctIndex: ci });
  });
  const ok = list.length >= count;
  const out = list.slice(0, count);
  for (let i = out.length; i < count && fallback[i]; i++) out.push(fallback[i]);
  // Spread the right answers across positions so the pattern is not guessable.
  return {
    list: out.map((q, i) => {
      const target = (i * 3 + idPrefix.length) % q.options.length;
      if (q.correctIndex === target) return { ...q, id: idPrefix + (i + 1) };
      const options = q.options.slice();
      const right = options[q.correctIndex];
      options[q.correctIndex] = options[target];
      options[target] = right;
      return { id: idPrefix + (i + 1), question: q.question, options, correctIndex: target };
    }),
    ok
  };
}

async function writeModule(id: string, row: LibRow, mi: number, base: LibContent): Promise<boolean> {
  const [title, cat, level, desc, mods] = row;
  const [mTitle, lessons] = mods[mi];
  const res = await withTimeout(
    ai.generate({
      system: WRITER_SYSTEM,
      prompt:
        'Course: ' + title + ' (' + CATEGORIES[cat] + ', ' + LEVELS[level] + ')\nCourse summary: ' + desc +
        '\nModule ' + (mi + 1) + ' of ' + mods.length + ': ' + mTitle +
        '\nLessons in order: ' + lessons.map((l, i) => i + 1 + '. ' + l).join('; ') +
        '\n\nFor each lesson write: transcript (120 to 180 words, teach the lesson with clear steps or facts and one short worked example), keySigns (3 to 5 common single English words from the lesson that a learner could look up in an ASL dictionary, lowercase), durationMin (whole number from 6 to 12). ' +
        'Then write exactly ' + MODULE_QS + ' multiple choice questions that check understanding of these lessons. Each has 4 options, one correct, and plausible wrong options. correctIndex is 0 based.',
      schema: {
        type: 'object',
        properties: {
          lessons: {
            type: 'array',
            minItems: lessons.length,
            maxItems: lessons.length,
            items: {
              type: 'object',
              properties: {
                transcript: { type: 'string' },
                keySigns: { type: 'array', items: { type: 'string' }, maxItems: 5 },
                durationMin: { type: 'integer' }
              },
              required: ['transcript', 'keySigns', 'durationMin']
            }
          },
          questions: { type: 'array', items: QUESTION_SCHEMA, minItems: MODULE_QS, maxItems: MODULE_QS }
        },
        required: ['lessons', 'questions']
      },
      maxTokens: 3000,
      temperature: 0.4,
      thinkingMode: 'NONE'
    }),
    26000
  );
  const parsed = JSON.parse(res.text || '{}') as { lessons?: Array<Record<string, unknown>>; questions?: unknown };
  const ls = Array.isArray(parsed.lessons) ? parsed.lessons : [];
  let good = 0;
  lessons.forEach((_, li) => {
    const lid = id + '-m' + (mi + 1) + '-l' + (li + 1);
    const x = ls[li] || {};
    const transcript = clean(x.transcript, 2500);
    if (transcript.split(' ').length < 60) return;
    const keySigns = (Array.isArray(x.keySigns) ? x.keySigns : [])
      .map((k) => clean(k, 24).toUpperCase().replace(/[^A-Z ]/g, '').trim())
      .filter(Boolean)
      .slice(0, 5);
    const d = typeof x.durationMin === 'number' ? Math.round(x.durationMin) : 8;
    base.lessons[lid] = { transcript, keySigns: keySigns.length ? keySigns : base.lessons[lid].keySigns, durationMin: Math.min(12, Math.max(5, d)) };
    good += 1;
  });
  const mid = id + '-m' + (mi + 1);
  const q = cleanQuestions(parsed.questions, mid + '-q', MODULE_QS, base.mcqs[mid]);
  base.mcqs[mid] = q.list;
  return good === lessons.length && q.ok;
}

async function writeEvals(id: string, row: LibRow, base: LibContent): Promise<boolean> {
  const [title, cat, level, desc, mods] = row;
  const half = Math.ceil(mods.length / 2);
  const outline = mods.map(([m, ls], i) => 'Module ' + (i + 1) + ': ' + m + ' (' + ls.join('; ') + ')').join('\n');
  const res = await withTimeout(
    ai.generate({
      system: WRITER_SYSTEM,
      prompt:
        'Course: ' + title + ' (' + CATEGORIES[cat] + ', ' + LEVELS[level] + ')\nSummary: ' + desc + '\nOutline:\n' + outline +
        '\n\nWrite three sets of multiple choice questions with 4 options each, one correct, plausible wrong options, correctIndex 0 based. ' +
        'pre: exactly ' + PRE_QS + ' questions a newcomer might partly know, covering the whole course. ' +
        'mid: exactly ' + MID_QS + ' questions only about modules 1 to ' + half + '. ' +
        'final: exactly ' + FINAL_QS + ' questions across all modules that test applying the skills, harder than pre. Do not repeat questions between sets.',
      schema: {
        type: 'object',
        properties: {
          pre: { type: 'array', items: QUESTION_SCHEMA, minItems: PRE_QS, maxItems: PRE_QS },
          mid: { type: 'array', items: QUESTION_SCHEMA, minItems: MID_QS, maxItems: MID_QS },
          final: { type: 'array', items: QUESTION_SCHEMA, minItems: FINAL_QS, maxItems: FINAL_QS }
        },
        required: ['pre', 'mid', 'final']
      },
      maxTokens: 3500,
      temperature: 0.4,
      thinkingMode: 'NONE'
    }),
    26000
  );
  const parsed = JSON.parse(res.text || '{}') as { pre?: unknown; mid?: unknown; final?: unknown };
  const pre = cleanQuestions(parsed.pre, id + '-pre-q', PRE_QS, base.preEval);
  const mid = cleanQuestions(parsed.mid, id + '-mid-q', MID_QS, base.midEval);
  const fin = cleanQuestions(parsed.final, id + '-final-q', FINAL_QS, base.finalEval);
  base.preEval = pre.list;
  base.midEval = mid.list;
  base.finalEval = fin.list;
  return pre.ok && mid.ok && fin.ok;
}

/** Write and store the course content once. Safe to call many times. */
export async function ensureLibContent(id: string): Promise<LibContent | null> {
  const i = rowIndex(id);
  if (i < 0) return null;
  const existing = await readContent(id);
  if (existing) return existing;
  const row = ROWS[i];
  const content = fallbackContent(id, row);
  const jobs: Array<Promise<boolean>> = row[4].map((_, mi) => writeModule(id, row, mi, content).catch((e) => (console.warn('lib module write failed', id, mi, e), false)));
  jobs.push(writeEvals(id, row, content).catch((e) => (console.warn('lib eval write failed', id, e), false)));
  const results = await Promise.all(jobs);
  content.aiParts = results.filter(Boolean).length;
  content.createdAt = Date.now();
  const again = await readContent(id);
  if (again) return again;
  await db.add('libc:' + id, [content as unknown as Record<string, unknown>]);
  return (await readContent(id)) || content;
}

/* Course building --------------------------------------------------- */

function detailed(row: LibRow): string {
  const mods = row[4];
  return (
    row[3] +
    ' You will work through ' + mods.length + ' modules: ' +
    mods.map((m) => m[0]).slice(0, -1).join(', ') + ' and ' + mods[mods.length - 1][0] + '. ' +
    'Every lesson has a plain English transcript and key signs you can play in the sign dictionary. ' +
    'A short check closes each module and shows the right answers, and the final evaluation earns you a certificate at 75 percent.'
  );
}

export function buildLibCourse(id: string, stats: LibStats | null, content: LibContent | null): (Course & { id: string; library: boolean }) | null {
  const i = rowIndex(id);
  if (i < 0) return null;
  const row = ROWS[i];
  const [title, cat, level, desc, mods] = row;
  const base = content || fallbackContent(id, row);
  const s = stats || EMPTY_STATS;
  const modules: Module[] = mods.map(([mTitle, ls], mi) => {
    const mid = id + '-m' + (mi + 1);
    const lessons: Lesson[] = ls.map((lt, li) => {
      const lid = mid + '-l' + (li + 1);
      const lc = base.lessons[lid] || fallbackLesson(row, mi, li);
      return { id: lid, title: lt, durationMin: lc.durationMin, videoUrl: '', videoPath: '', transcript: lc.transcript, keySigns: lc.keySigns };
    });
    return { id: mid, title: mTitle, lessons, mcqs: base.mcqs[mid] || fallbackModuleQs(id, row, mi) };
  });
  return {
    id,
    library: true,
    orgUserId: LIB_ORG_ID,
    orgName: LIB_ORG_NAME,
    title,
    shortDesc: desc,
    detailedDesc: detailed(row),
    category: CATEGORIES[cat],
    level: LEVELS[level],
    signLanguage: 'Plain English with ASL key signs',
    isCohort: false,
    maxCohortSize: 0,
    waitlistTrigger: 0,
    cohortNumber: 1,
    cohortStart: '',
    status: 'published',
    preEval: base.preEval,
    midEval: base.midEval,
    finalEval: base.finalEval,
    modules,
    enrolledCount: s.enrolledCount,
    waitlistCount: s.waitlistCount,
    certifiedCount: s.certifiedCount,
    ratingAvg: s.ratingAvg,
    ratingCount: s.ratingCount,
    demo: false,
    createdAt: LIB_CREATED,
    updatedAt: LIB_CREATED
  };
}

/**
 * Load any course by id: partner courses from the database, library courses from the outline.
 * write=true stores the lesson content first, for learner routes that show or grade it.
 */
export async function loadCourse(id: string, write = false): Promise<(Course & { id: string }) | null> {
  if (!id) return null;
  if (isLib(id)) {
    const [stats, content] = await Promise.all([readStats(id), write ? ensureLibContent(id) : readContent(id)]);
    return buildLibCourse(id, stats, content);
  }
  const [rec] = await db.get<Course>('courses', [id]);
  return rec ? { ...rec, id } : null;
}

export async function loadCourses(ids: string[]): Promise<Array<Course & { id: string }>> {
  const lib = ids.filter(isLib);
  const own = ids.filter((x) => !isLib(x));
  const out: Array<Course & { id: string }> = [];
  for (let i = 0; i < own.length; i += 100) {
    const chunk = own.slice(i, i + 100);
    const recs = await db.get<Course>('courses', chunk);
    recs.forEach((r, k) => r && out.push({ ...r, id: chunk[k] }));
  }
  const agg = lib.length ? await allLibStats() : {};
  lib.forEach((id) => {
    const c = buildLibCourse(id, agg[id] || null, null);
    if (c) out.push(c);
  });
  return out;
}

/* Catalogue --------------------------------------------------------- */

let searchIndex: string[] | null = null;
function haystack(i: number): string {
  if (!searchIndex) {
    searchIndex = ROWS.map((r) => (r[0] + ' ' + r[3] + ' ' + CATEGORIES[r[1]] + ' ' + r[4].map((m) => m[0] + ' ' + m[1].join(' ')).join(' ')).toLowerCase());
  }
  return searchIndex[i];
}

export interface LibSummary {
  id: string;
  title: string;
  shortDesc: string;
  category: string;
  level: string;
  signLanguage: string;
  orgName: string;
  isCohort: boolean;
  maxCohortSize: number;
  cohortNumber: number;
  cohortStart: string;
  moduleCount: number;
  lessonCount: number;
  totalMinutes: number;
  enrolledCount: number;
  waitlistCount: number;
  certifiedCount: number;
  status: string;
  demo: boolean;
  library: boolean;
  ratingAvg: number;
  ratingCount: number;
  createdAt: number;
}

export function libSummary(i: number, s: LibStats | undefined): LibSummary {
  const r = ROWS[i];
  const mods = r[4];
  const lessons = mods.reduce((n, m) => n + m[1].length, 0);
  return {
    id: libId(i),
    title: r[0],
    shortDesc: r[3],
    category: CATEGORIES[r[1]],
    level: LEVELS[r[2]],
    signLanguage: 'Plain English with ASL key signs',
    orgName: LIB_ORG_NAME,
    isCohort: false,
    maxCohortSize: 0,
    cohortNumber: 1,
    cohortStart: '',
    moduleCount: mods.length,
    lessonCount: lessons,
    totalMinutes: lessons * 9,
    enrolledCount: s ? s.enrolledCount : 0,
    waitlistCount: 0,
    certifiedCount: s ? s.certifiedCount : 0,
    status: 'published',
    demo: false,
    library: true,
    ratingAvg: s ? s.ratingAvg : 0,
    ratingCount: s ? s.ratingCount : 0,
    createdAt: LIB_CREATED
  };
}

/** Indexes of library rows that match the search text, category and level. */
export function matchLib(q: string, category: string, level: string): number[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  const ci = category ? CATEGORIES.indexOf(category) : -1;
  const li = level ? LEVELS.indexOf(level) : -1;
  const out: number[] = [];
  for (let i = 0; i < ROWS.length; i++) {
    if (category && ROWS[i][1] !== ci) continue;
    if (level && ROWS[i][2] !== li) continue;
    if (words.length) {
      const h = haystack(i);
      if (!words.every((w) => h.includes(w))) continue;
    }
    out.push(i);
  }
  return out;
}

export function categoryCounts(): Array<{ name: string; count: number }> {
  const counts = CATEGORIES.map(() => 0);
  ROWS.forEach((r) => (counts[r[1]] += 1));
  return CATEGORIES.map((name, i) => ({ name, count: counts[i] }));
}

const QUERY_STOP = new Set('about after also again want need help like know tell show give please could would should there where which what when will with from into your mine have does doing done learn course courses class lesson lessons teach good best more most some any how can the and for you are this that'.split(' '));
let wordSets: Array<Set<string>> | null = null;
let docFreq: Record<string, number> | null = null;
function words(i: number): Set<string> {
  if (!wordSets) {
    wordSets = ROWS.map((_, k) => new Set(haystack(k).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean)));
    docFreq = {};
    wordSets.forEach((set) => set.forEach((w) => (docFreq![w] = (docFreq![w] || 0) + 1)));
  }
  return wordSets[i];
}

/** Rank library courses for a free text request, weighting rare words higher. */
export function suggestCourses(text: string, max = 4): Array<{ id: string; title: string; category: string; level: string }> {
  const terms = Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9 ]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 2 && !QUERY_STOP.has(w) && !STOP.has(w))
    )
  ).slice(0, 10);
  if (!terms.length) return [];
  words(0);
  const scored: Array<{ i: number; s: number }> = [];
  for (let i = 0; i < ROWS.length; i++) {
    const set = words(i);
    const title = ROWS[i][0].toLowerCase();
    let s = 0;
    terms.forEach((w) => {
      let hit = set.has(w);
      if (!hit && w.length >= 4) {
        for (const x of set) {
          if (x.startsWith(w)) {
            hit = true;
            break;
          }
        }
      }
      if (!hit) return;
      const weight = Math.log(1 + ROWS.length / ((docFreq && docFreq[w]) || 1));
      s += weight * (new RegExp('\\b' + w).test(title) ? 3 : 1);
    });
    if (s > 0) scored.push({ i, s });
  }
  scored.sort((a, b) => b.s - a.s || a.i - b.i);
  return scored.slice(0, max).map(({ i }) => ({ id: libId(i), title: ROWS[i][0], category: CATEGORIES[ROWS[i][1]], level: LEVELS[ROWS[i][2]] }));
}
