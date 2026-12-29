import { db } from '@appdeploy/sdk';
import type { Course, Enrollment, Listing, Profile } from './core';
import { getOne, listAll } from './core';
import { getStats } from './engage';

export function libIdOf(i: number): string {
  return 'lib-' + String(i + 1).padStart(4, '0');
}

export function ownVideosOnly(modules: { lessons: { videoPath: string }[] }[], userId: string) {
  const prefix = 'videos/' + userId + '/';
  modules.forEach((m) => m.lessons.forEach((l) => {
    if (l.videoPath && !l.videoPath.startsWith(prefix)) l.videoPath = '';
  }));
}

export function shortName(full: string): string {
  const parts = (full || 'Learner').trim().split(/\s+/);
  return parts[0] + (parts[1] ? ' ' + parts[1].charAt(0).toUpperCase() + '.' : '');
}

export function displayName(p: Profile): string {
  return p.role === 'ORGANIZATION' ? p.orgName : shortName(p.fullName);
}

export async function bumpDaily(userId: string, key: 'practiceXp' | 'lookupXp', amount: number) {
  if (!amount) return;
  const { id, stats } = await getStats(userId);
  if (!id) return;
  stats.daily[key] = (stats.daily[key] || 0) + amount;
  await db.update('stats:' + userId, [{ id, record: stats as unknown as Record<string, unknown> }]);
}

export async function canChat(userId: string, courseId: string, c: Course): Promise<boolean> {
  if (c.orgUserId === userId) return true;
  const idx = await listAll<{ enrollmentId: string; courseId: string }>('enrIdxL:' + userId);
  const hit = idx.find((i) => i.courseId === courseId);
  if (!hit) return false;
  const e = await getOne<Enrollment>('enrollments', hit.enrollmentId);
  return !!e && e.status !== 'WAITLIST' && e.status !== 'WITHDRAWN';
}

export function publicListing(l: Listing & { id: string }) {
  const completeness =
    [l.bio, l.city, l.languages.length, l.specialties.length, l.certifications.length, l.availability.length, l.yearsExperience].filter((x) => !!x).length / 7;
  const responseRate = l.totalRequests ? Math.round(((l.respondedRequests || 0) / l.totalRequests) * 100) : null;
  const vettingScore = Math.round(
    completeness * 30 +
      Math.min(l.certifications.length, 3) * 8 +
      (l.ratingCount ? (l.rating / 5) * 25 : 0) +
      Math.min(l.completedJobs || 0, 20) * 0.5 +
      (l.verified ? 11 : 0)
  );
  return {
    id: l.id,
    name: l.name,
    city: l.city,
    country: l.country,
    languages: l.languages,
    specialties: l.specialties,
    hourlyRate: l.hourlyRate,
    bio: l.bio,
    yearsExperience: l.yearsExperience,
    certifications: l.certifications,
    availability: l.availability,
    remote: l.remote,
    onsite: l.onsite,
    rating: l.rating,
    ratingCount: l.ratingCount,
    completedJobs: l.completedJobs || 0,
    responseRate,
    profileCompleteness: Math.round(completeness * 100),
    vettingScore: Math.min(100, vettingScore),
    verified: !!l.verified,
    demo: !!l.demo,
    bookable: true
  };
}
