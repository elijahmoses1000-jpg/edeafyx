import { json, error, requireAuth, db, storage, ai } from '@appdeploy/sdk';
import type { RouterRoutes } from '@appdeploy/sdk';
import type { Course } from './core';
import { analytics, cleanText, courseEnrollments, fallbackNarrative, getMany, getOne, listAll, refreshCourseCounts, requireProfile, sanitizeCourse, signVideos, str, summary } from './core';
import { limit, waitText } from './engage';
import { ownVideosOnly } from './helpers';

export const orgRoutes: RouterRoutes = {
  /* Organization --------------------------------------------------- */

  'GET /api/org/courses': [
    requireAuth(),
    async (ctx) => {
      const { fail } = await requireProfile(ctx, 'ORGANIZATION');
      if (fail) return fail;
      const idx = await listAll<{ courseId: string }>('orgIdx:' + ctx.user!.userId, 300);
      let list: Array<Course & { id: string }>;
      if (idx.length) {
        list = (await getMany<Course>('courses', idx.map((i) => i.courseId))).filter((c) => c.orgUserId === ctx.user!.userId);
      } else {
        const { items } = await db.list<Course>('courses', { filter: { orgUserId: ctx.user!.userId }, limit: 200 });
        list = items as Array<Course & { id: string }>;
      }
      list.sort((a, b) => b.updatedAt - a.updatedAt);
      return json({ courses: list.map(summary) });
    }
  ],

  'GET /api/org/courses/:id': [
    requireAuth(),
    async (ctx) => {
      const { fail } = await requireProfile(ctx, 'ORGANIZATION');
      if (fail) return fail;
      const c = await getOne<Course>('courses', ctx.params.id);
      if (!c || c.orgUserId !== ctx.user!.userId) return error('Course not found.', 404);
      const urls = await signVideos(c);
      return json({ course: { ...c, id: ctx.params.id }, videoUrls: urls });
    }
  ],

  'POST /api/org/courses': [
    requireAuth(),
    async (ctx) => {
      const { profile, fail } = await requireProfile(ctx, 'ORGANIZATION');
      if (fail) return fail;
      const b = (ctx.body || {}) as Record<string, unknown>;
      const { data, err } = sanitizeCourse(b, !!b.publish);
      if (err) return error(err, 400);
      ownVideosOnly(data.modules || [], ctx.user!.userId);
      const now = Date.now();
      const course: Course = {
        ...(data as Course),
        orgUserId: ctx.user!.userId,
        orgName: profile!.orgName,
        cohortNumber: 1,
        enrolledCount: 0,
        waitlistCount: 0,
        certifiedCount: 0,
        demo: false,
        createdAt: now,
        updatedAt: now
      };
      const [id] = await db.add('courses', [course as unknown as Record<string, unknown>]);
      if (!id) return error('Could not save the course. Try again.', 500);
      await db.add('orgIdx:' + ctx.user!.userId, [{ courseId: id }]);
      return json({ id, status: course.status });
    }
  ],

  'PUT /api/org/courses/:id': [
    requireAuth(),
    async (ctx) => {
      const { profile, fail } = await requireProfile(ctx, 'ORGANIZATION');
      if (fail) return fail;
      const prev = await getOne<Course>('courses', ctx.params.id);
      if (!prev || prev.orgUserId !== ctx.user!.userId) return error('Course not found.', 404);
      const b = (ctx.body || {}) as Record<string, unknown>;
      const { data, err } = sanitizeCourse(b, !!b.publish);
      if (err) return error(err, 400);
      ownVideosOnly(data.modules || [], ctx.user!.userId);
      const course: Course = {
        ...prev,
        ...(data as Course),
        orgName: profile!.orgName,
        updatedAt: Date.now()
      };
      await db.update('courses', [{ id: ctx.params.id, record: course as unknown as Record<string, unknown> }]);
      return json({ id: ctx.params.id, status: course.status });
    }
  ],

  'DELETE /api/org/courses/:id': [
    requireAuth(),
    async (ctx) => {
      const { fail } = await requireProfile(ctx, 'ORGANIZATION');
      if (fail) return fail;
      const prev = await getOne<Course>('courses', ctx.params.id);
      if (!prev || prev.orgUserId !== ctx.user!.userId) return error('Course not found.', 404);
      if (prev.enrolledCount > 0) return error('Learners are enrolled. Move the course to draft instead of deleting it.', 400);
      await db.delete('courses', [ctx.params.id]);
      const idx = await listAll<{ courseId: string }>('orgIdx:' + ctx.user!.userId, 300);
      const hit = idx.find((i) => i.courseId === ctx.params.id);
      if (hit) await db.delete('orgIdx:' + ctx.user!.userId, [hit.id]);
      return json({ ok: true });
    }
  ],

  'POST /api/org/upload': [
    requireAuth(),
    async (ctx) => {
      const { fail } = await requireProfile(ctx, 'ORGANIZATION');
      if (fail) return fail;
      const b = (ctx.body || {}) as Record<string, unknown>;
      const data = typeof b.data === 'string' ? b.data : '';
      const contentType = str(b.contentType, 80);
      if (!data) return error('Choose a video file.', 400);
      if (!contentType.startsWith('video/')) return error('Upload a video file such as MP4 or WebM.', 400);
      if (data.length > 5_600_000) return error('Video is larger than 4 MB. Paste a video link for longer lessons.', 413);
      const wait = await limit(ctx.user!.userId, 'upload', 30, 60 * 60 * 1000);
      if (wait) return error('Upload limit reached. Try again in ' + waitText(wait) + '.', 429);
      const safe = str(b.name, 80).replace(/[^a-zA-Z0-9._-]/g, '_') || 'lesson.mp4';
      const path = 'videos/' + ctx.user!.userId + '/' + Date.now() + '-' + safe;
      const [ok] = await storage.write([{ path, content: data, contentType }]);
      if (!ok) return error('Upload failed. Try again.', 500);
      const [u] = await storage.url([path]);
      return json({ path, url: u ? u.url : '' });
    }
  ],

  'GET /api/org/courses/:id/analytics': [
    requireAuth(),
    async (ctx) => {
      const { fail } = await requireProfile(ctx, 'ORGANIZATION');
      if (fail) return fail;
      const c = await getOne<Course>('courses', ctx.params.id);
      if (!c || c.orgUserId !== ctx.user!.userId) return error('Course not found.', 404);
      const list = await courseEnrollments(ctx.params.id);
      return json({ analytics: analytics({ ...c, id: ctx.params.id }, list) });
    }
  ],

  'POST /api/org/courses/:id/next-cohort': [
    requireAuth(),
    async (ctx) => {
      const { fail } = await requireProfile(ctx, 'ORGANIZATION');
      if (fail) return fail;
      const c = await getOne<Course>('courses', ctx.params.id);
      if (!c || c.orgUserId !== ctx.user!.userId) return error('Course not found.', 404);
      if (!c.isCohort) return error('This course is self paced.', 400);
      const list = await courseEnrollments(ctx.params.id);
      const waiting = list.filter((x) => x.status === 'WAITLIST').sort((a, b) => a.createdAt - b.createdAt);
      if (!waiting.length) return error('Nobody is on the waitlist yet.', 400);
      const nextNumber = (c.cohortNumber || 1) + 1;
      const moving = waiting.slice(0, c.maxCohortSize);
      const now = Date.now();
      await db.update(
        'enrollments',
        moving.map((w) => {
          const { id, ...rest } = w;
          return { id, record: { ...rest, status: 'STARTED', cohort: nextNumber, updatedAt: now } };
        })
      );
      const cohortStart = str((ctx.body as Record<string, unknown>)?.cohortStart, 20);
      const fresh = await getOne<Course>('courses', ctx.params.id);
      if (fresh) {
        fresh.cohortNumber = nextNumber;
        if (cohortStart) fresh.cohortStart = cohortStart;
        await db.update('courses', [{ id: ctx.params.id, record: fresh as unknown as Record<string, unknown> }]);
      }
      await refreshCourseCounts(ctx.params.id);
      return json({ cohortNumber: nextNumber, moved: moving.length, stillWaiting: waiting.length - moving.length });
    }
  ],

  'POST /api/org/courses/:id/report': [
    requireAuth(),
    async (ctx) => {
      const { profile, fail } = await requireProfile(ctx, 'ORGANIZATION');
      if (fail) return fail;
      const c = await getOne<Course>('courses', ctx.params.id);
      if (!c || c.orgUserId !== ctx.user!.userId) return error('Course not found.', 404);
      const b = (ctx.body || {}) as Record<string, unknown>;
      const format = b.format === 'external' ? 'external' : 'internal';
      const funder = str(b.funder, 120);
      const period = str(b.period, 80);
      const wait = await limit(ctx.user!.userId, 'report', 20, 24 * 60 * 60 * 1000);
      if (wait) return error('You created 20 reports today. Try again in ' + waitText(wait) + '.', 429);
      const list = await courseEnrollments(ctx.params.id);
      const a = analytics({ ...c, id: ctx.params.id }, list);
      const facts = {
        course: a.title,
        organization: a.orgName,
        format,
        funder,
        period,
        enrolled: a.enrolled,
        waitlist: a.waitlist,
        certified: a.certified,
        certificationRate: a.certificationRate,
        completionRate: a.completionRate,
        avgPre: a.avgPre,
        avgMid: a.avgMid,
        avgFinalBest: a.avgFinalBest,
        avgUplift: a.avgUplift,
        firstAttemptPassRate: a.firstAttemptPassRate,
        cohorts: a.cohorts.length,
        modules: a.moduleMatrix.map((m) => ({ title: m.title, completionRate: m.completionRate, avgBest: m.avgBest }))
      };
      let narrative = '';
      let aiUsed = false;
      try {
        const res = await ai.generate({
          system:
            'You write impact reports for organizations that train Deaf and hard of hearing people. Write plain, specific prose in short paragraphs. Use only the numbers given. Never invent numbers, names or quotes. Do not use asterisks, hash signs, bullet symbols, em dashes, en dashes or double hyphens. Use active voice.',
          prompt:
            (format === 'external'
              ? 'Write a funder facing impact summary of 180 to 240 words. Anonymize learners. Cover reach, learning gains from pre to final evaluation, certification, demand shown by the waitlist, and one sentence linking to SDG 4, SDG 8 and SDG 10. If a funder is named, address their priorities in one sentence.'
              : 'Write an internal program review of 180 to 240 words for the delivery team. Cover reach, learning gains, where learners struggle by module, retake patterns, waitlist pressure, and three concrete next actions written as full sentences.') +
            '\n\nFacts as JSON:\n' +
            JSON.stringify(facts),
          maxTokens: 900,
          temperature: 0.4,
          thinkingMode: 'NONE'
        });
        narrative = cleanText(res.text || '');
        aiUsed = narrative.length > 40;
      } catch (e) {
        console.warn('report ai failed', e);
      }
      if (!aiUsed) narrative = fallbackNarrative(a, format, funder);
      const report = {
        format,
        funder,
        period,
        orgName: profile!.orgName,
        generatedAt: Date.now(),
        narrative,
        aiUsed,
        analytics: format === 'external' ? { ...a, learners: [] } : a
      };
      const [rid] = await db.add('reports:' + ctx.params.id, [report as unknown as Record<string, unknown>]);
      return json({ report: { ...report, id: rid } });
    }
  ],

  'GET /api/org/courses/:id/reports': [
    requireAuth(),
    async (ctx) => {
      const { fail } = await requireProfile(ctx, 'ORGANIZATION');
      if (fail) return fail;
      const c = await getOne<Course>('courses', ctx.params.id);
      if (!c || c.orgUserId !== ctx.user!.userId) return error('Course not found.', 404);
      const list = await listAll<{ generatedAt: number }>('reports:' + ctx.params.id, 50);
      list.sort((a, b) => b.generatedAt - a.generatedAt);
      return json({ reports: list });
    }
  ]
};
