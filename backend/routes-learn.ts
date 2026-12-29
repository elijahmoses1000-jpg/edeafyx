import { json, error, requireAuth, db } from '@appdeploy/sdk';
import type { RouterRoutes } from '@appdeploy/sdk';
import type { Certificate, ChatMessage, Course, Enrollment, Listing, Profile, Role } from './core';
import { FINAL_COOLDOWN_MS, PASS_MARK, allModulesDone, courseEnrollments, dayKey, ensureSeed, getOne, getProfile, grade, isAdmin, learnerEnrollments, learnerView, listAll, loadOwnEnrollment, midPoint, moduleDone, moduleUnlocked, num, publicView, refreshCourseCounts, requireProfile, saveEnrollment, str, strList, summary } from './core';
import { award, getStats, limit, waitText } from './engage';
import { LEVELS, allLibStats, categoryCounts, libSummary, loadCourse, loadCourses, matchLib } from './library';
import { libIdOf, shortName, canChat } from './helpers';

export const learnRoutes: RouterRoutes = {
  /* Account -------------------------------------------------------- */

  'GET /api/me': [
    requireAuth(),
    async (ctx) => {
      const profile = await getProfile(ctx.user!.userId);
      return json({
        user: { userId: ctx.user!.userId, email: ctx.user!.email || '', name: ctx.user!.name || '' },
        profile,
        isAdmin: isAdmin(ctx)
      });
    }
  ],

  'POST /api/me/profile': [
    requireAuth(),
    async (ctx) => {
      const b = (ctx.body || {}) as Record<string, unknown>;
      const existing = await getProfile(ctx.user!.userId);
      const role = (existing ? existing.role : str(b.role, 20)) as Role;
      if (!['LEARNER', 'ORGANIZATION', 'INTERPRETER'].includes(role)) return error('Choose how you will use EdeafyX.', 400);
      if (existing && b.role && b.role !== existing.role) return error('Your account type is fixed. Use another account for a different role.', 400);
      const fullName = str(b.fullName, 100);
      if (!fullName) return error('Add your name.', 400);
      const orgName = str(b.orgName, 120);
      if (role === 'ORGANIZATION' && !orgName) return error('Add your organization name.', 400);
      const now = Date.now();
      const profile: Profile = {
        userId: ctx.user!.userId,
        role,
        fullName,
        email: ctx.user!.email || (existing ? existing.email : ''),
        orgName,
        orgType: str(b.orgType, 60),
        city: str(b.city, 80),
        country: str(b.country, 80),
        preferredSignLanguage: str(b.preferredSignLanguage, 60),
        listingId: existing ? existing.listingId : '',
        createdAt: existing ? existing.createdAt : now,
        updatedAt: now
      };

      if (role === 'INTERPRETER') {
        const hourlyRate = num(b.hourlyRate, 0);
        const languages = strList(b.languages, 8);
        if (!profile.city) return error('Add your city so clients can find you.', 400);
        if (hourlyRate <= 0) return error('Set an hourly rate above zero.', 400);
        if (!languages.length) return error('Add at least one sign language you interpret.', 400);
        const prev = profile.listingId ? await getOne<Listing>('interpreters', profile.listingId) : null;
        const listing: Listing = {
          userId: ctx.user!.userId,
          name: fullName,
          city: profile.city,
          country: profile.country,
          languages,
          specialties: strList(b.specialties, 10),
          hourlyRate,
          bio: str(b.bio, 1200),
          yearsExperience: Math.max(0, Math.floor(num(b.yearsExperience))),
          certifications: strList(b.certifications, 10),
          availability: strList(b.availability, 7),
          remote: b.remote !== false,
          onsite: b.onsite !== false,
          rating: prev ? prev.rating : 0,
          ratingCount: prev ? prev.ratingCount : 0,
          completedJobs: prev ? prev.completedJobs : 0,
          totalRequests: prev ? prev.totalRequests : 0,
          respondedRequests: prev ? prev.respondedRequests : 0,
          verified: prev ? prev.verified : false,
          demo: false,
          active: b.active !== false,
          updatedAt: now
        };
        if (prev && profile.listingId) {
          await db.update('interpreters', [{ id: profile.listingId, record: listing as unknown as Record<string, unknown> }]);
        } else {
          const [lid] = await db.add('interpreters', [listing as unknown as Record<string, unknown>]);
          if (!lid) return error('Could not save your listing. Try again.', 500);
          profile.listingId = lid;
        }
      }

      if (existing) {
        await db.update('profile:' + ctx.user!.userId, [{ id: existing.id, record: profile as unknown as Record<string, unknown> }]);
        return json({ profile: { ...profile, id: existing.id } });
      }
      const [pid] = await db.add('profile:' + ctx.user!.userId, [profile as unknown as Record<string, unknown>]);
      if (!pid) return error('Could not save your profile. Try again.', 500);
      return json({ profile: { ...profile, id: pid } });
    }
  ],

  'POST /api/me/deletion-request': [
    requireAuth(),
    async (ctx) => {
      const wait = await limit(ctx.user!.userId, 'deletion', 3, 24 * 60 * 60 * 1000);
      if (wait) return error('Your request is already with the team.', 429);
      await db.add('deletion-requests', [{ userId: ctx.user!.userId, email: ctx.user!.email || '', at: Date.now(), status: 'open' }]);
      return json({ ok: true });
    }
  ],

  /* Public catalogue ----------------------------------------------- */

  'GET /api/courses': [
    async (ctx) => {
      await ensureSeed();
      const qy = ctx.query || {};
      const q = str(qy.q, 80).toLowerCase();
      const category = str(qy.category, 80);
      const level = LEVELS.includes(qy.level) ? qy.level : '';
      const source = qy.source === 'library' || qy.source === 'partner' ? qy.source : 'all';
      const sort = ['popular', 'rating', 'az', 'new'].includes(qy.sort) ? qy.sort : 'popular';
      const size = Math.max(6, Math.min(48, Math.floor(num(qy.size, 24))));
      const page = Math.max(1, Math.floor(num(qy.page, 1)));

      const partner = source === 'library' ? [] : (await listAll<Course>('courses', 200))
        .filter((c) => c.status === 'published')
        .filter((c) => !category || c.category === category)
        .filter((c) => !level || c.level === level)
        .filter((c) => {
          if (!q) return true;
          const h = (c.title + ' ' + c.shortDesc + ' ' + c.orgName + ' ' + c.category + ' ' + c.modules.map((m) => m.title).join(' ')).toLowerCase();
          return q.split(/\s+/).every((w) => h.includes(w));
        })
        .map(summary);
      const stats = source === 'partner' ? {} : await allLibStats();
      const lib = source === 'partner' ? [] : matchLib(q, category, level).map((i) => libSummary(i, stats[libIdOf(i)]));
      const all = [...partner, ...lib];
      const score = (c: { enrolledCount: number; ratingAvg: number; ratingCount: number; certifiedCount: number }) => c.enrolledCount * 3 + c.certifiedCount * 5 + c.ratingAvg * Math.min(c.ratingCount, 10);
      all.sort((a, b) => {
        if (sort === 'az') return a.title.localeCompare(b.title);
        if (sort === 'new') return b.createdAt - a.createdAt;
        if (sort === 'rating') return (b.ratingCount ? b.ratingAvg : 0) - (a.ratingCount ? a.ratingAvg : 0) || b.ratingCount - a.ratingCount;
        const s = score(b) - score(a);
        if (s) return s;
        return (a.library ? 1 : 0) - (b.library ? 1 : 0);
      });
      const total = all.length;
      const pages = Math.max(1, Math.ceil(total / size));
      const p = Math.min(page, pages);
      const counts: Record<string, number> = {};
      categoryCounts().forEach((c) => (counts[c.name] = c.count));
      if (source !== 'library') {
        (await listAll<Course>('courses', 200)).filter((c) => c.status === 'published').forEach((c) => (counts[c.category] = (counts[c.category] || 0) + 1));
      }
      return json({
        courses: all.slice((p - 1) * size, p * size),
        total,
        page: p,
        pages,
        size,
        categories: Object.keys(counts).sort().map((name) => ({ name, count: counts[name] })),
        levels: LEVELS
      });
    }
  ],

  'GET /api/courses/:id': [
    async (ctx) => {
      const c = await loadCourse(ctx.params.id);
      if (!c || c.status !== 'published') return error('Course not found.', 404);
      return json({ course: publicView(c) });
    }
  ],

  'GET /api/certificates/:id': [
    async (ctx) => {
      const cert = await getOne<Certificate>('certificates', ctx.params.id);
      if (!cert) return error('No certificate matches this code.', 404);
      return json({ certificate: { ...cert, id: ctx.params.id } });
    }
  ],

  /* Learner -------------------------------------------------------- */

  'POST /api/courses/:id/enroll': [
    requireAuth(),
    async (ctx) => {
      const { profile, fail } = await requireProfile(ctx, 'LEARNER');
      if (fail) return fail;
      const courseId = ctx.params.id;
      const c = await loadCourse(courseId, true);
      if (!c || c.status !== 'published') return error('Course not found.', 404);
      const mine = await listAll<{ enrollmentId: string; courseId: string; id: string }>('enrIdxL:' + ctx.user!.userId);
      const existingIdx = mine.find((i) => i.courseId === courseId);
      if (existingIdx) {
        const prev = await getOne<Enrollment>('enrollments', existingIdx.enrollmentId);
        if (prev && prev.status !== 'WITHDRAWN') return json({ enrollmentId: existingIdx.enrollmentId, status: prev.status });
        if (prev) {
          await db.delete('enrollments', [existingIdx.enrollmentId]);
          await db.delete('enrIdxL:' + ctx.user!.userId, [existingIdx.id]);
          const cIdx = await listAll<{ enrollmentId: string; id: string }>('enrIdxC:' + courseId, 500);
          const hit = cIdx.find((i) => i.enrollmentId === existingIdx.enrollmentId);
          if (hit) await db.delete('enrIdxC:' + courseId, [hit.id]);
        }
      }
      let status: Enrollment['status'] = 'STARTED';
      if (c.isCohort && c.maxCohortSize > 0) {
        const list = await courseEnrollments(courseId);
        const inCohort = list.filter((e) => e.cohort === c.cohortNumber && e.status !== 'WAITLIST' && e.status !== 'WITHDRAWN').length;
        if (inCohort >= c.maxCohortSize) status = 'WAITLIST';
      }
      const now = Date.now();
      const e: Enrollment = {
        learnerId: ctx.user!.userId,
        learnerName: profile!.fullName,
        courseId,
        orgUserId: c.orgUserId,
        status,
        cohort: status === 'WAITLIST' ? 0 : c.cohortNumber || 1,
        lessonsDone: [],
        modules: {},
        pre: null,
        mid: null,
        finalAttempts: [],
        certificateId: '',
        progressPct: 0,
        createdAt: now,
        updatedAt: now
      };
      const [eid] = await db.add('enrollments', [e as unknown as Record<string, unknown>]);
      if (!eid) return error('Could not enroll you. Try again.', 500);
      await db.add('enrIdxL:' + ctx.user!.userId, [{ enrollmentId: eid, courseId }]);
      await db.add('enrIdxC:' + courseId, [{ enrollmentId: eid }]);
      await refreshCourseCounts(courseId);
      return json({ enrollmentId: eid, status });
    }
  ],

  'GET /api/my/enrollments': [
    requireAuth(),
    async (ctx) => {
      const list = await learnerEnrollments(ctx.user!.userId);
      const courses = await loadCourses(Array.from(new Set(list.map((e) => e.courseId))));
      const byId: Record<string, Course & { id: string }> = {};
      courses.forEach((c) => (byId[c.id] = c));
      const out = list
        .filter((e) => e.status !== 'WITHDRAWN' && byId[e.courseId])
        .map((e) => {
          const c = byId[e.courseId];
          const doneModules = c.modules.filter((m) => moduleDone(m, e)).length;
          return {
            id: e.id,
            status: e.status,
            cohort: e.cohort,
            progressPct: e.progressPct,
            certificateId: e.certificateId,
            doneModules,
            finalBest: e.finalAttempts.length ? Math.max(...e.finalAttempts.map((a) => a.score)) : null,
            course: summary(c),
            updatedAt: e.updatedAt
          };
        })
        .sort((a, b) => b.updatedAt - a.updatedAt);
      return json({ enrollments: out });
    }
  ],

  'GET /api/enrollments/:id': [
    requireAuth(),
    async (ctx) => {
      const e = await getOne<Enrollment>('enrollments', ctx.params.id);
      if (!e || e.learnerId !== ctx.user!.userId) return error('Enrollment not found.', 404);
      const c = await loadCourse(e.courseId, e.status !== 'WAITLIST');
      if (!c) return error('This course is no longer available.', 404);
      const full = c;
      const unlocked = c.modules.map((_, i) => moduleUnlocked(c, e, i));
      const done = c.modules.map((m) => moduleDone(m, e));
      const midReady = c.midEval.length > 0 && c.modules.slice(0, midPoint(c)).every((m) => moduleDone(m, e));
      const finalReady = allModulesDone(c, e) && (!c.midEval.length || !!e.mid);
      if (e.status === 'WAITLIST') {
        const list = await courseEnrollments(e.courseId);
        const wl = list.filter((x) => x.status === 'WAITLIST').sort((a, b) => a.createdAt - b.createdAt);
        const pos = wl.findIndex((x) => x.id === ctx.params.id) + 1;
        return json({ enrollment: { ...e, id: ctx.params.id }, waitPos: pos, course: publicView(full) });
      }
      return json({
        enrollment: { ...e, id: ctx.params.id },
        course: await learnerView(full),
        gates: {
          unlocked,
          done,
          midReady,
          finalReady,
          passMark: PASS_MARK,
          nextFinalAt: e.status !== 'CERTIFIED' && e.finalAttempts.length ? e.finalAttempts[e.finalAttempts.length - 1].at + FINAL_COOLDOWN_MS : 0
        }
      });
    }
  ],

  'POST /api/enrollments/:id/lesson': [
    requireAuth(),
    async (ctx) => {
      const r = await loadOwnEnrollment(ctx);
      if (r.fail) return r.fail;
      const { e, c } = r;
      const lessonId = str((ctx.body as Record<string, unknown>)?.lessonId, 40);
      const mi = c!.modules.findIndex((m) => m.lessons.some((l) => l.id === lessonId));
      if (mi < 0) return error('Lesson not found.', 404);
      if (!moduleUnlocked(c!, e!, mi)) return error('Finish the earlier steps to open this lesson.', 403);
      let reward = null;
      if (!e!.lessonsDone.includes(lessonId)) {
        e!.lessonsDone.push(lessonId);
        await saveEnrollment(ctx.params.id, e!, c!);
        reward = await award(ctx.user!.userId, { xp: 10, counter: 'lessons', daily: 'lessons', name: shortName(e!.learnerName), role: 'LEARNER' });
      }
      return json({ enrollment: { ...e, id: ctx.params.id }, reward });
    }
  ],

  'POST /api/enrollments/:id/quiz/:moduleId': [
    requireAuth(),
    async (ctx) => {
      const r = await loadOwnEnrollment(ctx);
      if (r.fail) return r.fail;
      const { e, c } = r;
      const mi = c!.modules.findIndex((m) => m.id === ctx.params.moduleId);
      if (mi < 0) return error('Module not found.', 404);
      const m = c!.modules[mi];
      if (!moduleUnlocked(c!, e!, mi)) return error('Finish the earlier steps to open this check.', 403);
      if (!m.lessons.every((l) => e!.lessonsDone.includes(l.id))) return error('Watch every lesson in this module before the check.', 403);
      const g = grade(m.mcqs, (ctx.body as Record<string, unknown>)?.answers);
      const prev = e!.modules[m.id];
      e!.modules[m.id] = {
        best: prev ? Math.max(prev.best, g.score) : g.score,
        last: g.score,
        attempts: (prev ? prev.attempts : 0) + 1
      };
      await saveEnrollment(ctx.params.id, e!, c!);
      const reward = await award(ctx.user!.userId, {
        xp: prev ? (g.score > prev.best ? 3 : 0) : 5 + Math.round(g.score / 20),
        counter: 'checks',
        badge: g.score === 100 ? 'perfect-check' : undefined,
        name: shortName(e!.learnerName),
        role: 'LEARNER'
      });
      return json({ score: g.score, correct: g.correct, total: m.mcqs.length, results: g.results, enrollment: { ...e, id: ctx.params.id }, reward });
    }
  ],

  'POST /api/enrollments/:id/eval/:kind': [
    requireAuth(),
    async (ctx) => {
      const r = await loadOwnEnrollment(ctx);
      if (r.fail) return r.fail;
      const { e, c } = r;
      const kind = ctx.params.kind;
      const answers = (ctx.body as Record<string, unknown>)?.answers;
      const now = Date.now();
      if (kind === 'pre') {
        if (!c!.preEval.length) return error('This course has no pre course evaluation.', 400);
        if (e!.pre) return error('You already took the pre course evaluation.', 400);
        const g = grade(c!.preEval, answers);
        e!.pre = { score: g.score, at: now };
        await saveEnrollment(ctx.params.id, e!, c!);
        const reward = await award(ctx.user!.userId, { xp: 10, counter: 'evaluations', name: shortName(e!.learnerName), role: 'LEARNER' });
        return json({ score: g.score, correct: g.correct, total: c!.preEval.length, enrollment: { ...e, id: ctx.params.id }, reward });
      }
      if (kind === 'mid') {
        if (!c!.midEval.length) return error('This course has no mid course evaluation.', 400);
        if (e!.mid) return error('You already took the mid course evaluation.', 400);
        if (!c!.modules.slice(0, midPoint(c!)).every((m) => moduleDone(m, e!))) return error('Finish the first half of the modules first.', 403);
        const g = grade(c!.midEval, answers);
        e!.mid = { score: g.score, at: now };
        await saveEnrollment(ctx.params.id, e!, c!);
        const reward = await award(ctx.user!.userId, { xp: 10, counter: 'evaluations', name: shortName(e!.learnerName), role: 'LEARNER' });
        return json({ score: g.score, correct: g.correct, total: c!.midEval.length, enrollment: { ...e, id: ctx.params.id }, reward });
      }
      if (kind === 'final') {
        if (!c!.finalEval.length) return error('This course has no final evaluation.', 400);
        if (e!.status === 'CERTIFIED') return error('You already passed and hold a certificate.', 400);
        if (!allModulesDone(c!, e!) || (c!.midEval.length && !e!.mid)) return error('Finish every module first.', 403);
        const last = e!.finalAttempts.length ? e!.finalAttempts[e!.finalAttempts.length - 1].at : 0;
        if (last && now - last < FINAL_COOLDOWN_MS) {
          return error('Take a short break and review the modules. You can retake the final evaluation in ' + waitText(Math.ceil((FINAL_COOLDOWN_MS - (now - last)) / 1000)) + '.', 429);
        }
        const g = grade(c!.finalEval, answers);
        e!.finalAttempts.push({ score: g.score, at: now });
        const passed = g.score >= PASS_MARK;
        if (passed) {
          const cert: Certificate = {
            enrollmentId: ctx.params.id,
            learnerName: e!.learnerName,
            courseId: e!.courseId,
            courseTitle: c!.title,
            orgName: c!.orgName,
            score: g.score,
            issuedAt: now
          };
          const [certId] = await db.add('certificates', [cert as unknown as Record<string, unknown>]);
          e!.certificateId = certId || '';
          e!.status = 'CERTIFIED';
        } else {
          e!.status = 'COMPLETED';
        }
        await saveEnrollment(ctx.params.id, e!, c!);
        if (passed) await refreshCourseCounts(e!.courseId);
        const reward = passed ? await award(ctx.user!.userId, { xp: 100, counter: 'certificates', badge: 'certified', name: shortName(e!.learnerName), role: 'LEARNER' }) : null;
        // Final results never reveal which answers were wrong.
        return json({
          score: g.score,
          total: c!.finalEval.length,
          passed,
          passMark: PASS_MARK,
          attempts: e!.finalAttempts.length,
          certificateId: e!.certificateId,
          nextFinalAt: passed ? 0 : now + FINAL_COOLDOWN_MS,
          enrollment: { ...e, id: ctx.params.id },
          reward
        });
      }
      return error('Unknown evaluation.', 400);
    }
  ],

  'POST /api/enrollments/:id/withdraw': [
    requireAuth(),
    async (ctx) => {
      const e = await getOne<Enrollment>('enrollments', ctx.params.id);
      if (!e || e.learnerId !== ctx.user!.userId) return error('Enrollment not found.', 404);
      const wasActive = e.status !== 'WAITLIST';
      e.status = 'WITHDRAWN';
      e.updatedAt = Date.now();
      await db.update('enrollments', [{ id: ctx.params.id, record: e as unknown as Record<string, unknown> }]);
      const c = await loadCourse(e.courseId);
      // Trigger: a seat opened in a full cohort, so the first person on the waitlist moves in.
      if (c && wasActive && c.isCohort) {
        const list = await courseEnrollments(e.courseId);
        const next = list.filter((x) => x.status === 'WAITLIST').sort((a, b) => a.createdAt - b.createdAt)[0];
        const inCohort = list.filter((x) => x.cohort === c.cohortNumber && x.status !== 'WAITLIST' && x.status !== 'WITHDRAWN').length;
        if (next && inCohort < c.maxCohortSize) {
          const { id, ...rest } = next;
          await db.update('enrollments', [{ id, record: { ...rest, status: 'STARTED', cohort: c.cohortNumber, updatedAt: Date.now() } }]);
        }
      }
      await refreshCourseCounts(e.courseId);
      return json({ ok: true });
    }
  ],

  /* Course chat ---------------------------------------------------- */

  'GET /api/courses/:id/chat': [
    requireAuth(),
    async (ctx) => {
      const courseId = ctx.params.id;
      const c = await loadCourse(courseId);
      if (!c) return error('Course not found.', 404);
      const allowed = await canChat(ctx.user!.userId, courseId, c);
      if (!allowed) return error('Enroll in this course to join the chat.', 403);
      const now = Date.now();
      const days = [dayKey(now - 2 * 86400000), dayKey(now - 86400000), dayKey(now)];
      const out: ChatMessage[] = [];
      for (const d of days) {
        const items = await listAll<ChatMessage>('chat:' + courseId + ':' + d, 300);
        out.push(...items);
      }
      out.sort((a, b) => a.createdAt - b.createdAt);
      return json({ messages: out.slice(-200) });
    }
  ],

  'POST /api/courses/:id/chat': [
    requireAuth(),
    async (ctx) => {
      const courseId = ctx.params.id;
      const c = await loadCourse(courseId);
      if (!c) return error('Course not found.', 404);
      const allowed = await canChat(ctx.user!.userId, courseId, c);
      if (!allowed) return error('Enroll in this course to join the chat.', 403);
      const text = str((ctx.body as Record<string, unknown>)?.text, 1000);
      if (!text) return error('Type a message first.', 400);
      const wait = await limit(ctx.user!.userId, 'chat', 20, 60 * 1000);
      if (wait) return error('You are sending messages fast. Wait ' + waitText(wait) + ' and try again.', 429);
      const profile = await getProfile(ctx.user!.userId);
      const msg: ChatMessage = {
        userId: ctx.user!.userId,
        name: profile ? (profile.role === 'ORGANIZATION' ? profile.orgName : profile.fullName) : 'Member',
        role: profile ? profile.role : 'LEARNER',
        text,
        createdAt: Date.now()
      };
      await db.add('chat:' + courseId + ':' + dayKey(msg.createdAt), [msg as unknown as Record<string, unknown>]);
      const st = await getStats(ctx.user!.userId);
      if (!st.stats.badges.includes('voice')) await award(ctx.user!.userId, { xp: 2, badge: 'voice', name: msg.role === 'ORGANIZATION' ? msg.name : shortName(msg.name), role: msg.role });
      return json({ message: msg });
    }
  ]
};
